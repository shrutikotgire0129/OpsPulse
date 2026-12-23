import { z } from "zod";

import { MEMBERSHIP_ROLES } from "../../middleware/authorization.js";

const invitationRoles = MEMBERSHIP_ROLES.filter(
  (role) => role !== "OWNER",
);

export const createInvitationSchema = z
  .object({
    email: z.string().trim().email().max(320).transform((value) =>
      value.toLowerCase(),
    ),
    role: z.enum(invitationRoles),
    expiresInDays: z.number().int().min(1).max(30).default(7),
  })
  .strict();

export const invitationParamsSchema = z
  .object({
    invitationId: z.string().trim().min(1).max(128),
  })
  .strict();

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(32).max(128),
  })
  .strict();

export const registerInvitationSchema = z
  .object({
    token: z.string().min(32).max(128),
    name: z.string().trim().min(2).max(100),
    password: z.string().min(12).max(128),
  })
  .strict();

export type CreateInvitationInput = z.infer<
  typeof createInvitationSchema
>;

export type AcceptInvitationInput = z.infer<
  typeof acceptInvitationSchema
>;

export type RegisterInvitationInput = z.infer<
  typeof registerInvitationSchema
>;

export type InvitationParams = z.infer<
  typeof invitationParamsSchema
>;
