import { Router, type Router as ExpressRouter } from "express";

import { authorize } from "../../middleware/authorization.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate-request.js";

import {
  assignSupportTicketController,
  createSupportTicketController,
  addSupportTicketMessageController,
  getSupportTicketController,
  listSupportTicketsController,
  updateSupportTicketPriorityController,
  updateSupportTicketStatusController,
} from "./support.controller.js";

import {
  assignSupportTicketSchema,
  createSupportTicketMessageSchema,
  createSupportTicketSchema,
  listSupportTicketsQuerySchema,
  supportTicketIdParamsSchema,
  updateSupportTicketPrioritySchema,
  updateSupportTicketStatusSchema,
} from "./support.schema.js";

const supportRouter: ExpressRouter = Router();

supportRouter.use(authorize("support:read"));

supportRouter.get(
  "/",
  validateQuery(listSupportTicketsQuerySchema),
  listSupportTicketsController,
);

supportRouter.post(
  "/",
  validateBody(createSupportTicketSchema),
  createSupportTicketController,
);

supportRouter.get(
  "/:ticketId",
  validateParams(supportTicketIdParamsSchema),
  getSupportTicketController,
);

supportRouter.post(
  "/:ticketId/messages",
  validateParams(supportTicketIdParamsSchema),
  validateBody(createSupportTicketMessageSchema),
  addSupportTicketMessageController,
);

supportRouter.patch(
  "/:ticketId/status",
  authorize("support:manage"),
  validateParams(supportTicketIdParamsSchema),
  validateBody(updateSupportTicketStatusSchema),
  updateSupportTicketStatusController,
);

supportRouter.patch(
  "/:ticketId/priority",
  authorize("support:manage"),
  validateParams(supportTicketIdParamsSchema),
  validateBody(updateSupportTicketPrioritySchema),
  updateSupportTicketPriorityController,
);

supportRouter.patch(
  "/:ticketId/assignee",
  authorize("support:manage"),
  validateParams(supportTicketIdParamsSchema),
  validateBody(assignSupportTicketSchema),
  assignSupportTicketController,
);

export { supportRouter };
