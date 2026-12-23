import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api";

import {
  notificationQueryKey,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  type NotificationItem,
  type NotificationsResponse,
} from "./use-notifications";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

const notification = {
  id: "notification_123",
  type: "ORDER_CREATED",
  title: "New order created",
  message: "Order ORD-001 was created.",
  data: { orderId: "order_123" },
  readAt: null,
  createdAt: "2026-12-23T10:00:00.000Z",
} satisfies NotificationItem;

const notificationsResponse = {
  items: [notification],
  unreadCount: 1,
  pagination: {
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  },
} satisfies NotificationsResponse;

describe("notification hooks", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = createQueryClient();
    mockedApiRequest.mockReset();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  describe("notificationQueryKey", () => {
    it("isolates notification caches by organization and user", () => {
      expect(notificationQueryKey("org_123", "user_123")).toEqual([
        "notifications",
        "org_123",
        "user_123",
      ]);

      expect(notificationQueryKey("org_456", "user_123")).not.toEqual(
        notificationQueryKey("org_123", "user_123"),
      );

      expect(notificationQueryKey("org_123", "user_456")).not.toEqual(
        notificationQueryKey("org_123", "user_123"),
      );
    });
  });

  describe("useNotifications", () => {
    it("does not fetch without an organization", () => {
      const { result } = renderHook(
        () => useNotifications(null, "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });

    it("does not fetch without a user", () => {
      const { result } = renderHook(
        () => useNotifications("org_123", null),
        { wrapper: createWrapper(queryClient) },
      );

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });

    it("fetches the latest 20 notifications with organization context", async () => {
      mockedApiRequest.mockResolvedValueOnce(notificationsResponse);

      const { result } = renderHook(
        () => useNotifications("org_123", "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual(notificationsResponse);
      expect(mockedApiRequest).toHaveBeenCalledTimes(1);
      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/notifications?page=1&limit=20",
        expect.objectContaining({
          organizationId: "org_123",
          signal: expect.any(AbortSignal),
        }),
      );
    });

    it("can be explicitly disabled even when identifiers exist", () => {
      const { result } = renderHook(
        () => useNotifications("org_123", "user_123", false),
        { wrapper: createWrapper(queryClient) },
      );

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });
  });

  describe("useMarkNotificationRead", () => {
    it("marks one notification as read and invalidates its scoped query", async () => {
      mockedApiRequest.mockResolvedValueOnce({
        notification: {
          ...notification,
          readAt: "2026-12-23T10:05:00.000Z",
        },
        changed: true,
      });

      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

      const { result } = renderHook(
        () => useMarkNotificationRead("org_123", "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await result.current.mutateAsync("notification_123");

      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/notifications/notification_123/read",
        {
          method: "PATCH",
          organizationId: "org_123",
        },
      );

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: notificationQueryKey("org_123", "user_123"),
      });
    });

    it("encodes notification IDs in request URLs", async () => {
      mockedApiRequest.mockResolvedValueOnce({
        notification: {
          ...notification,
          id: "notification/123",
          readAt: "2026-12-23T10:05:00.000Z",
        },
        changed: true,
      });

      const { result } = renderHook(
        () => useMarkNotificationRead("org_123", "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await result.current.mutateAsync("notification/123");

      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/notifications/notification%2F123/read",
        expect.objectContaining({
          method: "PATCH",
          organizationId: "org_123",
        }),
      );
    });
  });

  describe("useMarkAllNotificationsRead", () => {
    it("marks all notifications as read and invalidates its scoped query", async () => {
      mockedApiRequest.mockResolvedValueOnce({
        updatedCount: 3,
        readAt: "2026-12-23T10:05:00.000Z",
      });

      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

      const { result } = renderHook(
        () => useMarkAllNotificationsRead("org_123", "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await result.current.mutateAsync();

      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/notifications/read-all",
        {
          method: "POST",
          organizationId: "org_123",
        },
      );

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: notificationQueryKey("org_123", "user_123"),
      });
    });

    it("handles an already-read notification list", async () => {
      mockedApiRequest.mockResolvedValueOnce({
        updatedCount: 0,
        readAt: null,
      });

      const { result } = renderHook(
        () => useMarkAllNotificationsRead("org_123", "user_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await expect(result.current.mutateAsync()).resolves.toEqual({
        updatedCount: 0,
        readAt: null,
      });
    });
  });
});
