import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MembersPage from "./page";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useOrganizationMembers: vi.fn(),
  useOrganizationInvitations: vi.fn(),
  useUpdateOrganizationMemberRole: vi.fn(),
  useRemoveOrganizationMember: vi.fn(),
  useCreateOrganizationInvitation: vi.fn(),
  useRevokeOrganizationInvitation: vi.fn(),
  useDialogAccessibility: vi.fn(),
  routerReplace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.routerReplace }),
}));

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/use-dialog-accessibility", () => ({
  useDialogAccessibility: mocks.useDialogAccessibility,
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/hooks/use-organization-management", () => ({
  useOrganizationMembers: mocks.useOrganizationMembers,
  useOrganizationInvitations: mocks.useOrganizationInvitations,
  useUpdateOrganizationMemberRole: mocks.useUpdateOrganizationMemberRole,
  useRemoveOrganizationMember: mocks.useRemoveOrganizationMember,
  useCreateOrganizationInvitation: mocks.useCreateOrganizationInvitation,
  useRevokeOrganizationInvitation: mocks.useRevokeOrganizationInvitation,
}));

const currentUser = {
  id: "user-owner",
  name: "Olivia Owner",
  email: "olivia@example.com",
};

const members = [
  {
    id: "membership-owner",
    role: "OWNER",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    user: {
      id: "user-owner",
      name: "Olivia Owner",
      email: "olivia@example.com",
      status: "ACTIVE",
    },
  },
  {
    id: "membership-admin",
    role: "ADMIN",
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    user: {
      id: "user-admin",
      name: "Alex Admin",
      email: "alex@example.com",
      status: "ACTIVE",
    },
  },
  {
    id: "membership-member",
    role: "MEMBER",
    createdAt: "2026-12-03T00:00:00.000Z",
    updatedAt: "2026-12-03T00:00:00.000Z",
    user: {
      id: "user-member",
      name: "Morgan Member",
      email: "morgan@example.com",
      status: "INACTIVE",
    },
  },
];

