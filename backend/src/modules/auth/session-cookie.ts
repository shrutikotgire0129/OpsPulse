import type { CookieOptions } from "express";

import { env } from "../../config/env.js";

export function getSessionCookieOptions(
  expiresAt?: Date,
): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}
