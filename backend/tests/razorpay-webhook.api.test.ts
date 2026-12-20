import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import type { Express } from "express";
import express from "express";
import test from "node:test";

import {
  errorHandler,
  notFoundHandler,
} from "../src/middleware/error-handler.js";
import {
  createRazorpayWebhookRouter,
} from "../src/modules/payments/razorpay-webhook.routes.js";

const TEST_SECRET = "razorpay_webhook_test_secret";

const validPayload = JSON.stringify({
  event: "payment.captured",
  payload: {
    payment: {
      entity: {
        id: "pay_test_123",
        order_id: "order_test_123",
        amount: 10000,
        currency: "INR",
        status: "captured",
      },
    },
  },
});

function sign(body: string): string {
  return createHmac("sha256", TEST_SECRET)
    .update(body)
    .digest("hex");
}

async function withServer(
  application: Express,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = application.listen(0);

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Unable to determine test server address.");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await callback(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
}

function createTestApp(
  secret: string | undefined = TEST_SECRET,
  processor: Parameters<typeof createRazorpayWebhookRouter>[1] = async () => ({
    status: "processed",
  }),
): Express {
  const application = express();

  application.use(
    "/webhooks/razorpay",
    createRazorpayWebhookRouter(secret, processor),
  );

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
}

test("Razorpay webhook rejects requests when webhook secret is not configured", async () => {
  await withServer(createTestApp(""), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: validPayload,
    });

    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "WEBHOOK_NOT_CONFIGURED");
  });
});

test("Razorpay webhook rejects requests with missing signature headers", async () => {
  await withServer(createTestApp(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: validPayload,
    });

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "WEBHOOK_HEADERS_MISSING");
  });
});

test("Razorpay webhook rejects blank and oversized event IDs", async () => {
  let processorCalled = false;

  const application = createTestApp(TEST_SECRET, async () => {
    processorCalled = true;
    return { status: "processed" as const };
  });

  await withServer(application, async (baseUrl) => {
    for (const testCase of [
      { eventId: "   ", expectedCode: "WEBHOOK_HEADERS_MISSING" },
      { eventId: "x".repeat(256), expectedCode: "INVALID_WEBHOOK_EVENT_ID" },
    ]) {
      const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": sign(validPayload),
          "x-razorpay-event-id": testCase.eventId,
        },
        body: validPayload,
      });

      const payload = await response.json();

      assert.equal(response.status, 400);
      assert.equal(payload.success, false);
      assert.equal(payload.error.code, testCase.expectedCode);
    }
  });

  assert.equal(processorCalled, false);
});

test("Razorpay webhook rejects invalid signatures", async () => {
  await withServer(createTestApp(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "0".repeat(64),
        "x-razorpay-event-id": "event_test_123",
      },
      body: validPayload,
    });

    const payload = await response.json();

    assert.equal(response.status, 401);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "INVALID_WEBHOOK_SIGNATURE");
  });
});

test("Razorpay webhook rejects malformed signed JSON payloads", async () => {
  const body = "{invalid-json";

  await withServer(createTestApp(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": sign(body),
        "x-razorpay-event-id": "event_test_123",
      },
      body,
    });

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "INVALID_WEBHOOK_PAYLOAD");
  });
});

test("Razorpay webhook accepts a valid signature and invokes the processor", async () => {
  let processorCalled = false;

  const application = createTestApp(TEST_SECRET, async ({ eventId, rawBody }) => {
    processorCalled = true;

    assert.equal(eventId, "event_test_123");
    assert.equal(rawBody.toString("utf8"), validPayload);

    return { status: "processed" as const };
  });

  await withServer(application, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": sign(validPayload),
        "x-razorpay-event-id": "event_test_123",
      },
      body: validPayload,
    });

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.received, true);
    assert.equal(payload.status, "processed");
    assert.equal(processorCalled, true);
  });
});


test("Production app exposes Razorpay webhook without session or organization authentication", async () => {
  const { app } = await import("../src/app.js");

  await withServer(app, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/v1/webhooks/razorpay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: validPayload,
      },
    );

    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "WEBHOOK_NOT_CONFIGURED");
    assert.notEqual(payload.error.code, "UNAUTHENTICATED");
  });
});
