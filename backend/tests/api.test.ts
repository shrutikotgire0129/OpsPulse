import assert from "node:assert/strict";
import { once } from "node:events";
import type { Express } from "express";
import express from "express";
import test from "node:test";
import { z } from "zod";

import { app } from "../src/app.js";
import {
  createHttpErrorLogEntry,
  errorHandler,
} from "../src/middleware/error-handler.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../src/middleware/validate-request.js";
import { env } from "../src/config/env.js";
import { validateRequestOrigin } from "../src/middleware/validate-origin.js";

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
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}

function createValidationTestApp(): Express {
  const testApp = express();

  testApp.use(express.json());

  testApp.post(
    "/body",
    validateBody(
      z.object({
        name: z.string().trim().min(2),
      }),
    ),
    (req, res) => {
      res.json({
        data: req.body,
      });
    },
  );

  testApp.get(
    "/query",
    validateQuery(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
      }),
    ),
    (_req, res) => {
      res.json({
        data: res.locals.validatedRequest.query,
      });
    },
  );

  testApp.get(
    "/items/:itemId",
    validateParams(
      z.object({
        itemId: z.string().uuid(),
      }),
    ),
    (_req, res) => {
      res.json({
        data: res.locals.validatedRequest.params,
      });
    },
  );

  testApp.use(errorHandler);

  return testApp;
}

function createOriginTestApp(): Express {
  const testApp = express();

  testApp.use(validateRequestOrigin);

  testApp.get("/resource", (_req, res) => {
    res.json({ success: true });
  });

  testApp.post("/resource", (_req, res) => {
    res.json({ success: true });
  });

  testApp.options("/resource", (_req, res) => {
    res.sendStatus(204);
  });

  testApp.use(errorHandler);

  return testApp;
}

test("GET /api/v1/health returns the standard success response", async () => {
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`);

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.data.status, "ok");

    const requestId = response.headers.get("x-request-id");

    assert.ok(requestId);
    assert.equal(payload.meta.requestId, requestId);
  });
});

test("Unknown API routes return a standardized 404 response", async () => {
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/unknown-route`);

    const payload = await response.json();

    assert.equal(response.status, 404);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "ROUTE_NOT_FOUND");
    assert.ok(payload.meta.requestId);
  });
});

test("Malformed JSON returns a standardized 400 response", async () => {
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: '{"broken":',
    });

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "INVALID_JSON");
  });
});

test("Body validation accepts and transforms valid input", async () => {
  const testApp = createValidationTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/body`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "  OpsPulse  ",
      }),
    });

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.data.name, "OpsPulse");
  });
});

test("Body validation rejects invalid input", async () => {
  const testApp = createValidationTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/body`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: " ",
      }),
    });

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "VALIDATION_ERROR");
    assert.ok(payload.error.details.length > 0);
  });
});

test("Query validation coerces and applies default values", async () => {
  const testApp = createValidationTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/query?page=3`);

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.data.page, 3);
    assert.equal(typeof payload.data.page, "number");
  });
});

test("Query validation rejects invalid values", async () => {
  const testApp = createValidationTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/query?page=invalid`);

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.error.code, "VALIDATION_ERROR");
  });
});

test("Parameter validation accepts valid UUIDs", async () => {
  const testApp = createValidationTestApp();
  const itemId = "550e8400-e29b-41d4-a716-446655440000";

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/items/${itemId}`);

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.data.itemId, itemId);
  });
});

test("Parameter validation rejects invalid UUIDs", async () => {
  const testApp = createValidationTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/items/not-a-uuid`);

    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.error.code, "VALIDATION_ERROR");
  });
});

test("Oversized JSON requests return a standardized 413 response", async () => {
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payload: "x".repeat(1024 * 1024),
      }),
    });

    const payload = await response.json();

    assert.equal(response.status, 413);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "PAYLOAD_TOO_LARGE");
    assert.ok(payload.meta.requestId);
  });
});

test("Origin validation allows requests from the configured frontend", async () => {
  const testApp = createOriginTestApp();
  const allowedOrigin = new URL(env.FRONTEND_URL).origin;

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/resource`, {
      method: "POST",
      headers: {
        Origin: allowedOrigin,
      },
    });

    assert.equal(response.status, 200);
  });
});

test("Origin validation rejects requests without an Origin header", async () => {
  const testApp = createOriginTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/resource`, {
      method: "POST",
    });

    const payload = await response.json();

    assert.equal(response.status, 403);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
  });
});

test("Origin validation rejects untrusted origins", async () => {
  const testApp = createOriginTestApp();

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/resource`, {
      method: "POST",
      headers: {
        Origin: "https://attacker.example",
      },
    });

    const payload = await response.json();

    assert.equal(response.status, 403);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
  });
});

test("Origin validation allows safe methods and CORS preflight", async () => {
  const testApp = createOriginTestApp();

  await withServer(testApp, async (baseUrl) => {
    const getResponse = await fetch(`${baseUrl}/resource`);

    const optionsResponse = await fetch(`${baseUrl}/resource`, {
      method: "OPTIONS",
    });

    assert.equal(getResponse.status, 200);
    assert.equal(optionsResponse.status, 204);
  });
});

test("Production error logs do not expose exception messages or stack traces", () => {
  const secret = "postgresql://user:secret@localhost:5432/database";
  const error = new Error(`Database connection failed: ${secret}`);

  const logEntry = createHttpErrorLogEntry(
    error,
    "test-request-id",
    "production",
  );

  const serialized = JSON.stringify(logEntry);

  assert.equal(logEntry.level, "error");
  assert.equal(logEntry.event, "http_error");
  assert.equal(logEntry.requestId, "test-request-id");
  assert.equal(logEntry.message, "An unexpected server error occurred.");
  assert.equal("stack" in logEntry, false);
  assert.equal(serialized.includes(secret), false);
});

test("Development error logs retain diagnostic messages and stack traces", () => {
  const error = new Error("Database connection failed");

  const logEntry = createHttpErrorLogEntry(
    error,
    "test-request-id",
    "development",
  );

  assert.equal(logEntry.message, error.message);
  assert.equal(logEntry.stack, error.stack);
  assert.equal(logEntry.requestId, "test-request-id");
});
