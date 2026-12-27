import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  usePathnameMock,
  useAuthMock,
  useNotificationsMock,
  useMarkNotificationReadMock,
  useMarkAllNotificationsReadMock,
  markReadMutateMock,
  markAllMutateMock,
  refetchMock,
} = vi.hoisted(() => ({
  usePathnameMock: vi.fn(),
  useAuthMock: vi.fn(),
  useNotificationsMock: vi.fn(),
  useMarkNotificationReadMock: vi.fn(),
  useMarkAllNotificationsReadMock: vi.fn(),
  markReadMutateMock: vi.fn(),
  markAllMutateMock: vi.fn(),
  refetchMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: usePathnameMock,
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: useAuthMock,
}));

vi.mock("@/hooks/use-notifications", () => ({
  useNotifications: useNotificationsMock,
  useMarkNotificationRead: useMarkNotificationReadMock,
  useMarkAllNotificationsRead: useMarkAllNotificationsReadMock,
}));

import { AppHeader } from "./app-header";

const notifications = [
  {
    id: "notification-1",
    type: "ORDER_CREATED",
    title: "New order created",
    message: "Order ORD-1001 has been created.",
    data: { orderId: "order-1" },
    readAt: null,
    createdAt: "2026-12-23T10:00:00.000Z",
  },
  {
    id: "notification-2",
    type: "INVENTORY_ADJUSTED",
    title: "Inventory adjusted",
    message: "Stock for Product A was updated.",
    data: { productId: "product-1" },
    readAt: "2026-12-23T11:00:00.000Z",
    createdAt: "2026-12-23T09:00:00.000Z",
  },
];

function notificationResponse(items = notifications, unreadCount = 1) {
  return {
    items,
    unreadCount,
    pagination: {
      page: 1,
      limit: 20,
      total: items.length,
      totalPages: 1,
    },
  };
}

function renderHeader() {
  return render(<AppHeader onMenuClick={vi.fn()} onSearchClick={vi.fn()} />);
}

function openNotifications() {
  fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
}

