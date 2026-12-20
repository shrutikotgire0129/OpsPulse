import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import {
  verifyRazorpayWebhookSignature,
} from "../src/modules/payments/razorpay.webhook.js";

const secret = "test_webhook_secret";
const rawBody = Buffer.from(
  '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_test123"}}}}',
  "utf8",
);

function createSignature(body: Buffer, signingSecret = secret): string {
  return createHmac("sha256", signingSecret)
    .update(body)
    .digest("hex");
}

test("Razorpay webhook signature verification", async (t) => {
  await t.test("accepts a valid signature for the exact raw body", () => {
    const signature = createSignature(rawBody);

    assert.equal(
      verifyRazorpayWebhookSignature(rawBody, signature, secret),
      true,
    );
  });

  await t.test("accepts an uppercase hexadecimal signature", () => {
    const signature = createSignature(rawBody).toUpperCase();

    assert.equal(
      verifyRazorpayWebhookSignature(rawBody, signature, secret),
      true,
    );
  });

  await t.test("rejects a body modified after signing", () => {
    const signature = createSignature(rawBody);
    const modifiedBody = Buffer.from(
      '{"event":"payment.failed"}',
      "utf8",
    );

    assert.equal(
      verifyRazorpayWebhookSignature(modifiedBody, signature, secret),
      false,
    );
  });

  await t.test("rejects a signature generated with another secret", () => {
    const signature = createSignature(rawBody, "different_secret");

    assert.equal(
      verifyRazorpayWebhookSignature(rawBody, signature, secret),
      false,
    );
  });

  await t.test("rejects malformed hexadecimal signatures", () => {
    for (const signature of [
      "",
      "invalid",
      "g".repeat(64),
      "a".repeat(63),
      "a".repeat(66),
    ]) {
      assert.equal(
        verifyRazorpayWebhookSignature(rawBody, signature, secret),
        false,
      );
    }
  });

  await t.test("rejects an empty webhook secret", () => {
    const signature = createSignature(rawBody);

    assert.equal(
      verifyRazorpayWebhookSignature(rawBody, signature, ""),
      false,
    );
  });
});
