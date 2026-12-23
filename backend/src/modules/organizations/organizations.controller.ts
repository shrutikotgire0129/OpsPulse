import type { RequestHandler } from "express";

import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";

import {
  getCurrentOrganization,
  updateCurrentOrganization,
} from "./organizations.service.js";
import type { UpdateOrganizationInput } from "./organizations.schema.js";

function getOrganizationId(res: Parameters<RequestHandler>[1]): string {
  const organizationId: unknown = res.locals.organizationId;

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

  return organizationId;
}

export const getCurrentOrganizationController: RequestHandler = async (
  _req,
  res,
) => {
  const organizationId = getOrganizationId(res);
  const organization = await getCurrentOrganization(organizationId);

  return sendSuccess(res, organization);
};

export const updateCurrentOrganizationController: RequestHandler = async (
  req,
  res,
) => {
  const organizationId = getOrganizationId(res);
  const input = req.body as UpdateOrganizationInput;

  const organization = await updateCurrentOrganization(
    organizationId,
    input,
  );

  return sendSuccess(res, organization);
};
