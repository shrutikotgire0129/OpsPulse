import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type Express } from "express";
import test from "node:test";

import { errorHandler } from "../src/middleware/error-handler.js";
import { createReadinessHandler } from "../src/modules/health/health.controller.js";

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

function createReadinessTestApp(
  databaseProbe: () => Promise<unknown>,
): Express {
  const testApp = express();

  testApp.get("/api/v1/health/ready", createReadinessHandler(databaseProbe));

  testApp.use(errorHandler);

  return testApp;
}

test("GET /api/v1/health/ready returns ready when the database responds", async () => {
  const testApp = createReadinessTestApp(async () => []);

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health/ready`);

    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.data.status, "ready");
    assert.equal(payload.data.service, "opspulse-api");
    assert.equal(payload.data.checks.database, "connected");
    assert.ok(payload.data.timestamp);
  });
});

test("GET /api/v1/health/ready returns 503 when the database is unavailable", async () => {
  const testApp = createReadinessTestApp(async () => {
    throw new Error("Database unavailable");
  });

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health/ready`);

    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "SERVICE_NOT_READY");
    assert.equal(
      payload.error.message,
      "The service is temporarily unavailable.",
    );
  });
});
