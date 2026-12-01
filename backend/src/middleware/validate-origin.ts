import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { ApiError } from "../lib/http/api-error.js";

const ALLOWED_ORIGIN = new URL(env.FRONTEND_URL).origin;

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const validateRequestOrigin: RequestHandler = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const requestOrigin = req.get("Origin");

  if (!requestOrigin || requestOrigin !== ALLOWED_ORIGIN) {
    return next(
      new ApiError(
        403,
        "ORIGIN_NOT_ALLOWED",
        "The request origin is not allowed.",
      ),
    );
  }

  return next();
};
