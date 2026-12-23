import type { RequestHandler } from "express";

import { env } from "../../config/env.js";
import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";
import {
  acceptOrganizationInvitation,
  registerWithOrganizationInvitation,
} from "./invitations.service.js";
import type {
  AcceptInvitationInput,
  RegisterInvitationInput,
} from "./invitations.schema.js";
import { SESSION_COOKIE_NAME } from "../auth/session.js";

type AuthenticatedUser = {
  id?: unknown;
};

export const acceptOrganizationInvitationController: RequestHandler =
  async (req, res) => {
    const authenticatedUser = res.locals.authenticatedUser as
      | AuthenticatedUser
      | undefined;

    if (
      typeof authenticatedUser?.id !== "string" ||
      authenticatedUser.id.trim().length === 0
    ) {
      throw new ApiError(
        401,
        "AUTHENTICATION_REQUIRED",
        "An authenticated user is required.",
      );
    }

    const input = req.body as AcceptInvitationInput;

    const membership = await acceptOrganizationInvitation(
      authenticatedUser.id,
      input,
    );

    return sendSuccess(res, membership);
  };

export const registerWithInvitationController: RequestHandler =
  async (req, res) => {
    const input = req.body as RegisterInvitationInput;

    const result = await registerWithOrganizationInvitation(input);

    res.cookie(SESSION_COOKIE_NAME, result.sessionToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
      expires: result.expiresAt,
    });

    return sendSuccess(
      res,
      {
        user: result.user,
        organizations: result.organizations,
        expiresAt: result.expiresAt,
      },
      201,
    );
  };
