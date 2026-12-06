import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppSidebar } from "./app-sidebar";

const { mockUseAuth, mockUsePathname, mockReplace } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUsePathname: vi.fn(),
  mockReplace: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: mockUseAuth,
}));

vi.mock("next/navigation", () => ({
  usePathname: mockUsePathname,
  useRouter: () => ({
    replace: mockReplace,
    push: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-dialog-accessibility", () => ({
  useDialogAccessibility: () => ({ current: null }),
}));

const organization = {
  id: "org-123",
  name: "OpsPulse Demo",
  slug: "opspulse-demo",
  currencyCode: "INR",
  timezone: "Asia/Kolkata",
  role: "OWNER",
};

const user = {
  id: "user-123",
  name: "Test User",
  email: "test@example.com",
};

function setupSidebar(role: string, pathname = "/") {
  const selectOrganization = vi.fn();
  const logout = vi.fn().mockResolvedValue(undefined);

  mockUseAuth.mockReturnValue({
    user,
    organizations: [{ ...organization, role }],
    selectedOrganization: { ...organization, role },
    selectOrganization,
    logout,
  });

  mockUsePathname.mockReturnValue(pathname);

  return {
    selectOrganization,
    logout,
    ...render(<AppSidebar mobileOpen={false} onClose={vi.fn()} />),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("AppSidebar", () => {
  it("shows Reports for OWNER users", () => {
    setupSidebar("OWNER");

    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
  });

  it("shows Reports for ADMIN users", () => {
    setupSidebar("ADMIN");

    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
  });

  it("shows Reports for ANALYST users", () => {
    setupSidebar("ANALYST");

    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
  });

  it("hides Reports for MEMBER users", () => {
    setupSidebar("MEMBER");

    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
  });

  it("marks the current navigation link as active", () => {
    setupSidebar("OWNER", "/orders");

    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("does not mark unrelated navigation links as active", () => {
    setupSidebar("OWNER", "/orders");

    expect(screen.getByRole("link", { name: "Products" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("displays the selected organization and user details", () => {
    setupSidebar("OWNER");

    expect(screen.getByRole("combobox", { name: "Select organization" })).toHaveValue(
      "org-123",
    );
    expect(screen.getByText("OpsPulse Demo")).toBeInTheDocument();
    expect(screen.getByText("Test User")).toBeInTheDocument();
    expect(screen.getByText("test@example.com")).toBeInTheDocument();
  });

  it("allows organization selection when multiple organizations exist", () => {
    const secondOrganization = {
      ...organization,
      id: "org-456",
      name: "Second Organization",
      slug: "second-organization",
      role: "ANALYST",
    };

    const selectOrganization = vi.fn();

    mockUseAuth.mockReturnValue({
      user,
      organizations: [organization, secondOrganization],
      selectedOrganization: organization,
      selectOrganization,
      logout: vi.fn(),
    });

    mockUsePathname.mockReturnValue("/");

    render(<AppSidebar mobileOpen={false} onClose={vi.fn()} />);

    fireEvent.change(screen.getByRole("combobox", { name: "Select organization" }), {
      target: { value: "org-456" },
    });

    expect(selectOrganization).toHaveBeenCalledWith("org-456");
  });
});
