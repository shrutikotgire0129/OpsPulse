import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiRequest } from "@/lib/api";

export interface NotificationItem {
  id: string;
  type: "ORDER_CREATED" | "ORDER_STATUS_CHANGED" | "INVENTORY_ADJUSTED";
  title: string;
  message: string;
  data: unknown;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const notificationQueryKey = (
  organizationId: string,
  userId: string,
) => ["notifications", organizationId, userId] as const;

export function useNotifications(
  organizationId: string | null,
  userId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: notificationQueryKey(
      organizationId ?? "",
      userId ?? "",
    ),
    queryFn: ({ signal }) =>
      apiRequest<NotificationsResponse>(
        "/api/v1/notifications?page=1&limit=20",
        {
          organizationId: organizationId!,
          signal,
        },
      ),
    enabled: enabled && Boolean(organizationId && userId),
    staleTime: 15_000,
    retry: false,
  });
}

export function useMarkNotificationRead(
  organizationId: string,
  userId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: string) =>
      apiRequest<{
        notification: NotificationItem;
        changed: boolean;
      }>(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: "PATCH",
        organizationId,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: notificationQueryKey(organizationId, userId),
      }),
  });
}

export function useMarkAllNotificationsRead(
  organizationId: string,
  userId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiRequest<{
        updatedCount: number;
        readAt: string | null;
      }>("/api/v1/notifications/read-all", {
        method: "POST",
        organizationId,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: notificationQueryKey(organizationId, userId),
      }),
  });
}