const invitations = [
  {
    id: "invitation-pending",
    email: "pending@example.com",
    role: "ANALYST",
    status: "PENDING",
    expiresAt: "2027-01-05T00:00:00.000Z",
    acceptedAt: null,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
  {
    id: "invitation-accepted",
    email: "accepted@example.com",
    role: "MEMBER",
    status: "ACCEPTED",
    expiresAt: "2027-01-02T00:00:00.000Z",
    acceptedAt: "2026-12-22T00:00:00.000Z",
    createdAt: "2026-12-15T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
  },
];

const membersQuery = {
  data: members,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

const invitationsQuery = {
  data: invitations,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

const updateRole = {
  mutateAsync: vi.fn(),
  isPending: false,
};

const removeMember = {
  mutateAsync: vi.fn(),
  isPending: false,
};

const createInvitation = {
  mutateAsync: vi.fn(),
  isPending: false,
};

const revokeInvitation = {
  mutateAsync: vi.fn(),
  isPending: false,
};

function configureAuth(role: "OWNER" | "ADMIN" | "MANAGER" | "ANALYST" | "MEMBER" = "OWNER") {
  mocks.useAuth.mockReturnValue({
    user: currentUser,
    selectedOrganization: {
      id: "org-123",
      name: "Example Organization",
      role,
    },
    refreshSession: vi.fn().mockResolvedValue(undefined),
  });
}

function renderPage() {
  return render(<MembersPage />);
}

beforeEach(() => {
  vi.clearAllMocks();

  configureAuth();

  membersQuery.data = members;
  membersQuery.isPending = false;
  membersQuery.isError = false;

  invitationsQuery.data = invitations;
  invitationsQuery.isPending = false;
  invitationsQuery.isError = false;

  updateRole.isPending = false;
  removeMember.isPending = false;
  createInvitation.isPending = false;
  revokeInvitation.isPending = false;

  membersQuery.refetch.mockResolvedValue({ data: members });
  invitationsQuery.refetch.mockResolvedValue({ data: invitations });

  updateRole.mutateAsync.mockResolvedValue({});
  removeMember.mutateAsync.mockResolvedValue({});
  createInvitation.mutateAsync.mockResolvedValue({
    invitation: invitations[0],
    token: "one-time-invitation-token",
  });
  revokeInvitation.mutateAsync.mockResolvedValue({});

  mocks.useOrganizationMembers.mockReturnValue(membersQuery);
  mocks.useOrganizationInvitations.mockReturnValue(invitationsQuery);
  mocks.useUpdateOrganizationMemberRole.mockReturnValue(updateRole);
  mocks.useRemoveOrganizationMember.mockReturnValue(removeMember);
  mocks.useCreateOrganizationInvitation.mockReturnValue(createInvitation);
  mocks.useRevokeOrganizationInvitation.mockReturnValue(revokeInvitation);
  mocks.useDialogAccessibility.mockReturnValue(null);
});

afterEach(() => {
  cleanup();
});

describe("MembersPage", () => {
  it("renders members, roles, invitations, and account statuses", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Members" })).toBeInTheDocument();
    expect(screen.getByText("3 members")).toBeInTheDocument();

    expect(screen.getByText("Olivia Owner")).toBeInTheDocument();
    expect(screen.getByText("Alex Admin")).toBeInTheDocument();
    expect(screen.getByText("Morgan Member")).toBeInTheDocument();

    expect(screen.getAllByText("Account: active")).toHaveLength(2);
    expect(screen.getByText("Account: inactive")).toBeInTheDocument();

    expect(screen.getByText("pending@example.com")).toBeInTheDocument();
    expect(screen.getByText("accepted@example.com")).toBeInTheDocument();
    expect(screen.getByText("PENDING")).toBeInTheDocument();
    expect(screen.getByText("ACCEPTED")).toBeInTheDocument();
  });

  it.each(["MANAGER", "ANALYST", "MEMBER"] as const)(
    "restricts member management for the %s role",
    (role) => {
      configureAuth(role);

      renderPage();

      expect(screen.getByRole("heading", { name: "Access restricted" })).toBeInTheDocument();
      expect(
        screen.getByText(
          "Only organization owners and administrators can manage members and invitations.",
        ),
      ).toBeInTheDocument();

      expect(screen.queryByRole("heading", { name: "Members" })).not.toBeInTheDocument();
      expect(mocks.useOrganizationMembers).toHaveBeenCalledWith("org-123");
    },
  );

  it("allows an administrator to manage non-owner roles but not the owner role", () => {
    configureAuth("ADMIN");

    renderPage();

    expect(screen.getByRole("combobox", { name: "Role for Olivia Owner" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Role for Alex Admin" })).toBeEnabled();
    expect(screen.getByRole("combobox", { name: "Role for Morgan Member" })).toBeEnabled();

    expect(
      within(screen.getByText("Olivia Owner").parentElement!).queryByText("You"),
    ).toBeInTheDocument();
  });

  it("updates a member role and displays success feedback", async () => {
    renderPage();

    fireEvent.change(screen.getByRole("combobox", { name: "Role for Morgan Member" }), {
      target: { value: "ANALYST" },
    });

    await waitFor(() => {
      expect(updateRole.mutateAsync).toHaveBeenCalledWith({
        membershipId: "membership-member",
        role: "ANALYST",
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent("Member role updated.");
  });

  it("displays an error and refreshes members when a role update fails", async () => {
    updateRole.mutateAsync.mockRejectedValueOnce(new Error("Role update failed"));

    renderPage();

    fireEvent.change(screen.getByRole("combobox", { name: "Role for Morgan Member" }), {
      target: { value: "ANALYST" },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Role update failed");
    expect(membersQuery.refetch).toHaveBeenCalled();
  });

  it("opens and cancels the member removal confirmation dialog", () => {
    renderPage();

    fireEvent.click(
      within(screen.getByText("Morgan Member").parentElement!.parentElement!.parentElement!)
        .getByRole("button", { name: "Remove" }),
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Remove organization member?" })).toBeInTheDocument();
    expect(
      screen.getByText(/This removes Morgan Member from this organization only/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(removeMember.mutateAsync).not.toHaveBeenCalled();
  });

  it("removes a member after confirmation and refreshes the session", async () => {
    renderPage();

    fireEvent.click(
      within(screen.getByText("Morgan Member").parentElement!.parentElement!.parentElement!)
        .getByRole("button", { name: "Remove" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    await waitFor(() => {
      expect(removeMember.mutateAsync).toHaveBeenCalledWith("membership-member");
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Organization membership removed.",
    );
    expect(mocks.useAuth.mock.results[0].value.refreshSession).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("redirects to the dashboard when the current user removes their own membership", async () => {
    mocks.useAuth.mockReturnValue({
      user: {
        id: "user-member",
        name: "Morgan Member",
        email: "morgan@example.com",
      },
      selectedOrganization: {
        id: "org-123",
        name: "Example Organization",
        role: "OWNER",
      },
      refreshSession: vi.fn().mockResolvedValue(undefined),
    });

    renderPage();

    fireEvent.click(
      within(screen.getByText("Morgan Member").parentElement!.parentElement!.parentElement!)
        .getByRole("button", { name: "Remove" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    await waitFor(() => {
      expect(removeMember.mutateAsync).toHaveBeenCalledWith("membership-member");
      expect(mocks.routerReplace).toHaveBeenCalledWith("/");
    });
  });

  it("displays an error when member removal fails", async () => {
    removeMember.mutateAsync.mockRejectedValueOnce(new Error("Removal failed"));

    renderPage();

    fireEvent.click(
      within(screen.getByText("Morgan Member").parentElement!.parentElement!.parentElement!)
        .getByRole("button", { name: "Remove" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Removal failed");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("creates an invitation with the selected role and expiry and displays its token", async () => {
    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
      target: { value: "new.member@example.com" },
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Role" }), {
      target: { value: "ANALYST" },
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Expires in" }), {
      target: { value: "14" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    await waitFor(() => {
      expect(createInvitation.mutateAsync).toHaveBeenCalledWith({
        email: "new.member@example.com",
        role: "ANALYST",
        expiresInDays: 14,
      });
    });

    expect(await screen.findByText("One-time invitation token")).toBeInTheDocument();
    expect(screen.getByText("one-time-invitation-token")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Invitation created. Copy its token now; it will not be shown again.",
    );
    expect(screen.getByRole("textbox", { name: "Email address" })).toHaveValue("");
  });

  it("does not allow submitting an invitation with a blank email", () => {
    renderPage();

    expect(screen.getByRole("button", { name: "Create invitation" })).toBeDisabled();
    expect(createInvitation.mutateAsync).not.toHaveBeenCalled();
  });

  it("displays an error when invitation creation fails", async () => {
    createInvitation.mutateAsync.mockRejectedValueOnce(new Error("Invitation failed"));

    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
      target: { value: "new.member@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invitation failed");
    expect(screen.queryByText("One-time invitation token")).not.toBeInTheDocument();
  });

  it("revokes a pending invitation and displays success feedback", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    await waitFor(() => {
      expect(revokeInvitation.mutateAsync).toHaveBeenCalledWith("invitation-pending");
    });

    expect(await screen.findByRole("status")).toHaveTextContent("Invitation revoked.");
  });

  it("does not offer revocation for accepted invitations", () => {
    renderPage();

    const acceptedRow = screen.getByText("accepted@example.com").parentElement!.parentElement!;

    expect(within(acceptedRow).queryByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
  });

  it("displays an error when invitation revocation fails", async () => {
    revokeInvitation.mutateAsync.mockRejectedValueOnce(new Error("Revocation failed"));

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Revocation failed");
  });

  it("copies the one-time invitation token", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
      target: { value: "new.member@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    expect(await screen.findByText("one-time-invitation-token")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy token" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("one-time-invitation-token");
    });

    expect(await screen.findByRole("status")).toHaveTextContent("Invitation token copied.");
  });

  it("shows a manual-copy message when clipboard access fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard unavailable"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
      target: { value: "new.member@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    expect(await screen.findByText("one-time-invitation-token")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy token" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Clipboard access failed. Select and copy the token manually.",
    );
  });

  it("shows the member loading state", () => {
    membersQuery.isPending = true;

    renderPage();

    expect(screen.getByText("Loading organization members...")).toBeInTheDocument();
  });

  it("allows retrying after the member query fails", () => {
    membersQuery.isError = true;

    renderPage();

    expect(screen.getByText("Unable to load members")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(membersQuery.refetch).toHaveBeenCalled();
  });

  it("shows an empty state when there are no members or invitations", () => {
    membersQuery.data = [];
    invitationsQuery.data = [];

    renderPage();

    expect(screen.getByText("0 members")).toBeInTheDocument();
    expect(screen.getByText("No organization members found.")).toBeInTheDocument();
    expect(screen.getByText("No invitations yet.")).toBeInTheDocument();
  });

  it("allows refreshing the member list", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Refresh members" }));

    expect(membersQuery.refetch).toHaveBeenCalled();
  });
});
