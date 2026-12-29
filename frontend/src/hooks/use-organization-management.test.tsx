import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api";
import {
  useCurrentOrganization,
  useUpdateCurrentOrganization,
  useOrganizationMembers,
  useUpdateOrganizationMemberRole,
  useRemoveOrganizationMember,
  useOrganizationInvitations,
  useCreateOrganizationInvitation,
  useRevokeOrganizationInvitation,
} from "./use-organization-management";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

function createWrapper(queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, retryDelay: 0, gcTime: 0 },
    mutations: { retry: false },
  },
})) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mockedApiRequest.mockReset();
});

describe("organization management hooks", () => {
  const organizationId = "org_123";

  it("fetches the current organization with organization scope", async () => {
    const organization = {
      id: organizationId,
      name: "Acme",
      slug: "acme",
      currencyCode: "USD",
      timezone: "UTC",
      status: "ACTIVE",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    mockedApiRequest.mockResolvedValueOnce(organization);

    const { result } = renderHook(
      () => useCurrentOrganization(organizationId),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(organization);
    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/current",
      { organizationId },
    );
  });

  it("does not fetch organization data without an organization", () => {
    const { result } = renderHook(
      () => useCurrentOrganization(null),
      { wrapper: createWrapper() },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("updates organization settings and invalidates its current query", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const updated = { id: organizationId, name: "Updated Acme" };

    mockedApiRequest.mockResolvedValueOnce(updated);

    const { result } = renderHook(
      () => useUpdateCurrentOrganization(organizationId),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({ name: "Updated Acme" });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/current",
      {
        method: "PATCH",
        organizationId,
        body: { name: "Updated Acme" },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", organizationId, "current"],
    });
  });

  it("fetches organization members", async () => {
    const members = [
      {
        id: "membership_1",
        role: "ADMIN",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        user: {
          id: "user_1",
          name: "Member One",
          email: "member@example.com",
          status: "ACTIVE",
        },
      },
    ];

    mockedApiRequest.mockResolvedValueOnce(members);

    const { result } = renderHook(
      () => useOrganizationMembers(organizationId),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(members);
    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/members",
      { organizationId },
    );
  });

  it("updates a member role using an encoded membership ID and invalidates members", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    mockedApiRequest.mockResolvedValueOnce({ id: "member" });

    const { result } = renderHook(
      () => useUpdateOrganizationMemberRole(organizationId),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        membershipId: "membership/123",
        role: "MANAGER",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/members/membership%2F123",
      {
        method: "PATCH",
        organizationId,
        body: { role: "MANAGER" },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", organizationId, "members"],
    });
  });

  it("removes a member and invalidates members", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    mockedApiRequest.mockResolvedValueOnce({
      membershipId: "membership_123",
    });

    const { result } = renderHook(
      () => useRemoveOrganizationMember(organizationId),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync("membership_123");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/members/membership_123",
      {
        method: "DELETE",
        organizationId,
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", organizationId, "members"],
    });
  });

  it("fetches organization invitations", async () => {
    const invitations = [
      {
        id: "invitation_1",
        email: "new@example.com",
        role: "MEMBER",
        status: "PENDING",
        expiresAt: "2027-01-01T00:00:00.000Z",
        acceptedAt: null,
        createdAt: "2026-12-28T00:00:00.000Z",
        updatedAt: "2026-12-28T00:00:00.000Z",
      },
    ];

    mockedApiRequest.mockResolvedValueOnce(invitations);

    const { result } = renderHook(
      () => useOrganizationInvitations(organizationId),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(invitations);
    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/invitations",
      { organizationId },
    );
  });

  it("creates an invitation and invalidates invitations", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const input = {
      email: "new@example.com",
      role: "ANALYST" as const,
      expiresInDays: 7,
    };
    const response = {
      invitation: { id: "invitation_1", ...input, status: "PENDING" },
      token: "invitation-token",
    };

    mockedApiRequest.mockResolvedValueOnce(response);

    const { result } = renderHook(
      () => useCreateOrganizationInvitation(organizationId),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync(input);
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/invitations",
      {
        method: "POST",
        organizationId,
        body: input,
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", organizationId, "invitations"],
    });
  });

  it("revokes an invitation and invalidates invitations", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    mockedApiRequest.mockResolvedValueOnce({ id: "invitation_123" });

    const { result } = renderHook(
      () => useRevokeOrganizationInvitation(organizationId),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync("invitation/123");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/organizations/invitations/invitation%2F123",
      {
        method: "DELETE",
        organizationId,
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["organization", organizationId, "invitations"],
    });
  });

  it("rejects mutations when no organization is selected", async () => {
    const { result } = renderHook(
      () => useUpdateCurrentOrganization(null),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await expect(
        result.current.mutateAsync({ name: "Updated" }),
      ).rejects.toThrow("Select an organization before continuing.");
    });

    expect(mockedApiRequest).not.toHaveBeenCalled();
  });
});
