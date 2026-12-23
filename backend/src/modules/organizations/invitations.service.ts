import { createHash, randomBytes } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";
import { hashPassword } from "../auth/password.js";
import {
  generateSessionToken,
  getSessionExpiry,
  hashSessionToken,
} from "../auth/session.js";
import type {
  AcceptInvitationInput,
  CreateInvitationInput,
  RegisterInvitationInput,
} from "./invitations.schema.js";

type InvitationManagementContext = {
  organizationId: string;
  actorUserId: string;
};

function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const invitationSelect = {
  id: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function createOrganizationInvitation(
  context: InvitationManagementContext,
  input: CreateInvitationInput,
) {
  const token = generateInvitationToken();
  const tokenHash = hashInvitationToken(token);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
  );

  const invitation = await prisma.$transaction(async (transaction) => {
    const existingUser = await transaction.user.findUnique({
      where: { email: input.email },
      select: {
        memberships: {
          where: { organizationId: context.organizationId },
          select: { id: true },
        },
      },
    });

    if (existingUser?.memberships.length) {
      throw new ApiError(
        409,
        "USER_ALREADY_MEMBER",
        "This user is already a member of the organization.",
      );
    }

    const existing = await transaction.invitation.findUnique({
      where: {
        organizationId_email: {
          organizationId: context.organizationId,
          email: input.email,
        },
      },
      select: {
        id: true,
        status: true,
        expiresAt: true,
      },
    });

    if (
      existing?.status === "PENDING" &&
      existing.expiresAt > now
    ) {
      throw new ApiError(
        409,
        "INVITATION_ALREADY_PENDING",
        "An active invitation already exists for this email address.",
      );
    }

    const data = {
      role: input.role,
      status: "PENDING" as const,
      tokenHash,
      expiresAt,
      acceptedAt: null,
      invitedById: context.actorUserId,
    };

    if (existing) {
      return transaction.invitation.update({
        where: { id: existing.id },
        data,
        select: invitationSelect,
      });
    }

    return transaction.invitation.create({
      data: {
        organizationId: context.organizationId,
        email: input.email,
        ...data,
      },
      select: invitationSelect,
    });
  });

  return { invitation, token };
}