beforeEach(() => {
  usePathnameMock.mockReturnValue("/");

  useAuthMock.mockReturnValue({
    user: {
      id: "user-1",
      name: "Test User",
      email: "test@example.com",
    },
    selectedOrganization: {
      id: "org-1",
      name: "Test Organization",
    },
  });

  useNotificationsMock.mockReturnValue({
    data: notificationResponse(),
    isPending: false,
    isError: false,
    refetch: refetchMock,
  });

  useMarkNotificationReadMock.mockReturnValue({
    mutate: markReadMutateMock,
    isPending: false,
    variables: undefined,
  });

  useMarkAllNotificationsReadMock.mockReturnValue({
    mutate: markAllMutateMock,
    isPending: false,
  });

  markReadMutateMock.mockReset();
  markAllMutateMock.mockReset();
  refetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppHeader notifications", () => {
  it("renders the current page title and organization name", () => {
    usePathnameMock.mockReturnValue("/orders");

    renderHeader();

    expect(screen.getByText("Orders")).toBeTruthy();
    expect(screen.getByText("Test Organization")).toBeTruthy();
  });

  it("shows Analytics for the dashboard analytics hash and Dashboard after it is cleared", () => {
    window.history.replaceState(null, "", "/#analytics");

    renderHeader();

    expect(screen.getByText("Analytics")).toBeTruthy();

    window.history.replaceState(null, "", "/");
    fireEvent(window, new HashChangeEvent("hashchange"));

    expect(screen.getByText("Dashboard")).toBeTruthy();
  });

  it("renders the unread count and accessible notification button label", () => {
    renderHeader();

    expect(
      screen.getByRole("button", {
        name: "Notifications, 1 unread",
      }),
    ).toBeTruthy();

    expect(screen.getByText("1", { selector: "span" })).toBeTruthy();
  });

  it("caps the unread badge at 99+", () => {
    useNotificationsMock.mockReturnValue({
      data: notificationResponse(notifications, 125),
      isPending: false,
      isError: false,
      refetch: refetchMock,
    });

    renderHeader();

    expect(
      screen.getByRole("button", {
        name: "Notifications, 125 unread",
      }),
    ).toBeTruthy();

    expect(screen.getByText("99+")).toBeTruthy();
  });

  it("does not show an unread badge when the unread count is zero", () => {
    useNotificationsMock.mockReturnValue({
      data: notificationResponse([], 0),
      isPending: false,
      isError: false,
      refetch: refetchMock,
    });

    renderHeader();

    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();

    expect(screen.queryByText("0")).toBeNull();
  });

  it("opens the notification panel and exposes its dialog semantics", () => {
    renderHeader();

    openNotifications();

    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeTruthy();

    expect(
      screen
        .getByRole("button", { name: "Notifications, 1 unread" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("renders unread and read notification items", () => {
    renderHeader();
    openNotifications();

    expect(screen.getByText("New order created")).toBeTruthy();
    expect(screen.getByText("Order ORD-1001 has been created.")).toBeTruthy();
    expect(screen.getByText("Inventory adjusted")).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: 'Mark "New order created" as read',
      }),
    ).toBeTruthy();

    expect(
      screen.queryByRole("button", {
        name: 'Mark "Inventory adjusted" as read',
      }),
    ).toBeNull();
  });

  it("shows the loading state", () => {
    useNotificationsMock.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      refetch: refetchMock,
    });

    renderHeader();
    openNotifications();

    expect(screen.getByText("Loading notifications...")).toBeTruthy();
  });

  it("shows an error state and allows retry", () => {
    useNotificationsMock.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: refetchMock,
    });

    renderHeader();
    openNotifications();

    expect(screen.getByRole("alert").textContent).toContain(
      "Unable to load notifications.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(refetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows the empty state and disables mark all when there are no unread notifications", () => {
    useNotificationsMock.mockReturnValue({
      data: notificationResponse([], 0),
      isPending: false,
      isError: false,
      refetch: refetchMock,
    });

    renderHeader();
    openNotifications();

    expect(screen.getByText("No notifications yet")).toBeTruthy();
    expect(screen.getByText("You're all caught up")).toBeTruthy();

    expect(
      screen.getByRole("button", { name: "Mark all read" }),
    ).toBeDisabled();
  });

  it("marks an individual unread notification as read", () => {
    renderHeader();
    openNotifications();

    fireEvent.click(
      screen.getByRole("button", {
        name: 'Mark "New order created" as read',
      }),
    );

    expect(markReadMutateMock).toHaveBeenCalledWith("notification-1");
  });

  it("marks all notifications as read", () => {
    renderHeader();
    openNotifications();

    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    expect(markAllMutateMock).toHaveBeenCalledTimes(1);
  });

  it("disables mark all while the mutation is pending", () => {
    useMarkAllNotificationsReadMock.mockReturnValue({
      mutate: markAllMutateMock,
      isPending: true,
    });

    renderHeader();
    openNotifications();

    expect(
      screen.getByRole("button", { name: "Mark all read" }),
    ).toBeDisabled();
  });

  it("disables the individual read action while its mutation is pending", () => {
    useMarkNotificationReadMock.mockReturnValue({
      mutate: markReadMutateMock,
      isPending: true,
      variables: "notification-1",
    });

    renderHeader();
    openNotifications();

    expect(
      screen.getByRole("button", {
        name: 'Mark "New order created" as read',
      }),
    ).toBeDisabled();
  });

  it("closes the panel when clicking outside", () => {
    renderHeader();
    openNotifications();

    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeTruthy();

    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull();
  });

  it("closes the panel on Escape and restores focus to the notification button", () => {
    renderHeader();

    const notificationButton = screen.getByRole("button", {
      name: "Notifications, 1 unread",
    });

    fireEvent.click(notificationButton);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull();

    expect(document.activeElement).toBe(notificationButton);
  });

  it("keeps the panel open when clicking inside it", () => {
    renderHeader();
    openNotifications();

    fireEvent.mouseDown(screen.getByRole("heading", { name: "Notifications" }));

    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeTruthy();
  });

  it("closes the panel when the notification button is clicked again", () => {
    renderHeader();
    openNotifications();

    fireEvent.click(
      screen.getByRole("button", { name: "Notifications, 1 unread" }),
    );

    expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull();
  });

  it("moves keyboard focus to the notification heading when the panel opens", () => {
    renderHeader();

    openNotifications();

    expect(
      screen.getByRole("heading", { name: "Notifications" }),
    ).toHaveFocus();
  });

  it("constrains the notification panel width for narrow viewports", () => {
    renderHeader();
    openNotifications();

    const panel = screen.getByRole("dialog", {
      name: "Notifications",
    });

    expect(panel).toHaveClass(
      "absolute",
      "right-0",
      "w-[min(360px,calc(100vw-32px))]",
      "max-h-[min(520px,calc(100vh-100px))]",
    );
  });
});
