import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "@/lib/api";
import { useReport } from "./use-reports";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        retryDelay: 0,
        gcTime: 0,
      },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

const salesReport = {
  period: {
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    timezone: "Asia/Kolkata",
    currencyCode: "INR",
  },
  revenueByCurrency: [],
  revenueTrend: [],
  ordersByCurrency: [],
  totalOrders: 12,
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("useReport", () => {
  it("does not fetch when organization ID is missing", () => {
    const { result } = renderHook(() => useReport(null, "sales", "30d"), {
      wrapper: createWrapper(),
    });

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches the selected report with organization context", async () => {
    mockedApiRequest.mockResolvedValue(salesReport);

    const { result } = renderHook(() => useReport("org-123", "sales", "30d"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/reports/sales?range=30d",
      expect.objectContaining({
        organizationId: "org-123",
        signal: expect.any(AbortSignal),
      }),
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(salesReport);
    }
  });

  it("includes custom dates when both dates are provided", async () => {
    mockedApiRequest.mockResolvedValue(salesReport);

    const { result } = renderHook(
      () => useReport("org-123", "sales", "30d", "2026-11-01", "2026-11-30"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/reports/sales?range=30d&startDate=2026-11-01&endDate=2026-11-30",
      expect.objectContaining({
        organizationId: "org-123",
      }),
    );
  });

  it("returns normalized API errors", async () => {
    mockedApiRequest.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Access denied"),
    );

    const { result } = renderHook(() => useReport("org-123", "sales", "7d"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Access denied",
        code: "FORBIDDEN",
        status: 403,
      });
    }

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("normalizes unexpected errors", async () => {
    mockedApiRequest.mockRejectedValue(new Error("Unexpected failure"));

    const { result } = renderHook(
      () => useReport("org-123", "products", "90d"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Unexpected failure",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    }
  });

  it("uses the selected report type in the API request", async () => {
    mockedApiRequest.mockResolvedValue({
      period: salesReport.period,
      summary: {
        newCustomers: 4,
        activeCustomers: 10,
        repeatCustomers: 3,
      },
      growth: [],
      purchaseActivity: [],
    });

    const { result } = renderHook(
      () => useReport("org-123", "customers", "12m"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/reports/customers?range=12m",
      expect.objectContaining({
        organizationId: "org-123",
      }),
    );
  });
});
