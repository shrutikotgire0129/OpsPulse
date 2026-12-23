import { Router, type Router as ExpressRouter } from "express";

import { authorize } from "../../middleware/authorization.js";
import {
  validateBody,
  validateParams,
} from "../../middleware/validate-request.js";

import {
  listOrganizationMembersController,
  removeOrganizationMemberController,
  updateOrganizationMemberRoleController,
} from "./members.controller.js";
import {
  memberParamsSchema,
  updateMemberRoleSchema,
} from "./members.schema.js";

const membersRouter: ExpressRouter = Router();

membersRouter.get(
  "/",
  authorize("members:manage"),
  listOrganizationMembersController,
);

membersRouter.patch(
  "/:membershipId",
  authorize("members:manage"),
  validateParams(memberParamsSchema),
  validateBody(updateMemberRoleSchema),
  updateOrganizationMemberRoleController,
);

membersRouter.delete(
  "/:membershipId",
  authorize("members:manage"),
  validateParams(memberParamsSchema),
  removeOrganizationMemberController,
);

export { membersRouter };
