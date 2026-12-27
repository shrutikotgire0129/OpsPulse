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
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue({
    0: {} as DOMRect,
    length: 1,
    item: (index: number) => (index === 0 ? ({} as DOMRect) : null),
    [Symbol.iterator]: function* () {
      yield {} as DOMRect;
    },
  } as DOMRectList);
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

  it("restores desktop navigation scroll position after remounting", () => {
    const firstRender = setupSidebar("OWNER");
    const firstNav = screen.getByRole("navigation");

    firstNav.scrollTop = 120;
    fireEvent.scroll(firstNav);
    firstRender.unmount();

    setupSidebar("OWNER", "/settings");

    expect(screen.getByRole("navigation")).toHaveProperty("scrollTop", 120);
  });

  it("opens an accessible mobile navigation dialog and closes it with Escape", () => {
    const onClose = vi.fn();

    mockUseAuth.mockReturnValue({
      user,
      organizations: [organization],
      selectedOrganization: organization,
      selectOrganization: vi.fn(),
      logout: vi.fn(),
    });
    mockUsePathname.mockReturnValue("/");

    render(<AppSidebar mobileOpen onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { name: "Mobile navigation" });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.activeElement).toBeInstanceOf(HTMLElement);
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
