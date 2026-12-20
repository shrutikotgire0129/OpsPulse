import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";

import {
  createRazorpayClient,
} from "./razorpay.client.js";
import type {
  RazorpayOrder,
  RazorpayOrderInput,
} from "./razorpay.client.js";
import { inrToPaise } from "./razorpay.money.js";

export interface RazorpayOrderCreator {
  createOrder(input: RazorpayOrderInput): Promise<RazorpayOrder>;
}

interface ProviderPayment {
  id: string;
  provider: string | null;
  status: string;
  amount: { toString(): string };
  currencyCode: string;
  expiresAt: Date | null;
  providerOrderReference: string | null;
  providerOrderStatus:
    | "NOT_STARTED"
    | "CREATING"
    | "CREATED"
    | "UNKNOWN"
    | "FAILED";
}

function providerStateError(
  status: ProviderPayment["providerOrderStatus"],
): ApiError {
  if (status === "CREATING") {
    return new ApiError(
      409,
      "PAYMENT_PROVIDER_ORDER_IN_PROGRESS",
      "The payment provider order is currently being created. Retry shortly.",
    );
  }

  if (status === "UNKNOWN") {
    return new ApiError(
      503,
      "PAYMENT_PROVIDER_OUTCOME_UNKNOWN",
      "The payment provider order outcome is unknown and requires reconciliation. Do not create another provider order.",
    );
  }

  return new ApiError(
    409,
    "PAYMENT_PROVIDER_ORDER_UNAVAILABLE",
    "The payment provider order is not currently available.",
  );
}

/**
 * Creates or reuses the Razorpay order associated with a persisted payment.
 *
 * The database claim is committed before the external request. An ambiguous
 * provider outcome is never retried automatically.
 */
export async function ensureRazorpayOrder(
  organizationId: string,
  paymentId: string,
  injectedClient?: RazorpayOrderCreator,
): Promise<void> {
  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      organizationId,
    },
    select: {
      id: true,
      provider: true,
      status: true,
      amount: true,
      currencyCode: true,
      expiresAt: true,
      providerOrderReference: true,
      providerOrderStatus: true,
    },
  }) as ProviderPayment | null;

  if (!payment) {
    throw new ApiError(
      404,
      "PAYMENT_NOT_FOUND",
      "Payment not found in this organization.",
    );
  }

  if (payment.provider !== "razorpay") {
    throw new ApiError(
      422,
      "UNSUPPORTED_PAYMENT_PROVIDER",
      "The requested payment provider is not currently supported.",
    );
  }

  // A completed or otherwise transitioned payment is retrieved idempotently.
  // It must never trigger another provider order.
  if (payment.status !== "PENDING") {
    return;
  }

  if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(
      409,
      "PAYMENT_RESERVATION_EXPIRED",
      "The payment reservation has expired. Create a new payment request.",
    );
  }

  if (payment.providerOrderStatus === "CREATED") {
    if (!payment.providerOrderReference) {
      throw new ApiError(
        500,
        "PAYMENT_PROVIDER_REFERENCE_MISSING",
        "The created provider order is missing its reference.",
      );
    }

    return;
  }

  if (
    payment.providerOrderStatus === "CREATING" ||
    payment.providerOrderStatus === "UNKNOWN"
  ) {
    throw providerStateError(payment.providerOrderStatus);
  }

  if (payment.currencyCode !== "INR") {
    throw new ApiError(
      422,
      "RAZORPAY_CURRENCY_NOT_SUPPORTED",
      "Razorpay payments are currently restricted to INR.",
      { currencyCode: payment.currencyCode },
    );
  }

  let amountMinor: bigint;

  try {
    amountMinor = inrToPaise(payment.amount.toString());
  } catch {
    throw new ApiError(
      422,
      "INVALID_RAZORPAY_AMOUNT",
      "Razorpay requires a positive INR amount with at most two decimal places.",
    );
  }

  let client: RazorpayOrderCreator;

  try {
    client = injectedClient ?? createRazorpayClient();
  } catch {
    throw new ApiError(
      503,
      "PAYMENT_PROVIDER_UNAVAILABLE",
      "Razorpay test-mode credentials are not configured or are invalid.",
    );
  }

  // Only one concurrent request can claim this provider-order attempt.
  const claim = await prisma.payment.updateMany({
    where: {
      id: payment.id,
      organizationId,
      status: "PENDING",
      providerOrderStatus: {
        in: ["NOT_STARTED", "FAILED"],
      },
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } },
      ],
    },
    data: {
      providerOrderStatus: "CREATING",
      providerOrderAttemptedAt: new Date(),
    },
  });

  if (claim.count !== 1) {
    const latest = await prisma.payment.findFirst({
      where: {
        id: payment.id,
        organizationId,
      },
      select: {
        providerOrderStatus: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!latest) {
      throw new ApiError(
        404,
        "PAYMENT_NOT_FOUND",
        "Payment not found in this organization.",
      );
    }

    if (latest.status !== "PENDING") {
      return;
    }

    if (latest.expiresAt && latest.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(
        409,
        "PAYMENT_RESERVATION_EXPIRED",
        "The payment reservation has expired. Create a new payment request.",
      );
    }

    throw providerStateError(latest.providerOrderStatus);
  }

  let providerOrder: RazorpayOrder;

  try {
    providerOrder = await client.createOrder({
      amountMinor,
      receipt: payment.id,
      notes: {
        paymentId: payment.id,
        organizationId,
      },
    });
  } catch {
    // Once the request begins, an error cannot prove that Razorpay did not
    // create the order. Block automatic retries until reconciliation.
    await prisma.payment.updateMany({
      where: {
        id: payment.id,
        organizationId,
        providerOrderStatus: "CREATING",
      },
      data: {
        providerOrderStatus: "UNKNOWN",
      },
    });

    throw new ApiError(
      503,
      "PAYMENT_PROVIDER_OUTCOME_UNKNOWN",
      "Razorpay's order creation outcome could not be confirmed. Do not retry automatically; reconciliation is required.",
    );
  }

  const saved = await prisma.payment.updateMany({
    where: {
      id: payment.id,
      organizationId,
      providerOrderStatus: "CREATING",
    },
    data: {
      providerOrderReference: providerOrder.id,
      providerOrderStatus: "CREATED",
    },
  });

  if (saved.count !== 1) {
    // Do not issue another provider request. The provider order exists,
    // but its durable association needs reconciliation.
    throw new ApiError(
      503,
      "PAYMENT_PROVIDER_REFERENCE_PERSISTENCE_FAILED",
      "Razorpay created the order, but its reference could not be confirmed in the database. Reconciliation is required.",
    );
  }
}
