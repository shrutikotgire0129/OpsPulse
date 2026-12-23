import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";

import type {
  ListNotificationsQuery,
  NotificationContext,
} from "./notification.types.js";

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  message: true,
  data: true,
  readAt: true,
  createdAt: true,
} as const;

export async function listNotifications(
  context: NotificationContext,
  query: ListNotificationsQuery,
) {
  const where = {
    organizationId: context.organizationId,
    recipientId: context.userId,
  };

  const unreadWhere = {
    ...where,
    readAt: null,
  };

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      select: notificationSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: unreadWhere }),
  ]);

  return {
    items,
    unreadCount,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function markNotificationRead(
  context: NotificationContext,
  notificationId: string,
) {
  const where = {
    id: notificationId,
    organizationId: context.organizationId,
    recipientId: context.userId,
  };

  const readAt = new Date();

  const result = await prisma.notification.updateMany({
    where: {
      ...where,
      readAt: null,
    },
    data: {
      readAt,
    },
  });

  const notification = await prisma.notification.findFirst({
    where,
    select: notificationSelect,
  });

  if (!notification) {
    throw new ApiError(
      404,
      "NOTIFICATION_NOT_FOUND",
      "Notification not found.",
    );
  }

  return {
    notification,
    changed: result.count === 1,
  };
}

export async function markAllNotificationsRead(
  context: NotificationContext,
) {
  const readAt = new Date();

  const result = await prisma.notification.updateMany({
    where: {
      organizationId: context.organizationId,
      recipientId: context.userId,
      readAt: null,
    },
    data: {
      readAt,
    },
  });

  return {
    updatedCount: result.count,
    readAt: result.count > 0 ? readAt : null,
  };
}
