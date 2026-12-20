import assert from "node:assert/strict";
import test from "node:test";

import { RazorpayError } from "../src/modules/payments/razorpay.client.js";
import { inrToPaise } from "../src/modules/payments/razorpay.money.js";

test("Razorpay INR-to-paise conversion", async (t) => {
  await t.test("converts whole rupee amounts", () => {
    assert.equal(inrToPaise("100"), 10000n);
    assert.equal(inrToPaise("1"), 100n);
  });

  await t.test("converts decimal rupee amounts exactly", () => {
    assert.equal(inrToPaise("125.5"), 12550n);
    assert.equal(inrToPaise("125.50"), 12550n);
    assert.equal(inrToPaise("0.01"), 1n);
    assert.equal(inrToPaise("0.1"), 10n);
  });

  await t.test("rejects more than two decimal places", () => {
    for (const amount of ["1.001", "10.1234", "0.001"]) {
      assert.throws(() => inrToPaise(amount), RazorpayError);
    }
  });

  await t.test("rejects invalid monetary formats", () => {
    for (const amount of [
      "",
      " ",
      "-1",
      "+1",
      "01",
      "1e2",
      "1,000",
      "NaN",
      "Infinity",
    ]) {
      assert.throws(() => inrToPaise(amount), RazorpayError);
    }
  });

  await t.test("rejects zero amounts", () => {
    for (const amount of ["0", "0.0", "0.00"]) {
      assert.throws(() => inrToPaise(amount), RazorpayError);
    }
  });

  await t.test("rejects values beyond safe integer paise", () => {
    assert.throws(
      () => inrToPaise("90071992547409.92"),
      RazorpayError,
    );
  });
});
