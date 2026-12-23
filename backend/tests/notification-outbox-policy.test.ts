import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_DELIVERY_ATTEMPTS,
  getDeliveryFailure,
  getRetryDelay,
  sanitizeDeliveryError,
} from "../src/modules/notifications/notification-outbox.policy.js";

test("uses exponential retry delays", () => {
  assert.equal(getRetryDelay(1), 1_000);
  assert.equal(getRetryDelay(2), 2_000);
  assert.equal(getRetryDelay(3), 4_000);
  assert.equal(getRetryDelay(4), 8_000);
});

test("caps retry delay at five minutes", () => {
  assert.equal(getRetryDelay(10), 300_000);
  assert.equal(getRetryDelay(20), 300_000);
});

test("reschedules failed deliveries before the attempt limit", () => {
  const now = 1_000_000;
  const result = getDeliveryFailure(3, new Error("Socket unavailable"), now);

  assert.equal(result.status, "PENDING");
  assert.equal(result.availableAt.getTime(), now + 4_000);
  assert.equal(result.lastError, "Socket unavailable");
});

test("marks a delivery failed after the maximum attempts", () => {
  const now = 1_000_000;
  const result = getDeliveryFailure(
    MAX_DELIVERY_ATTEMPTS,
    new Error("Socket unavailable"),
    now,
  );

  assert.equal(result.status, "FAILED");
  assert.equal(result.availableAt.getTime(), now);
});

test("sanitizes credentials from stored errors", () => {
  assert.equal(
    sanitizeDeliveryError(
      new Error("token=abc123 Authorization: Bearer sensitive-value"),
    ),
    "token=[REDACTED] Authorization: Bearer [REDACTED]",
  );
});

test("truncates stored errors to 4000 characters", () => {
  assert.equal(sanitizeDeliveryError(new Error("x".repeat(5_000))).length, 4_000);
});

test("uses a safe message for non-Error failures", () => {
  assert.equal(
    sanitizeDeliveryError("unexpected failure"),
    "Notification delivery failed.",
  );
});
