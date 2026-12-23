import type { z } from "zod";

import type {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "./notification.schema.js";

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;

export type NotificationIdParams = z.infer<
  typeof notificationIdParamsSchema
>;

export interface NotificationContext {
  organizationId: string;
  userId: string;
}
