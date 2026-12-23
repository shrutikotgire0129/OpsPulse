import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";
import type { UpdateOrganizationInput } from "./organizations.schema.js";

const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  currencyCode: true,
  timezone: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function getCurrentOrganization(organizationId: string) {
  const organization = await prisma.organization.findFirst({
    where: {
      id: organizationId,
      status: "ACTIVE",
    },
    select: organizationSelect,
  });

  if (!organization) {
    throw new ApiError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The current organization could not be found.",
    );
  }

  return organization;
}

export async function updateCurrentOrganization(
  organizationId: string,
  input: UpdateOrganizationInput,
) {
  const result = await prisma.organization.updateMany({
    where: {
      id: organizationId,
      status: "ACTIVE",
    },
    data: input,
  });

  if (result.count !== 1) {
    throw new ApiError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "The current organization could not be found.",
    );
  }

  return getCurrentOrganization(organizationId);
}
