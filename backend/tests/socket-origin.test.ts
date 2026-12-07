import assert from "node:assert/strict";
import test from "node:test";

import { isAllowedRequestOrigin } from "../src/sockets/origin.js";

const allowedOrigin = "https://opspulse-0nzr.onrender.com";

test("accepts an exact matching Origin", () => {
  assert.equal(
    isAllowedRequestOrigin({ origin: allowedOrigin }, allowedOrigin),
    true,
  );
});

test("rejects a mismatched Origin even when Referer matches", () => {
  assert.equal(
    isAllowedRequestOrigin(
      {
        origin: "https://attacker.example",
        referer: `${allowedOrigin}/dashboard`,
      },
      allowedOrigin,
    ),
    false,
  );
});

test("accepts a matching Referer when Origin is absent", () => {
  assert.equal(
    isAllowedRequestOrigin(
      { referer: `${allowedOrigin}/dashboard` },
      allowedOrigin,
    ),
    true,
  );
});

test("rejects a mismatched Referer when Origin is absent", () => {
  assert.equal(
    isAllowedRequestOrigin(
      { referer: "https://attacker.example/dashboard" },
      allowedOrigin,
    ),
    false,
  );
});

test("rejects an invalid Referer when Origin is absent", () => {
  assert.equal(
    isAllowedRequestOrigin({ referer: "not-a-valid-url" }, allowedOrigin),
    false,
  );
});

test("rejects requests with neither Origin nor Referer", () => {
  assert.equal(isAllowedRequestOrigin({}, allowedOrigin), false);
});
