import type { RequestHandler } from "express";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";
import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";
import { publishUserNotificationEvent } from "../../sockets/index.js";

import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notification.service.js";

import type {
  ListNotificationsQuery,
  NotificationContext,
} from "./notification.types.js";

type ValidatedRequest = {
  query?: unknown;
  params?: unknown;
};

function getNotificationContext(
  res: Parameters<RequestHandler>[1],
): NotificationContext {
  const organizationId: unknown = res.locals.organizationId;
  const authenticatedUser: unknown = res.locals.authenticatedUser;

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

  const user = authenticatedUser as AuthenticatedUser;

  return {
    organizationId,
    userId: user.id,
  };
}

function getValidatedValue<T>(
  res: Parameters<RequestHandler>[1],
  key: "query" | "params",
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

export const listNotificationsController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getNotificationContext(res);
  const query = getValidatedValue<ListNotificationsQuery>(res, "query");

  const result = await listNotifications(context, query);

  return sendSuccess(res, result);
};

export const markNotificationReadController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getNotificationContext(res);
  const { notificationId } = getValidatedValue<{
    notificationId: string;
  }>(res, "params");

  const result = await markNotificationRead(context, notificationId);

  if (result.changed) {
    await publishUserNotificationEvent(
      context.organizationId,
      context.userId,
      "notification:read",
      {
        id: result.notification.id,
        readAt: result.notification.readAt,
      },
    );
  }

  return sendSuccess(res, result);
};

export const markAllNotificationsReadController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getNotificationContext(res);
  const result = await markAllNotificationsRead(context);

  if (result.updatedCount > 0 && result.readAt) {
    await publishUserNotificationEvent(
      context.organizationId,
      context.userId,
      "notification:read",
      {
        readAt: result.readAt,
        updatedCount: result.updatedCount,
        all: true,
      },
    );
  }

  return sendSuccess(res, result);
};
