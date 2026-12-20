import { createHash } from "node:crypto";

import { prisma } from "../../lib/prisma.js";
import { inrToPaise } from "./razorpay.money.js";
import { parseRazorpayWebhookPayload } from "./razorpay.webhook.js";

interface ProcessWebhookInput {
  eventId: string;
  rawBody: Buffer;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/**
 * Processes an already signature-verified Razorpay webhook.
 *
 * Signature verification must happen in the HTTP controller before
 * this function is called.
 */
export async function processVerifiedRazorpayWebhook(
  input: ProcessWebhookInput,
) {
  const eventId = input.eventId.trim();

  if (!eventId || eventId.length > 255) {
    throw new Error("Invalid Razorpay event ID.");
  }

  const parsed = parseRazorpayWebhookPayload(input.rawBody);
  const payloadHash = createHash("sha256")
    .update(input.rawBody)
    .digest("hex");

  const supportedEvents = new Set([
    "payment.authorized",
    "payment.captured",
    "payment.failed",
  ]);

  try {
    return await prisma.$transaction(async (tx) => {
      const paymentEntity = parsed.payment;

      const matchedPayment =
        paymentEntity && supportedEvents.has(parsed.event)
          ? await tx.payment.findFirst({
              where: {
                provider: "razorpay",
                providerOrderReference: paymentEntity.order_id,
              },
              select: {
                id: true,
                organizationId: true,
              },
            })
          : null;

      const providerEvent = await tx.paymentProviderEvent.create({
        data: {
          provider: "razorpay",
          eventId,
          eventType: parsed.event,
          organizationId: matchedPayment?.organizationId ?? null,
          paymentId: matchedPayment?.id ?? null,
          providerOrderReference: paymentEntity?.order_id ?? null,
          providerPaymentReference: paymentEntity?.id ?? null,
          amountMinor: paymentEntity
            ? BigInt(paymentEntity.amount)
            : null,
          currencyCode: paymentEntity?.currency ?? null,
          payloadHash,
          signatureVerifiedAt: new Date(),
          ...(!supportedEvents.has(parsed.event)
            ? { processedAt: new Date() }
            : {}),
        },
      });

      if (!supportedEvents.has(parsed.event)) {
        return { status: "ignored" as const };
      }

      if (!paymentEntity) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: {
            processingError: "PAYMENT_ENTITY_MISSING",
          },
        });

        return { status: "unmatched" as const };
      }

      if (!matchedPayment) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: {
            processingError: "PAYMENT_NOT_FOUND",
          },
        });

        return { status: "unmatched" as const };
      }

      // Serialize provider state transitions for this payment.
      await tx.$queryRaw`
        SELECT "id"
        FROM "Payment"
        WHERE "id" = ${matchedPayment.id}
          AND "organizationId" = ${matchedPayment.organizationId}
        FOR UPDATE
      `;

      const payment = await tx.payment.findFirst({
        where: {
          id: matchedPayment.id,
          organizationId: matchedPayment.organizationId,
          provider: "razorpay",
        },
      });

      if (!payment) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: {
            processingError: "PAYMENT_NOT_FOUND_AFTER_LOCK",
          },
        });

        return { status: "unmatched" as const };
      }

      let expectedAmount: bigint;

      try {
        expectedAmount = inrToPaise(payment.amount.toString());
      } catch {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: { processingError: "INVALID_STORED_PAYMENT_AMOUNT" },
        });

        return { status: "rejected" as const };
      }

      if (
        payment.currencyCode !== "INR" ||
        paymentEntity.currency !== "INR" ||
        BigInt(paymentEntity.amount) !== expectedAmount ||
        payment.providerOrderReference !== paymentEntity.order_id
      ) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: { processingError: "PAYMENT_DETAILS_MISMATCH" },
        });

        return { status: "rejected" as const };
      }

      const expectedProviderStatus: Record<string, string> = {
        "payment.authorized": "authorized",
        "payment.captured": "captured",
        "payment.failed": "failed",
      };

      if (paymentEntity.status !== expectedProviderStatus[parsed.event]) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: { processingError: "EVENT_STATUS_MISMATCH" },
        });

        return { status: "rejected" as const };
      }

      if (
        payment.providerReference &&
        payment.providerReference !== paymentEntity.id
      ) {
        await tx.paymentProviderEvent.update({
          where: { id: providerEvent.id },
          data: { processingError: "PROVIDER_PAYMENT_REFERENCE_MISMATCH" },
        });

        return { status: "rejected" as const };
      }

      const now = new Date();

      if (
        parsed.event === "payment.authorized" &&
        payment.status === "PENDING"
      ) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "PROCESSING",
            providerReference: paymentEntity.id,
          },
        });
      }

      if (
        parsed.event === "payment.failed" &&
        ["PENDING", "PROCESSING"].includes(payment.status)
      ) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            providerReference: paymentEntity.id,
            failedAt: now,
            failureReason:
              paymentEntity.error_description ??
              "Payment failed at the provider.",
          },
        });
      }

      if (
        parsed.event === "payment.captured" &&
        payment.status !== "REFUNDED" &&
        payment.status !== "PARTIALLY_REFUNDED"
      ) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "SUCCEEDED",
            providerReference: paymentEntity.id,
            paidAt: payment.paidAt ?? now,
            failedAt: null,
            failureReason: null,
          },
        });
      }

      await tx.paymentProviderEvent.update({
        where: { id: providerEvent.id },
        data: { processedAt: now },
      });

      return { status: "processed" as const };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { status: "duplicate" as const };
    }

    throw error;
  }
}
