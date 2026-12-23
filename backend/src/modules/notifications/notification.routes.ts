import { Router, type Router as ExpressRouter } from "express";

import {
  validateParams,
  validateQuery,
} from "../../middleware/validate-request.js";

import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "./notification.schema.js";

import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
} from "./notification.controller.js";

const notificationRouter: ExpressRouter = Router();

notificationRouter.get(
  "/",
  validateQuery(listNotificationsQuerySchema),
  listNotificationsController,
);

notificationRouter.patch(
  "/:notificationId/read",
  validateParams(notificationIdParamsSchema),
  markNotificationReadController,
);

notificationRouter.post(
  "/read-all",
  markAllNotificationsReadController,
);

export { notificationRouter };
