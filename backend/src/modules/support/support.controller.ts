import type { RequestHandler } from "express";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";
import { isOrganizationRole } from "../../middleware/authorization.js";
import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";

import {
  addSupportTicketMessage,
  assignSupportTicket,
  createSupportTicket,
  getSupportTicket,
  listSupportTickets,
  updateSupportTicketPriority,
  updateSupportTicketStatus,
} from "./support.service.js";

import type {
  AssignSupportTicketInput,
  CreateSupportTicketInput,
  CreateSupportTicketMessageInput,
  ListSupportTicketsQuery,
  UpdateSupportTicketPriorityInput,
  UpdateSupportTicketStatusInput,
  SupportContext,
} from "./support.types.js";

type ValidatedRequest = {
  params?: unknown;
  query?: unknown;
};

function getSupportContext(res: Parameters<RequestHandler>[1]): SupportContext {
  const organizationId: unknown = res.locals.organizationId;
  const authenticatedUser: unknown = res.locals.authenticatedUser;
  const role: unknown = res.locals.organizationRole;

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
    typeof authenticatedUser !== "object" ||
    authenticatedUser === null ||
    !("id" in authenticatedUser) ||
    typeof authenticatedUser.id !== "string" ||
    authenticatedUser.id.trim().length === 0
  ) {
    throw new ApiError(
      401,
      "AUTHENTICATED_USER_REQUIRED",
      "An authenticated user context is required.",
    );
  }

  if (!isOrganizationRole(role)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "A valid organization role is required.",
    );
  }

  const user = authenticatedUser as AuthenticatedUser;

  return {
    organizationId,
    userId: user.id,
    role,
  };
}

function getValidatedValue<T>(
  res: Parameters<RequestHandler>[1],
  key: "params" | "query",
): T {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const value = validatedRequest?.[key];

  if (value === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated request data is unavailable.",
    );
  }

  return value as T;
}

function getValidatedBody<T>(req: Parameters<RequestHandler>[0]): T {
  if (req.body === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated request body is unavailable.",
    );
  }

  return req.body as T;
}

export const createSupportTicketController: RequestHandler = async (
  req,
  res,
) => {
  const context = getSupportContext(res);
  const input = getValidatedBody<CreateSupportTicketInput>(req);

  const result = await createSupportTicket(context, input);

  return sendSuccess(res, result);
};

export const listSupportTicketsController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getSupportContext(res);
  const query = getValidatedValue<ListSupportTicketsQuery>(res, "query");

  const result = await listSupportTickets(context, query);

  return sendSuccess(res, result);
};

export const getSupportTicketController: RequestHandler = async (_req, res) => {
  const context = getSupportContext(res);
  const { ticketId } = getValidatedValue<{ ticketId: string }>(res, "params");

  const result = await getSupportTicket(context, ticketId);

  return sendSuccess(res, result);
};

export const addSupportTicketMessageController: RequestHandler = async (
  req,
  res,
) => {
  const context = getSupportContext(res);
  const { ticketId } = getValidatedValue<{ ticketId: string }>(res, "params");
  const input = getValidatedBody<CreateSupportTicketMessageInput>(req);

  const result = await addSupportTicketMessage(context, ticketId, input);

  return sendSuccess(res, result);
};

export const updateSupportTicketStatusController: RequestHandler = async (
  req,
  res,
) => {
  const context = getSupportContext(res);
  const { ticketId } = getValidatedValue<{ ticketId: string }>(res, "params");
  const input = getValidatedBody<UpdateSupportTicketStatusInput>(req);

  const result = await updateSupportTicketStatus(context, ticketId, input);

  return sendSuccess(res, result);
};

export const updateSupportTicketPriorityController: RequestHandler = async (
  req,
  res,
) => {
  const context = getSupportContext(res);
  const { ticketId } = getValidatedValue<{ ticketId: string }>(res, "params");
  const input = getValidatedBody<UpdateSupportTicketPriorityInput>(req);

  const result = await updateSupportTicketPriority(context, ticketId, input);

  return sendSuccess(res, result);
};

export const assignSupportTicketController: RequestHandler = async (
  req,
  res,
) => {
  const context = getSupportContext(res);
  const { ticketId } = getValidatedValue<{ ticketId: string }>(res, "params");
  const input = getValidatedBody<AssignSupportTicketInput>(req);

  const result = await assignSupportTicket(context, ticketId, input);

  return sendSuccess(res, result);
};
