import { Router, type Router as ExpressRouter } from "express";

import { authenticateSession } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate-request.js";

import {
  loginController,
  logoutController,
  registerController,
  sessionController,
  updateProfileController,
} from "./auth.controller.js";
import {
  acceptOrganizationInvitationController,
  registerWithInvitationController,
} from "../organizations/invitations.auth.controller.js";
import {
  acceptInvitationSchema,
  registerInvitationSchema,
} from "../organizations/invitations.schema.js";
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "./auth.schema.js";

const authRouter: ExpressRouter = Router();

authRouter.post("/register", validateBody(registerSchema), registerController);

authRouter.post("/login", validateBody(loginSchema), loginController);

authRouter.post(
  "/invitations/accept",
  authenticateSession,
  validateBody(acceptInvitationSchema),
  acceptOrganizationInvitationController,
);

authRouter.post(
  "/invitations/register",
  validateBody(registerInvitationSchema),
  registerWithInvitationController,
);

authRouter.post("/logout", authenticateSession, logoutController);

authRouter.get("/session", authenticateSession, sessionController);

authRouter.patch(
  "/profile",
  authenticateSession,
  validateBody(updateProfileSchema),
  updateProfileController,
);

export { authRouter };
