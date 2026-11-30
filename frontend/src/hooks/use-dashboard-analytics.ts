"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/api";

export type DashboardRange = "7d" | "30d" | "90d" | "12m";

export interface DashboardAnalytics {
  period: {
    startDate: string;
    endDate: string;
    timezone: string;
    currencyCode: string;
  };
  revenueByCurrency: {
    currencyCode: string;
    grossRevenue: string;
    refunds: string;
    netRevenue: string;
  }[];
  revenueTrend: {
    currencyCode: string;
    points: {
      date: string;
      grossRevenue: string;
      refunds: string;
      netRevenue: string;
    }[];
  }[];
  ordersByCurrency: {
    currencyCode: string;
    orderCount: number;
    totalOrderValue: string;
    averageOrderValue: string;
  }[];
  totalOrders: number;
  newCustomers: number;
  salesChannels: {
    channel: string;
    currencyCode: string;
    orderCount: number;
    totalOrderValue: string;
  }[];
}

interface AnalyticsError {
  message: string;
  code: string;
  status: number;
}

function normalizeAnalyticsError(cause: unknown): AnalyticsError {
  if (cause instanceof ApiError) {
    return {
      message: cause.message,
      code: cause.code,
      status: cause.status,
    };
  }

  return {
    message:
      cause instanceof Error
        ? cause.message
        : "Unable to load dashboard analytics.",
    code: "UNKNOWN_ERROR",
    status: 0,
  };
}

export function useDashboardAnalytics(
  organizationId: string | null,
  range: DashboardRange,
  startDate?: string,
  endDate?: string,
) {
  const query = useQuery({
    queryKey: [
      "dashboard-analytics",
      organizationId,
      range,
      startDate ?? null,
      endDate ?? null,
    ],
    queryFn: async ({ signal }): Promise<DashboardAnalytics> => {
      const params = new URLSearchParams();

      params.set("range", range);

      if (startDate && endDate) {
        params.set("startDate", startDate);
        params.set("endDate", endDate);
      }

      return apiRequest<DashboardAnalytics>(
        `/api/v1/analytics/dashboard?${params.toString()}`,
        {
          organizationId: organizationId!,
          signal,
        },
      );
    },
    enabled: Boolean(organizationId),
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        return false;
      }

      return failureCount < 1;
    },
  });

  const retry = () => {
    void query.refetch();
  };

  if (!organizationId || query.isPending) {
    return { status: "loading", retry } as const;
  }

  if (query.isError) {
    return {
      status: "error",
      error: normalizeAnalyticsError(query.error),
      retry,
    } as const;
  }

  return {
    status: "success",
    data: query.data,
    retry,
  } as const;
}
