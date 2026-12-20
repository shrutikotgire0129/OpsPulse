import assert from "node:assert/strict";
import test from "node:test";

import {
  RazorpayClient,
  RazorpayError,
} from "../src/modules/payments/razorpay.client.js";

const credentials = {
  keyId: "rzp_test_example",
  keySecret: "test_secret",
};

function createOrderResponse(overrides: Record<string, unknown> = {}) {
  return {
    id: "order_test123",
    entity: "order",
    amount: 12550,
    amount_paid: 0,
    amount_due: 12550,
    currency: "INR",
    receipt: "payment_test123",
    status: "created",
    attempts: 0,
    created_at: 1797700000,
    ...overrides,
  };
}

test("Razorpay client", async (t) => {
  await t.test("rejects non-test credentials", () => {
    assert.throws(
      () =>
        new RazorpayClient({
          keyId: "rzp_live_example",
          keySecret: "secret",
        }),
      RazorpayError,
    );
  });

  await t.test("rejects empty credentials", () => {
    assert.throws(
      () =>
        new RazorpayClient({
          keyId: credentials.keyId,
          keySecret: " ",
        }),
      RazorpayError,
    );
  });

  await t.test("rejects invalid timeout", () => {
    assert.throws(
      () =>
        new RazorpayClient({
          ...credentials,
          timeoutMs: 0,
        }),
      RazorpayError,
    );
  });

  await t.test("creates an INR order using integer paise", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async (input, init) => {
        capturedUrl = String(input);
        capturedInit = init;

        return new Response(
          JSON.stringify(createOrderResponse()),
          { status: 200 },
        );
      },
    });

    const result = await client.createOrder({
      amountMinor: 12550n,
      receipt: "payment_test123",
    });

    assert.equal(capturedUrl, "https://api.razorpay.com/v1/orders");
    assert.equal(capturedInit?.method, "POST");

    const headers = new Headers(capturedInit?.headers);

    assert.equal(
      headers.get("Authorization"),
      `Basic ${Buffer.from(
        `${credentials.keyId}:${credentials.keySecret}`,
      ).toString("base64")}`,
    );

    assert.deepEqual(JSON.parse(String(capturedInit?.body)), {
      amount: 12550,
      currency: "INR",
      receipt: "payment_test123",
    });

    assert.equal(result.id, "order_test123");
    assert.equal(result.amount, 12550);
    assert.equal(result.currency, "INR");
  });

  await t.test("rejects zero and negative amounts", async () => {
    const client = new RazorpayClient(credentials);

    for (const amountMinor of [0n, -1n]) {
      await assert.rejects(
        client.createOrder({
          amountMinor,
          receipt: "payment_test123",
        }),
        RazorpayError,
      );
    }
  });

  await t.test("rejects amounts beyond safe integer range", async () => {
    const client = new RazorpayClient(credentials);

    await assert.rejects(
      client.createOrder({
        amountMinor: BigInt(Number.MAX_SAFE_INTEGER) + 1n,
        receipt: "payment_test123",
      }),
      RazorpayError,
    );
  });

  await t.test("rejects invalid receipts", async () => {
    const client = new RazorpayClient(credentials);

    for (const receipt of ["", " ".repeat(2), "r".repeat(41)]) {
      await assert.rejects(
        client.createOrder({
          amountMinor: 100n,
          receipt,
        }),
        RazorpayError,
      );
    }
  });

  await t.test("rejects more than 15 notes", async () => {
    const client = new RazorpayClient(credentials);
    const notes = Object.fromEntries(
      Array.from({ length: 16 }, (_, index) => [
        `key${index}`,
        `value${index}`,
      ]),
    );

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
        notes,
      }),
      RazorpayError,
    );
  });

  await t.test("rejects invalid note values", async () => {
    const client = new RazorpayClient(credentials);

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
        notes: {
          invalid: "x".repeat(257),
        },
      }),
      RazorpayError,
    );
  });

  await t.test("sanitizes provider error responses", async () => {
    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "BAD_REQUEST_ERROR",
              description: "Sensitive provider response",
            },
          }),
          { status: 400 },
        ),
    });

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
      }),
      (error: unknown) => {
        assert.ok(error instanceof RazorpayError);
        assert.equal(error.status, 400);
        assert.equal(error.code, "BAD_REQUEST_ERROR");
        assert.equal(
          error.message,
          "Razorpay rejected the API request.",
        );
        assert.equal(
          error.message.includes("Sensitive provider response"),
          false,
        );

        return true;
      },
    );
  });

  await t.test("rejects malformed provider responses", async () => {
    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async () =>
        new Response(JSON.stringify({ unexpected: true }), {
          status: 200,
        }),
    });

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
      }),
      RazorpayError,
    );
  });

  await t.test("rejects provider orders with invalid numeric fields", async (t) => {
    const invalidResponses: Array<{
      name: string;
      response: ReturnType<typeof createOrderResponse>;
    }> = [
      { name: "negative amount_paid", response: createOrderResponse({ amount_paid: -1 }) },
      { name: "fractional amount_paid", response: createOrderResponse({ amount_paid: 0.5 }) },
      { name: "unsafe amount_paid", response: createOrderResponse({ amount_paid: Number.MAX_SAFE_INTEGER + 1 }) },
      { name: "negative amount_due", response: createOrderResponse({ amount_due: -1 }) },
      { name: "fractional amount_due", response: createOrderResponse({ amount_due: 0.5 }) },
      { name: "unsafe amount_due", response: createOrderResponse({ amount_due: Number.MAX_SAFE_INTEGER + 1 }) },
      { name: "negative attempts", response: createOrderResponse({ attempts: -1 }) },
      { name: "fractional attempts", response: createOrderResponse({ attempts: 0.5 }) },
      { name: "unsafe attempts", response: createOrderResponse({ attempts: Number.MAX_SAFE_INTEGER + 1 }) },
      { name: "zero created_at", response: createOrderResponse({ created_at: 0 }) },
      { name: "negative created_at", response: createOrderResponse({ created_at: -1 }) },
      { name: "fractional created_at", response: createOrderResponse({ created_at: 0.5 }) },
      { name: "unsafe created_at", response: createOrderResponse({ created_at: Number.MAX_SAFE_INTEGER + 1 }) },
    ];

    for (const invalid of invalidResponses) {
      await t.test(invalid.name, async () => {
        const client = new RazorpayClient({
          ...credentials,
          fetchImpl: async () =>
            new Response(JSON.stringify(invalid.response), {
              status: 200,
            }),
        });

        await assert.rejects(
          client.createOrder({
            amountMinor: 12550n,
            receipt: "payment_test123",
          }),
          RazorpayError,
        );
      });
    }
  });
  await t.test("rejects a provider order with mismatched amount", async () => {
    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async () =>
        new Response(
          JSON.stringify(createOrderResponse({ amount: 999 })),
          { status: 200 },
        ),
      });

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
      }),
      RazorpayError,
    );
  });

  await t.test("rejects a provider order with mismatched currency", async () => {
    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async () =>
        new Response(
          JSON.stringify(createOrderResponse({ currency: "USD" })),
          { status: 200 },
        ),
      });

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
      }),
      RazorpayError,
    );
  });

  await t.test("handles network failures without exposing details", async () => {
    const client = new RazorpayClient({
      ...credentials,
      fetchImpl: async () => {
        throw new Error("Sensitive network details");
      },
    });

    await assert.rejects(
      client.createOrder({
        amountMinor: 100n,
        receipt: "payment_test123",
      }),
      (error: unknown) => {
        assert.ok(error instanceof RazorpayError);
        assert.equal(
          error.message,
          "Unable to reach Razorpay. The provider request may have an unknown outcome.",
        );
        assert.equal(
          error.message.includes("Sensitive network details"),
          false,
        );

        return true;
      },
    );
  });
});
