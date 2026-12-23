import type { RequestHandler } from "express";

import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";
import {
  isOrganizationRole,
} from "../../middleware/authorization.js";
import {
  createOrganizationInvitation,
  listOrganizationInvitations,
  revokeOrganizationInvitation,
} from "./invitations.service.js";
import type {
  CreateInvitationInput,
  InvitationParams,
} from "./invitations.schema.js";

type AuthenticatedUser = {
  id?: unknown;
};

type ValidatedRequest = {
  params?: unknown;
};

function getInvitationManagementContext(
  res: Parameters<RequestHandler>[1],
) {
  const organizationId: unknown = res.locals.organizationId;
  const organizationRole: unknown = res.locals.organizationRole;
  const authenticatedUser = res.locals.authenticatedUser as
    | AuthenticatedUser
    | undefined;

  if (
    typeof organizationId !== "string" ||
    organizationId.trim().length === 0
  ) {
    throw new ApiError(
      401,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "An authenticated organization context is required.",
    );
  }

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

  if (!isOrganizationRole(organizationRole)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "A valid organization role is required.",
    );
  }

  return {
    organizationId,
    actorUserId: authenticatedUser.id,
  };
}

function getValidatedInvitationParams(
  res: Parameters<RequestHandler>[1],
): InvitationParams {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  if (validatedRequest?.params === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated invitation parameters are unavailable.",
    );
  }

  return validatedRequest.params as InvitationParams;
}

export const createOrganizationInvitationController: RequestHandler =
  async (req, res) => {
    const context = getInvitationManagementContext(res);
    const input = req.body as CreateInvitationInput;

    const result = await createOrganizationInvitation(context, input);

    return sendSuccess(res, result, 201);
  };

export const listOrganizationInvitationsController: RequestHandler =
  async (_req, res) => {
    const context = getInvitationManagementContext(res);

    const invitations = await listOrganizationInvitations(
      context.organizationId,
    );

    return sendSuccess(res, invitations);
  };

export const revokeOrganizationInvitationController: RequestHandler =
  async (_req, res) => {
    const context = getInvitationManagementContext(res);
    const { invitationId } = getValidatedInvitationParams(res);

    const invitation = await revokeOrganizationInvitation(
      context.organizationId,
      invitationId,
    );

    return sendSuccess(res, invitation);
  };