export async function listOrganizationInvitations(
  organizationId: string,
) {
  const invitations = await prisma.invitation.findMany({
    where: { organizationId },
    select: invitationSelect,
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();

  return invitations.map((invitation) => ({
    ...invitation,
    status:
      invitation.status === "PENDING" && invitation.expiresAt <= now
        ? "EXPIRED"
        : invitation.status,
  }));
}

export async function revokeOrganizationInvitation(
  organizationId: string,
  invitationId: string,
) {
  const result = await prisma.invitation.updateMany({
    where: {
      id: invitationId,
      organizationId,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
    data: { status: "REVOKED" },
  });

  if (result.count !== 1) {
    const existing = await prisma.invitation.findFirst({
      where: { id: invitationId, organizationId },
      select: { id: true },
    });

    if (!existing) {
      throw new ApiError(
        404,
        "INVITATION_NOT_FOUND",
        "The organization invitation could not be found.",
      );
    }

    throw new ApiError(
      409,
      "INVITATION_NOT_REVOCABLE",
      "This invitation is no longer pending or has expired.",
    );
  }

  return prisma.invitation.findFirstOrThrow({
    where: { id: invitationId, organizationId },
    select: invitationSelect,
  });
}

async function getValidInvitation(
  transaction: Prisma.TransactionClient,
  token: string,
) {
  const invitation = await transaction.invitation.findUnique({
    where: { tokenHash: hashInvitationToken(token) },
    select: {
      id: true,
      organizationId: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          currencyCode: true,
          timezone: true,
        },
      },
    },
  });

  if (!invitation || invitation.status !== "PENDING") {
    throw new ApiError(
      404,
      "INVITATION_INVALID",
      "This invitation is invalid or has already been used.",
    );
  }

  if (invitation.expiresAt <= new Date()) {
    throw new ApiError(
      410,
      "INVITATION_EXPIRED",
      "This invitation has expired.",
    );
  }

  if (invitation.organization.status !== "ACTIVE") {
    throw new ApiError(
      410,
      "ORGANIZATION_UNAVAILABLE",
      "The invited organization is not available.",
    );
  }

  return invitation;
}

async function markInvitationExpired(token: string): Promise<void> {
  await prisma.invitation.updateMany({
    where: {
      tokenHash: hashInvitationToken(token),
      status: "PENDING",
      expiresAt: { lte: new Date() },
    },
    data: { status: "EXPIRED" },
  });
}

export async function acceptOrganizationInvitation(
  userId: string,
  input: AcceptInvitationInput,
) {
  try {
    return await prisma.$transaction(
      async (transaction) => {
        const invitation = await getValidInvitation(
          transaction,
          input.token,
        );

        const user = await transaction.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            status: true,
          },
        });

        if (!user || user.status !== "ACTIVE") {
          throw new ApiError(
            401,
            "UNAUTHENTICATED",
            "An active authenticated account is required.",
          );
        }

        if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
          throw new ApiError(
            403,
            "INVITATION_EMAIL_MISMATCH",
            "This invitation belongs to a different email address.",
          );
        }

        const existingMembership = await transaction.membership.findUnique({
          where: {
            userId_organizationId: {
              userId,
              organizationId: invitation.organizationId,
            },
          },
          select: { id: true },
        });

        if (existingMembership) {
          throw new ApiError(
            409,
            "USER_ALREADY_MEMBER",
            "This account is already a member of the organization.",
          );
        }

        const claimed = await transaction.invitation.updateMany({
          where: {
            id: invitation.id,
            status: "PENDING",
            expiresAt: { gt: new Date() },
          },
          data: {
            status: "ACCEPTED",
            acceptedAt: new Date(),
          },
        });

        if (claimed.count !== 1) {
          throw new ApiError(
            409,
            "INVITATION_ALREADY_USED",
            "This invitation has already been used or is no longer valid.",
          );
        }

        return transaction.membership.create({
          data: {
            userId,
            organizationId: invitation.organizationId,
            role: invitation.role,
          },
          select: {
            id: true,
            role: true,
            organizationId: true,
            createdAt: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  } catch (error) {
    await markInvitationExpired(input.token).catch(() => undefined);
    throw error;
  }
}

export async function registerWithOrganizationInvitation(
  input: RegisterInvitationInput,
) {
  const passwordHash = await hashPassword(input.password);
  const sessionToken = generateSessionToken();
  const expiresAt = getSessionExpiry();

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const invitation = await getValidInvitation(
          transaction,
          input.token,
        );

        const existingUser = await transaction.user.findUnique({
          where: { email: invitation.email },
          select: { id: true },
        });

        if (existingUser) {
          throw new ApiError(
            409,
            "ACCOUNT_ALREADY_EXISTS",
            "An account with this email already exists. Sign in to accept the invitation.",
          );
        }

        const user = await transaction.user.create({
          data: {
            name: input.name,
            email: invitation.email,
            passwordHash,
          },
          select: {
            id: true,
            name: true,
            email: true,
          },
        });

        const claimed = await transaction.invitation.updateMany({
          where: {
            id: invitation.id,
            status: "PENDING",
            expiresAt: { gt: new Date() },
          },
          data: {
            status: "ACCEPTED",
            acceptedAt: new Date(),
          },
        });

        if (claimed.count !== 1) {
          throw new ApiError(
            409,
            "INVITATION_ALREADY_USED",
            "This invitation has already been used or is no longer valid.",
          );
        }

        const membership = await transaction.membership.create({
          data: {
            userId: user.id,
            organizationId: invitation.organizationId,
            role: invitation.role,
          },
          select: {
            id: true,
            role: true,
            createdAt: true,
          },
        });

        await transaction.session.create({
          data: {
            userId: user.id,
            tokenHash: hashSessionToken(sessionToken),
            expiresAt,
          },
        });

        return {
          user,
          organization: invitation.organization,
          membership,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return {
      ...result,
      sessionToken,
      expiresAt,
      organizations: [
        {
          id: result.organization.id,
          name: result.organization.name,
          slug: result.organization.slug,
          currencyCode: result.organization.currencyCode,
          timezone: result.organization.timezone,
          role: result.membership.role,
        },
      ],
    };
  } catch (error) {
    await markInvitationExpired(input.token).catch(() => undefined);
    throw error;
  }
}
