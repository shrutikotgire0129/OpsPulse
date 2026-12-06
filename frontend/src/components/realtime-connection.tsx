"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { useAuth } from "@/lib/auth-context";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000");

export function RealtimeConnection({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { status, selectedOrganization } = useAuth();

  const organizationId = selectedOrganization?.id ?? null;

  useEffect(() => {
    if (status !== "authenticated" || !organizationId) {
      return;
    }

    const socket = io(API_BASE_URL, {
      withCredentials: true,
      auth: {
        organizationId,
      },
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

    socket.on("order:created", handleOrderChange);
    socket.on("order:updated", handleOrderChange);
    socket.on("inventory:adjusted", handleInventoryAdjusted);

    return () => {
      socket.off("order:created", handleOrderChange);
      socket.off("order:updated", handleOrderChange);
      socket.off("inventory:adjusted", handleInventoryAdjusted);
      socket.disconnect();
    };
  }, [status, organizationId, queryClient]);

  return children;
}
