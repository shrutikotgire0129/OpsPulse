import { RazorpayError } from "./razorpay.client.js";

/**
 * Converts an INR decimal amount into integer paise.
 *
 * Accepts decimal strings only, avoiding floating-point arithmetic.
 * Examples: "100" -> 10000n, "125.5" -> 12550n.
 */
export function inrToPaise(amount: string): bigint {
  const normalized = amount.trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(normalized)) {
    throw new RazorpayError(
      "Razorpay payments require INR amounts with at most two decimal places.",
    );
  }

  const [wholePart, fractionalPart = ""] = normalized.split(".");

  const whole = BigInt(wholePart!);
  const fraction = BigInt(fractionalPart.padEnd(2, "0") || "0");

  const amountMinor = whole * 100n + fraction;

  if (amountMinor <= 0n) {
    throw new RazorpayError("Razorpay payment amount must be positive.");
  }

  if (amountMinor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RazorpayError("Razorpay payment amount is too large.");
  }

  return amountMinor;
}
