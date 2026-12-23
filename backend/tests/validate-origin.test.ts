import assert from "node:assert/strict";
import test from "node:test";
import type { NextFunction, Request, Response } from "express";

import { env } from "../src/config/env.js";
import { ApiError } from "../src/lib/http/api-error.js";
import { validateRequestOrigin } from "../src/middleware/validate-origin.js";

function runMiddleware(method: string, origin?: string) {
  let receivedError: unknown;
  let nextCalled = false;

  const request = {
    method,
    get: (header: string) =>
      header.toLowerCase() === "origin" ? origin : undefined,
  } as unknown as Request;

  const response = {} as Response;

  const next: NextFunction = (error?: unknown) => {
    nextCalled = true;
    receivedError = error;
  };

  validateRequestOrigin(request, response, next);

  return { nextCalled, error: receivedError };
}

const allowedOrigin = new URL(env.FRONTEND_URL).origin;

test("allows safe methods without an Origin header", () => {
  const result = runMiddleware("GET");

  assert.equal(result.nextCalled, true);
  assert.equal(result.error, undefined);
});

test("allows state-changing requests from the configured frontend origin", () => {
  const result = runMiddleware("POST", allowedOrigin);

  assert.equal(result.nextCalled, true);
  assert.equal(result.error, undefined);
});

test("rejects state-changing requests without an Origin header", () => {
  const result = runMiddleware("POST");

  assert.equal(result.nextCalled, true);
  assert.ok(result.error instanceof ApiError);
  assert.equal(result.error.statusCode, 403);
  assert.equal(result.error.code, "ORIGIN_NOT_ALLOWED");
});

test("rejects state-changing requests from a mismatched origin", () => {
  const result = runMiddleware("DELETE", "https://attacker.example");

  assert.equal(result.nextCalled, true);
  assert.ok(result.error instanceof ApiError);
  assert.equal(result.error.statusCode, 403);
  assert.equal(result.error.code, "ORIGIN_NOT_ALLOWED");
});
