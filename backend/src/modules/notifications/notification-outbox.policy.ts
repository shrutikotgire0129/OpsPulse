export const MAX_DELIVERY_ATTEMPTS = 10;
export const BASE_RETRY_DELAY_MS = 1_000;
export const MAX_RETRY_DELAY_MS = 300_000;
export const MAX_STORED_ERROR_LENGTH = 4_000;

export function getRetryDelay(attempts: number): number {
  return Math.min(
    BASE_RETRY_DELAY_MS * 2 ** Math.max(0, attempts - 1),
    MAX_RETRY_DELAY_MS,
  );
}

export function sanitizeDeliveryError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Notification delivery failed.";

  return message
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(
      /\b(password|token|secret|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
      "$1=[REDACTED]",
    )
    .slice(0, MAX_STORED_ERROR_LENGTH);
}

export function getDeliveryFailure(
  attempts: number,
  error: unknown,
  now = Date.now(),
): {
  status: "PENDING" | "FAILED";
  availableAt: Date;
  lastError: string;
} {
  const exhausted = attempts >= MAX_DELIVERY_ATTEMPTS;

  return {
    status: exhausted ? "FAILED" : "PENDING",
    availableAt: new Date(
      exhausted ? now : now + getRetryDelay(attempts),
    ),
    lastError: sanitizeDeliveryError(error),
  };
}
