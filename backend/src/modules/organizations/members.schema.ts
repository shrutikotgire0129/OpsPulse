import { z } from "zod";

import { MEMBERSHIP_ROLES } from "../../middleware/authorization.js";

const assignableRoles = MEMBERSHIP_ROLES.filter(
  (role) => role !== "OWNER",
);

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(assignableRoles),
  })
  .strict();

export const memberParamsSchema = z
  .object({
    membershipId: z.string().trim().min(1).max(128),
  })
  .strict();

export type UpdateMemberRoleInput = z.infer<
  typeof updateMemberRoleSchema
>;

export type MemberParams = z.infer<typeof memberParamsSchema>;
