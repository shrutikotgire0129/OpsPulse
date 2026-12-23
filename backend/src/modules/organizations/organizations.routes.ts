import { Router, type Router as ExpressRouter } from "express";

import { authorize } from "../../middleware/authorization.js";
import {
  validateBody,
  validateParams,
} from "../../middleware/validate-request.js";

import { membersRouter } from "./members.routes.js";
import {
  getCurrentOrganizationController,
  updateCurrentOrganizationController,
} from "./organizations.controller.js";
import { updateOrganizationSchema } from "./organizations.schema.js";
import {
  createOrganizationInvitationController,
  listOrganizationInvitationsController,
  revokeOrganizationInvitationController,
} from "./invitations.controller.js";
import {
  createInvitationSchema,
  invitationParamsSchema,
} from "./invitations.schema.js";

const invitationsRouter: ExpressRouter = Router();

invitationsRouter.post(
  "/",
  validateBody(createInvitationSchema),
  createOrganizationInvitationController,
);

invitationsRouter.get(
  "/",
  listOrganizationInvitationsController,
);

invitationsRouter.delete(
  "/:invitationId",
  validateParams(invitationParamsSchema),
  revokeOrganizationInvitationController,
);

const organizationsRouter: ExpressRouter = Router();

organizationsRouter.get(
  "/current",
  authorize("organization:manage"),
  getCurrentOrganizationController,
);

organizationsRouter.patch(
  "/current",
  authorize("organization:manage"),
  validateBody(updateOrganizationSchema),
  updateCurrentOrganizationController,
);

organizationsRouter.use(
  "/members",
  authorize("members:manage"),
  membersRouter,
);

organizationsRouter.use(
  "/invitations",
  authorize("members:manage"),
  invitationsRouter,
);

export { organizationsRouter };
