import assert from "node:assert/strict";
import { test } from "node:test";

import { parseRazorpayWebhookPayload } from "../src/modules/payments/razorpay.webhook.js";

function payload(overrides: Record<string, unknown> = {}) {
  return Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_123",
            order_id: "order_test_123",
            amount: 12550,
            currency: "INR",
            status: "captured",
          },
        },
      },
      ...overrides,
    }),
  );
}

test("parses a valid captured payment event", () => {
  const result = parseRazorpayWebhookPayload(payload());

  assert.equal(result.event, "payment.captured");
  assert.deepEqual(result.payment, {
    id: "pay_test_123",
    order_id: "order_test_123",
    amount: 12550,
    currency: "INR",
    status: "captured",
  });
});

test("accepts an unknown event without a payment entity", () => {
  const result = parseRazorpayWebhookPayload(
    Buffer.from(JSON.stringify({ event: "subscription.activated" })),
  );

  assert.equal(result.event, "subscription.activated");
  assert.equal(result.payment, null);
});

test("rejects an empty body", () => {
  assert.throws(
    () => parseRazorpayWebhookPayload(Buffer.alloc(0)),
    /Invalid Razorpay webhook body/,
  );
});

test("rejects malformed JSON", () => {
  assert.throws(
    () => parseRazorpayWebhookPayload(Buffer.from("{invalid")),
    /Invalid Razorpay webhook JSON/,
  );
});

test("rejects a missing event type", () => {
  assert.throws(
    () => parseRazorpayWebhookPayload(Buffer.from('{"payload":{}}')),
    /Invalid Razorpay webhook event envelope/,
  );
});

test("rejects invalid payment amounts", () => {
  for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const body = JSON.parse(payload().toString("utf8"));
    body.payload.payment.entity.amount = amount;

    assert.throws(
      () => parseRazorpayWebhookPayload(Buffer.from(JSON.stringify(body))),
      /Invalid Razorpay payment entity/,
    );
  }
});

test("rejects missing provider references", () => {
  const body = JSON.parse(payload().toString("utf8"));
  delete body.payload.payment.entity.order_id;

  assert.throws(
    () => parseRazorpayWebhookPayload(Buffer.from(JSON.stringify(body))),
    /Invalid Razorpay payment entity/,
  );
});

test("rejects invalid currency", () => {
  const body = JSON.parse(payload().toString("utf8"));
  body.payload.payment.entity.currency = "INR1";

  assert.throws(
    () => parseRazorpayWebhookPayload(Buffer.from(JSON.stringify(body))),
    /Invalid Razorpay payment entity/,
  );
});
