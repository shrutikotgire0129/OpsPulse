"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";

import { useAuth } from "@/lib/auth-context";
import { notificationQueryKey } from "@/hooks/use-notifications";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000");

export function RealtimeConnection({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { status, user, selectedOrganization } = useAuth();

  const organizationId = selectedOrganization?.id ?? null;
  const userId = user?.id ?? null;

  useEffect(() => {
    if (
      status !== "authenticated" ||
      !organizationId ||
      !userId
    ) {
      return;
    }

    const notificationKey = notificationQueryKey(
      organizationId,
      userId,
    );

    const socket = io(API_BASE_URL, {
      withCredentials: true,
      auth: { organizationId },
      reconnection: true,
    });

    const handleOrderChange = () => {
      void queryClient.invalidateQueries({
        queryKey: ["orders", organizationId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["dashboard-analytics", organizationId],
      });
    };

    const handleInventoryAdjusted = () => {
      void queryClient.invalidateQueries({
        queryKey: ["inventory", organizationId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["dashboard-analytics", organizationId],
      });
    };

    const handleNotificationChange = () => {
      void queryClient.invalidateQueries({
        queryKey: notificationKey,
      });
    };

    const handleConnect = () => {
      // Recover persistent notifications missed while disconnected.
      void queryClient.invalidateQueries({
        queryKey: notificationKey,
      });
    };

    socket.on("connect", handleConnect);
    socket.on("order:created", handleOrderChange);
    socket.on("order:updated", handleOrderChange);
    socket.on("inventory:adjusted", handleInventoryAdjusted);
    socket.on("notification:new", handleNotificationChange);
    socket.on("notification:read", handleNotificationChange);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("order:created", handleOrderChange);
      socket.off("order:updated", handleOrderChange);
      socket.off("inventory:adjusted", handleInventoryAdjusted);
      socket.off("notification:new", handleNotificationChange);
      socket.off("notification:read", handleNotificationChange);
      socket.disconnect();
    };
  }, [status, organizationId, userId, queryClient]);

  return children;
}
