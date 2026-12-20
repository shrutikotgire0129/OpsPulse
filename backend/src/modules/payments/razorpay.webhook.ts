import { createHmac, timingSafeEqual } from "node:crypto";

export interface RazorpayWebhookPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  error_description?: string;
}

export interface RazorpayWebhookEvent {
  event: string;
  payment: RazorpayWebhookPayment | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signature: string,
  secret: string,
): boolean {
  if (
    !Buffer.isBuffer(rawBody) ||
    typeof signature !== "string" ||
    typeof secret !== "string" ||
    secret.length === 0 ||
    !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(rawBody)
    .digest();

  const receivedSignature = Buffer.from(signature, "hex");

  if (receivedSignature.length !== expectedSignature.length) {
    return false;
  }

  return timingSafeEqual(expectedSignature, receivedSignature);
}

/**
 * Parses the Razorpay webhook envelope.
 *
 * Unknown event types are retained as valid events so the webhook
 * processor can record and acknowledge them without changing payments.
 */
export function parseRazorpayWebhookPayload(
  rawBody: Buffer,
): RazorpayWebhookEvent {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw new Error("Invalid Razorpay webhook body.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new Error("Invalid Razorpay webhook JSON.");
  }

  if (!isRecord(parsed) || typeof parsed.event !== "string") {
    throw new Error("Invalid Razorpay webhook event envelope.");
  }

  const event = parsed.event.trim();

  if (!event || event.length > 150) {
    throw new Error("Invalid Razorpay webhook event type.");
  }

  const payload = parsed.payload;

  if (!isRecord(payload)) {
    return { event, payment: null };
  }

  const paymentPayload = payload.payment;

  if (!isRecord(paymentPayload)) {
    return { event, payment: null };
  }

  const entity = paymentPayload.entity;

  if (!isRecord(entity)) {
    return { event, payment: null };
  }

  const { id, order_id, amount, currency, status, error_description } =
    entity;

  if (
    typeof id !== "string" ||
    !id ||
    id.length > 255 ||
    typeof order_id !== "string" ||
    !order_id ||
    order_id.length > 255 ||
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    typeof currency !== "string" ||
    !/^[A-Z]{3}$/.test(currency) ||
    typeof status !== "string" ||
    !status ||
    status.length > 100
  ) {
    throw new Error("Invalid Razorpay payment entity.");
  }

  if (
    error_description !== undefined &&
    (typeof error_description !== "string" ||
      error_description.length > 2000)
  ) {
    throw new Error("Invalid Razorpay payment error description.");
  }

  return {
    event,
    payment: {
      id,
      order_id,
      amount,
      currency,
      status,
      ...(typeof error_description === "string"
        ? { error_description }
        : {}),
    },
  };
}
