import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";
import type { OrganizationRole } from "../../middleware/authorization.js";
import type { UpdateMemberRoleInput } from "./members.schema.js";

type MemberManagementContext = {
  organizationId: string;
  actorUserId: string;
  actorRole: OrganizationRole;
};

const memberSelect = {
  id: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
    },
  },
} as const;

function assertCanManageTarget(
  context: MemberManagementContext,
  targetRole: OrganizationRole,
): void {
  if (targetRole === "OWNER" && context.actorRole !== "OWNER") {
    throw new ApiError(
      403,
      "OWNER_MEMBERSHIP_PROTECTED",
      "Only an organization owner can manage an owner membership.",
    );
  }
}

async function assertAnotherOwnerExists(
  transaction: Prisma.TransactionClient,
  organizationId: string,
  targetMembershipId: string,
): Promise<void> {
  const otherOwnerCount = await transaction.membership.count({
    where: {
      organizationId,
      role: "OWNER",
      id: { not: targetMembershipId },
    },
  });

  if (otherOwnerCount === 0) {
    throw new ApiError(
      409,
      "LAST_OWNER_REQUIRED",
      "The organization must retain at least one owner.",
    );
  }
}

export async function listOrganizationMembers(
  organizationId: string,
) {
  return prisma.membership.findMany({
    where: { organizationId },
    select: memberSelect,
    orderBy: [
      { role: "asc" },
      { user: { name: "asc" } },
      { createdAt: "asc" },
    ],
  });
}

export async function updateOrganizationMemberRole(
  context: MemberManagementContext,
  membershipId: string,
  input: UpdateMemberRoleInput,
) {
  return prisma.$transaction(
    async (transaction) => {
      const target = await transaction.membership.findFirst({
        where: {
          id: membershipId,
          organizationId: context.organizationId,
        },
        select: {
          id: true,
          role: true,
        },
      });

      if (!target) {
        throw new ApiError(
          404,
          "MEMBERSHIP_NOT_FOUND",
          "The organization membership could not be found.",
        );
      }

      assertCanManageTarget(context, target.role);

      if (target.role === "OWNER") {
        await assertAnotherOwnerExists(
          transaction,
          context.organizationId,
          target.id,
        );
      }

      const updated = await transaction.membership.update({
        where: { id: target.id },
        data: { role: input.role },
        select: memberSelect,
      });

      return updated;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

export async function removeOrganizationMember(
  context: MemberManagementContext,
  membershipId: string,
) {
  return prisma.$transaction(
    async (transaction) => {
      const target = await transaction.membership.findFirst({
        where: {
          id: membershipId,
          organizationId: context.organizationId,
        },
        select: {
          id: true,
          role: true,
        },
      });

      if (!target) {
        throw new ApiError(
          404,
          "MEMBERSHIP_NOT_FOUND",
          "The organization membership could not be found.",
        );
      }

      assertCanManageTarget(context, target.role);

      if (target.role === "OWNER") {
        await assertAnotherOwnerExists(
          transaction,
          context.organizationId,
          target.id,
        );
      }

      await transaction.membership.delete({
        where: { id: target.id },
      });

      return { membershipId: target.id };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}
