import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "@/lib/api";
import { useDashboardAnalytics } from "./use-dashboard-analytics";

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
      queries: { retry: false, retryDelay: 0, gcTime: 0 },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mockedApiRequest.mockReset();
});

describe("useDashboardAnalytics", () => {
  it("does not fetch without an organization", () => {
    const { result } = renderHook(
      () => useDashboardAnalytics(null, "30d"),
      { wrapper: createWrapper() },
    );

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches analytics with the selected organization and range", async () => {
    const analytics = {
      revenue: 12500,
      orders: 42,
    };

    mockedApiRequest.mockResolvedValueOnce(analytics);

    const { result } = renderHook(
      () => useDashboardAnalytics("org_123", "30d"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/analytics/dashboard?range=30d",
      expect.objectContaining({
        organizationId: "org_123",
      }),
    );
  });

  it("includes custom dates when both dates are supplied", async () => {
    mockedApiRequest.mockResolvedValueOnce({ revenue: 5000 });

    const { result } = renderHook(
      () =>
        useDashboardAnalytics(
          "org_123",
          "30d",
          "2026-12-01",
          "2026-12-28",
        ),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/analytics/dashboard?range=30d&startDate=2026-12-01&endDate=2026-12-28",
      expect.objectContaining({
        organizationId: "org_123",
      }),
    );
  });

  it.each([401, 403])(
    "does not retry authorization failures (%s)",
    async (status) => {
      mockedApiRequest.mockRejectedValue(
        new ApiError(status, "FORBIDDEN", "Not authorized"),
      );

      const { result } = renderHook(
        () => useDashboardAnalytics("org_123", "30d"),
        { wrapper: createWrapper() },
      );

      await waitFor(() => {
        expect(result.current.status).toBe("error");
      });

      expect(mockedApiRequest).toHaveBeenCalledTimes(1);

      if (result.current.status === "error") {
        expect(result.current.error).toEqual({
          message: "Not authorized",
          code: "FORBIDDEN",
          status,
        });
      }
    },
  );

  it("exposes normalized API error details", async () => {
    mockedApiRequest.mockRejectedValue(
      new ApiError(500, "INTERNAL_ERROR", "Analytics unavailable"),
    );

    const { result } = renderHook(
      () => useDashboardAnalytics("org_123", "30d"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Analytics unavailable",
        code: "INTERNAL_ERROR",
        status: 500,
      });
    }
  });
});
