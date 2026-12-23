"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, apiRequest } from "@/lib/api";

export type OrganizationStatus = "ACTIVE" | "SUSPENDED" | "ARCHIVED";
export type OrganizationRole = "OWNER" | "ADMIN" | "MANAGER" | "ANALYST" | "MEMBER";
export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export interface ManagedOrganization {
  id: string;
  name: string;
  slug: string;
  currencyCode: string;
  timezone: string;
  status: OrganizationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  id: string;
  role: OrganizationRole;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  };
}

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: Exclude<OrganizationRole, "OWNER">;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInvitationInput {
  email: string;
  role: Exclude<OrganizationRole, "OWNER">;
  expiresInDays: number;
}

const organizationKeys = {
  current: (id: string | null) => ["organization", id, "current"] as const,
  members: (id: string | null) => ["organization", id, "members"] as const,
  invitations: (id: string | null) => ["organization", id, "invitations"] as const,
};

function shouldRetry(failureCount: number, error: unknown) {
  if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
    return false;
  }
  return failureCount < 2;
}

function requireOrganizationId(organizationId: string | null): string {
  if (!organizationId) {
    throw new Error("Select an organization before continuing.");
  }
  return organizationId;
}

export function useCurrentOrganization(organizationId: string | null) {
  return useQuery({
    queryKey: organizationKeys.current(organizationId),
    queryFn: () =>
      apiRequest<ManagedOrganization>("/api/v1/organizations/current", {
        organizationId: requireOrganizationId(organizationId),
      }),
    enabled: Boolean(organizationId),
    retry: shouldRetry,
  });
}

export function useUpdateCurrentOrganization(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: Partial<Pick<ManagedOrganization, "name" | "currencyCode" | "timezone">>) =>
      apiRequest<ManagedOrganization>("/api/v1/organizations/current", {
        method: "PATCH",
        organizationId: requireOrganizationId(organizationId),
        body: input,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationKeys.current(organizationId),
      });
    },
  });
}

export function useOrganizationMembers(organizationId: string | null) {
  return useQuery({
    queryKey: organizationKeys.members(organizationId),
    queryFn: () =>
      apiRequest<OrganizationMember[]>("/api/v1/organizations/members", {
        organizationId: requireOrganizationId(organizationId),
      }),
    enabled: Boolean(organizationId),
    retry: shouldRetry,
  });
}

export function useUpdateOrganizationMemberRole(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ membershipId, role }: { membershipId: string; role: Exclude<OrganizationRole, "OWNER"> }) =>
      apiRequest<OrganizationMember>(
        `/api/v1/organizations/members/${encodeURIComponent(membershipId)}`,
        {
          method: "PATCH",
          organizationId: requireOrganizationId(organizationId),
          body: { role },
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationKeys.members(organizationId),
      });
    },
  });
}

export function useRemoveOrganizationMember(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (membershipId: string) =>
      apiRequest<{ membershipId: string }>(
        `/api/v1/organizations/members/${encodeURIComponent(membershipId)}`,
        {
          method: "DELETE",
          organizationId: requireOrganizationId(organizationId),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationKeys.members(organizationId),
      });
    },
  });
}

export function useOrganizationInvitations(organizationId: string | null) {
  return useQuery({
    queryKey: organizationKeys.invitations(organizationId),
    queryFn: () =>
      apiRequest<OrganizationInvitation[]>("/api/v1/organizations/invitations", {
        organizationId: requireOrganizationId(organizationId),
      }),
    enabled: Boolean(organizationId),
    retry: shouldRetry,
  });
}

export function useCreateOrganizationInvitation(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateInvitationInput) =>
      apiRequest<{ invitation: OrganizationInvitation; token: string }>(
        "/api/v1/organizations/invitations",
        {
          method: "POST",
          organizationId: requireOrganizationId(organizationId),
          body: input,
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationKeys.invitations(organizationId),
      });
    },
  });
}

export function useRevokeOrganizationInvitation(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest<OrganizationInvitation>(
        `/api/v1/organizations/invitations/${encodeURIComponent(invitationId)}`,
        {
          method: "DELETE",
          organizationId: requireOrganizationId(organizationId),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationKeys.invitations(organizationId),
      });
    },
  });
}
