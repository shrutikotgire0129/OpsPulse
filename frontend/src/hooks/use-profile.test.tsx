import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, act, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api";
import { useUpdateProfile } from "./use-profile";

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
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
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

describe("useUpdateProfile", () => {
  it("updates the profile using PATCH with the supplied name", async () => {
    const profile = {
      id: "user_123",
      name: "Updated Name",
      email: "user@example.com",
    };

    mockedApiRequest.mockResolvedValueOnce(profile);

    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: createWrapper(),
    });

    let response;

    await act(async () => {
      response = await result.current.mutateAsync({ name: "Updated Name" });
    });

    expect(response).toEqual(profile);
    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/auth/profile",
      {
        method: "PATCH",
        body: { name: "Updated Name" },
      },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
  });

  it("exposes API failures through mutation state", async () => {
    const error = new Error("Profile update failed.");
    mockedApiRequest.mockRejectedValueOnce(error);

    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await expect(
        result.current.mutateAsync({ name: "Updated Name" }),
      ).rejects.toThrow("Profile update failed.");
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
      expect(result.current.error).toBe(error);
    });
  });
});
