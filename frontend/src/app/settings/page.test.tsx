import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SettingsPage from "./page";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useCurrentOrganization: vi.fn(),
  useUpdateCurrentOrganization: vi.fn(),
  useUpdateProfile: vi.fn(),
}));

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/hooks/use-organization-management", () => ({
  useCurrentOrganization: mocks.useCurrentOrganization,
  useUpdateCurrentOrganization: mocks.useUpdateCurrentOrganization,
}));

vi.mock("@/hooks/use-profile", () => ({
  useUpdateProfile: mocks.useUpdateProfile,
}));

const user = {
  id: "user-123",
  name: "Olivia Owner",
  email: "olivia@example.com",
};

const organization = {
  id: "org-123",
  name: "Example Organization",
  slug: "example-organization",
  currencyCode: "USD",
  timezone: "UTC",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const organizationQuery: {
  data: typeof organization | undefined;
  isPending: boolean;
  isError: boolean;
  refetch: ReturnType<typeof vi.fn>;
} = {
  data: organization,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

const organizationUpdate = {
  mutateAsync: vi.fn(),
  isPending: false,
};

const profileUpdate = {
  mutateAsync: vi.fn(),
  isPending: false,
};

const refreshSession = vi.fn();

function configureAuth(
  role: "OWNER" | "ADMIN" | "MANAGER" | "ANALYST" | "MEMBER" = "OWNER",
) {
  mocks.useAuth.mockReturnValue({
    user,
    selectedOrganization: {
      id: "org-123",
      name: "Example Organization",
      role,
    },
    refreshSession,
  });
}

function renderPage() {
  return render(<SettingsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();

  configureAuth();

  organizationQuery.data = organization;
  organizationQuery.isPending = false;
  organizationQuery.isError = false;

  organizationUpdate.isPending = false;
  profileUpdate.isPending = false;

  organizationQuery.refetch.mockResolvedValue({ data: organization });
  organizationUpdate.mutateAsync.mockResolvedValue(organization);
  profileUpdate.mutateAsync.mockResolvedValue({
    ...user,
    name: "Updated Name",
  });
  refreshSession.mockResolvedValue(undefined);

  mocks.useCurrentOrganization.mockReturnValue(organizationQuery);
  mocks.useUpdateCurrentOrganization.mockReturnValue(organizationUpdate);
  mocks.useUpdateProfile.mockReturnValue(profileUpdate);
});

afterEach(() => {
  cleanup();
});

describe("SettingsPage", () => {
  it("renders personal and organization settings", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Personal account" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Organization profile" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Full name")).toHaveValue("Olivia Owner");
    expect(screen.getByRole("textbox", { name: /Email address/ })).toHaveValue(
      "olivia@example.com",
    );
    expect(screen.getByRole("textbox", { name: /Email address/ })).toHaveAttribute("readonly");

    expect(screen.getByLabelText("Organization name")).toHaveValue(
      "Example Organization",
    );
    expect(screen.getByRole("textbox", { name: /currency code/i })).toHaveValue("USD");
    expect(screen.getByRole("textbox", { name: /timezone/i })).toHaveValue("UTC");

    expect(screen.getByText("example-organization")).toBeInTheDocument();
    expect(screen.getByText("ACTIVE")).toBeInTheDocument();
  });

  it("updates the personal account name and refreshes the session", async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "  Updated Name  " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save personal details" }),
    );

    await waitFor(() => {
      expect(profileUpdate.mutateAsync).toHaveBeenCalledWith({
        name: "Updated Name",
      });
      expect(refreshSession).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("status"),
      ).toHaveTextContent("Personal account name updated successfully.");
    });
  });

  it("displays an error when the personal account update fails", async () => {
    profileUpdate.mutateAsync.mockRejectedValueOnce(
      new Error("Profile update failed."),
    );

    renderPage();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Updated Name" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save personal details" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Profile update failed.",
    );
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it("updates organization name, currency, and timezone", async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "  New Workspace  " },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /currency code/i }), {
      target: { value: "inr" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /timezone/i }), {
      target: { value: "Asia/Kolkata" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save organization settings" }),
    );

    await waitFor(() => {
      expect(organizationUpdate.mutateAsync).toHaveBeenCalledWith({
        name: "New Workspace",
        currencyCode: "INR",
        timezone: "Asia/Kolkata",
      });
      expect(refreshSession).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("status")).toHaveTextContent(
        "Organization settings updated successfully.",
      );
    });
  });

  it("displays an error when organization settings update fails", async () => {
    organizationUpdate.mutateAsync.mockRejectedValueOnce(
      new Error("Organization update failed."),
    );

    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "New Workspace" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save organization settings" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Organization update failed.",
    );
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it("allows ADMIN users to manage organization settings", () => {
    configureAuth("ADMIN");

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Organization profile" }),
    ).toBeInTheDocument();
    expect(mocks.useCurrentOrganization).toHaveBeenCalledWith("org-123");
    expect(mocks.useUpdateCurrentOrganization).toHaveBeenCalledWith("org-123");
  });

  it.each(["MANAGER", "ANALYST", "MEMBER"] as const)(
    "restricts organization settings for the %s role",
    (role) => {
      configureAuth(role);

      renderPage();

      expect(
        screen.queryByRole("heading", { name: "Organization profile" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(
          /Only organization owners and administrators can manage organization profile and regional preferences/,
        ),
      ).toBeInTheDocument();

      expect(mocks.useCurrentOrganization).toHaveBeenCalledWith(null);
      expect(mocks.useUpdateCurrentOrganization).toHaveBeenCalledWith(null);

      expect(
        screen.getByLabelText("Full name"),
      ).toBeInTheDocument();
    },
  );

  it("allows non-admin users to update their personal account", async () => {
    configureAuth("MEMBER");

    renderPage();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Member Updated" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save personal details" }),
    );

    await waitFor(() => {
      expect(profileUpdate.mutateAsync).toHaveBeenCalledWith({
        name: "Member Updated",
      });
      expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    expect(organizationUpdate.mutateAsync).not.toHaveBeenCalled();
  });

  it("shows the organization loading state", () => {
    organizationQuery.isPending = true;
    organizationQuery.data = undefined;

    renderPage();

    expect(
      screen.getByText("Loading organization settings..."),
    ).toBeInTheDocument();
  });

  it("allows retrying when organization settings fail to load", () => {
    organizationQuery.isError = true;
    organizationQuery.data = undefined;

    renderPage();

    expect(
      screen.getByText("Unable to load settings"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(organizationQuery.refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the personal save button disabled when the name is unchanged", () => {
    renderPage();

    expect(
      screen.getByRole("button", { name: "Save personal details" }),
    ).toBeDisabled();
  });

  it("keeps organization settings disabled when required values are invalid", () => {
    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: /currency code/i }), {
      target: { value: "US" },
    });

    expect(
      screen.getByRole("button", { name: "Save organization settings" }),
    ).toBeDisabled();
  });
});
