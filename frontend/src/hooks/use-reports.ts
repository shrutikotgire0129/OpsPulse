"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/api";

export type ReportRange = "7d" | "30d" | "90d" | "12m";
export type ReportType = "sales" | "products" | "customers";

export interface ReportPeriod {
  startDate: string;
  endDate: string;
  timezone: string;
  currencyCode: string;
}

export interface SalesReport {
  period: ReportPeriod;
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
}

export interface ProductReport {
  period: ReportPeriod;
  products: {
    productId: string | null;
    productName: string;
    sku: string | null;
    currencyCode: string;
    unitsSold: string;
    orderCount: number;
    totalSales: string;
  }[];
  inventoryInsights: {
    productId: string;
    productName: string;
    sku: string | null;
    onHand: string;
    reserved: string;
    available: string;
    reorderLevel: string;
    belowReorderLevel: boolean;
  }[];
}

export interface CustomerReport {
  period: ReportPeriod;
  summary: {
    newCustomers: number;
    activeCustomers: number;
    repeatCustomers: number;
  };
  growth: {
    date: string;
    newCustomers: number;
  }[];
  purchaseActivity: {
    customerId: string;
    customerName: string;
    email: string | null;
    currencyCode: string;
    orderCount: number;
    totalOrderValue: string;
    lastOrderAt: string | null;
  }[];
}

export interface ReportDataByType {
  sales: SalesReport;
  products: ProductReport;
  customers: CustomerReport;
}

interface ReportError {
  message: string;
  code: string;
  status: number;
}

function normalizeReportError(cause: unknown): ReportError {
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
        : "Unable to load the selected report.",
    code: "UNKNOWN_ERROR",
    status: 0,
  };
}

export function useReport<T extends ReportType>(
  organizationId: string | null,
  reportType: T,
  range: ReportRange,
  startDate?: string,
  endDate?: string,
) {
  const query = useQuery({
    queryKey: [
      "reports",
      organizationId,
      reportType,
      range,
      startDate ?? null,
      endDate ?? null,
    ],
    queryFn: async ({ signal }): Promise<ReportDataByType[T]> => {
      const params = new URLSearchParams();

      params.set("range", range);

      if (startDate && endDate) {
        params.set("startDate", startDate);
        params.set("endDate", endDate);
      }

      return apiRequest<ReportDataByType[T]>(
        `/api/v1/reports/${reportType}?${params.toString()}`,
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
      error: normalizeReportError(query.error),
      retry,
    } as const;
  }

  return {
    status: "success",
    data: query.data,
    retry,
  } as const;
}
