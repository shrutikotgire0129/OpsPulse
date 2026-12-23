import { z } from "zod";

export const listNotificationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const notificationIdParamsSchema = z
  .object({
    notificationId: z.string().trim().min(1).max(30),
  })
  .strict();
