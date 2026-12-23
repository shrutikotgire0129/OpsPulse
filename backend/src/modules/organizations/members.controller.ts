import type { RequestHandler } from "express";

import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";
import {
  isOrganizationRole,
  type OrganizationRole,
} from "../../middleware/authorization.js";

import {
  listOrganizationMembers,
  removeOrganizationMember,
  updateOrganizationMemberRole,
} from "./members.service.js";
import type {
  MemberParams,
  UpdateMemberRoleInput,
} from "./members.schema.js";

type ValidatedRequest = {
  params?: unknown;
};

type AuthenticatedUser = {
  id?: unknown;
};

type MemberManagementContext = {
  organizationId: string;
  actorUserId: string;
  actorRole: OrganizationRole;
};

function getMemberManagementContext(
  res: Parameters<RequestHandler>[1],
): MemberManagementContext {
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
    actorRole: organizationRole,
  };
}

function getValidatedParams(
  res: Parameters<RequestHandler>[1],
): MemberParams {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const params = validatedRequest?.params;

  if (params === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated membership parameters are unavailable.",
    );
  }

  return params as MemberParams;
}

export const listOrganizationMembersController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getMemberManagementContext(res);

  const members = await listOrganizationMembers(context.organizationId);

  return sendSuccess(res, members);
};

export const updateOrganizationMemberRoleController: RequestHandler = async (
  req,
  res,
) => {
  const context = getMemberManagementContext(res);
  const { membershipId } = getValidatedParams(res);
  const input = req.body as UpdateMemberRoleInput;

  const member = await updateOrganizationMemberRole(
    context,
    membershipId,
    input,
  );

  return sendSuccess(res, member);
};

export const removeOrganizationMemberController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getMemberManagementContext(res);
  const { membershipId } = getValidatedParams(res);

  const result = await removeOrganizationMember(context, membershipId);

  return sendSuccess(res, result);
};
