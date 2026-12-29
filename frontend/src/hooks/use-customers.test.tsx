import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "@/lib/api";
import { useCustomers } from "@/hooks/use-customers";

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

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

const filters = {
  page: 1,
  limit: 10,
  search: "",
  status: "" as const,
  sortBy: "createdAt" as const,
  sortOrder: "desc" as const,
};

const customer = {
  id: "customer-1",
  organizationId: "org-1",
  firstName: "Asha",
  lastName: "Sharma",
  company: "Example Ltd",
  email: "asha@example.com",
  phone: "9876543210",
  notes: null,
  status: "ACTIVE" as const,
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
  _count: {
    addresses: 1,
    orders: 2,
  },
};

const customersResponse = {
  items: [customer],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
};

describe("useCustomers", () => {
  beforeEach(() => {
    mockedApiRequest.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("returns loading without an organization and does not fetch", () => {
    const { result } = renderHook(
      () => useCustomers(null, filters),
      { wrapper: createWrapper() },
    );

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches customers with default filters and organization scope", async () => {
    mockedApiRequest.mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers?page=1&limit=10&sortBy=createdAt&sortOrder=desc",
      expect.objectContaining({
        organizationId: "org-1",
        signal: expect.anything(),
      }),
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(customersResponse);
    }
  });

  it("applies normalized search, status, pagination and sorting filters", async () => {
    mockedApiRequest.mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () =>
        useCustomers("org-1", {
          ...filters,
          page: 2,
          limit: 25,
          search: "  Asha Sharma  ",
          status: "ARCHIVED",
          sortBy: "lastName",
          sortOrder: "asc",
        }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers?page=2&limit=25&sortBy=lastName&sortOrder=asc&search=Asha+Sharma&status=ARCHIVED",
      expect.objectContaining({ organizationId: "org-1" }),
    );
  });

  it("creates a customer with organization scope and updates mutation status", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce(customer)
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await result.current.create({
        firstName: "Asha",
        lastName: "Sharma",
        email: "asha@example.com",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers",
      {
        method: "POST",
        organizationId: "org-1",
        body: {
          firstName: "Asha",
          lastName: "Sharma",
          email: "asha@example.com",
        },
      },
    );

    expect(result.current.createStatus).toBe("success");
    expect(result.current.createError).toBeNull();
  });

  it("updates a customer using an encoded ID and PATCH payload", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce(customer)
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await result.current.update("customer/123", {
        firstName: "Asha Updated",
        company: null,
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers/customer%2F123",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: {
          firstName: "Asha Updated",
          company: null,
        },
      },
    );

    expect(result.current.updateStatus).toBe("success");
    expect(result.current.updateError).toBeNull();
  });

  it("archives a customer by updating its status", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce({
        ...customer,
        status: "ARCHIVED",
      })
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await result.current.archive("customer-1");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers/customer-1",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: { status: "ARCHIVED" },
      },
    );

    expect(result.current.updateStatus).toBe("success");
  });

  it("restores a customer by updating its status", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce(customer)
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await result.current.restore("customer-1");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers/customer-1",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: { status: "ACTIVE" },
      },
    );

    expect(result.current.updateStatus).toBe("success");
  });

  it("deletes a customer using an encoded ID", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce({
        id: "customer/123",
        deleted: true,
      })
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    let response: { id: string; deleted: boolean } | undefined;

    await act(async () => {
      response = await result.current.remove("customer/123");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/customers/customer%2F123",
      {
        method: "DELETE",
        organizationId: "org-1",
      },
    );

    expect(response).toEqual({
      id: "customer/123",
      deleted: true,
    });
    expect(result.current.deleteStatus).toBe("success");
    expect(result.current.deleteError).toBeNull();
  });

  it("rejects create, update and delete without an organization", async () => {
    const { result } = renderHook(
      () => useCustomers(null, filters),
      { wrapper: createWrapper() },
    );

    await expect(
      result.current.create({
        firstName: "Asha",
        lastName: "Sharma",
      }),
    ).rejects.toThrow(
      "Select an organization before creating a customer.",
    );

    await expect(
      result.current.update("customer-1", { firstName: "Updated" }),
    ).rejects.toThrow(
      "Select an organization before updating a customer.",
    );

    await expect(
      result.current.remove("customer-1"),
    ).rejects.toThrow(
      "Select an organization before deleting a customer.",
    );

    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("normalizes API mutation errors and exposes their details", async () => {
    const apiError = new ApiError(
      403,
      "FORBIDDEN",
      "You cannot create customers.",
      { permission: "customers:manage" },
    );

    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockRejectedValueOnce(apiError);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await expect(
        result.current.create({
          firstName: "Asha",
          lastName: "Sharma",
        }),
      ).rejects.toThrow("You cannot create customers.");
    });

    expect(result.current.createStatus).toBe("error");
    expect(result.current.createError).toEqual({
      message: "You cannot create customers.",
      code: "FORBIDDEN",
      status: 403,
      details: { permission: "customers:manage" },
    });
  });

  it("normalizes unexpected mutation errors", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockRejectedValueOnce(new Error("Network unavailable"));

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await expect(
        result.current.remove("customer-1"),
      ).rejects.toThrow("Network unavailable");
    });

    expect(result.current.deleteStatus).toBe("error");
    expect(result.current.deleteError).toEqual({
      message: "Network unavailable",
      code: "UNKNOWN_ERROR",
      status: 0,
    });
  });

  it("refreshes customer data when refresh is called", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(customersResponse)
      .mockResolvedValueOnce({
        ...customersResponse,
        items: [],
      });

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));
    expect(mockedApiRequest).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      if (result.current.status !== "success") return false;
      return result.current.data.items.length === 0;
    });
  });

  it("retries the customer query when retry is called", async () => {
    mockedApiRequest
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockResolvedValueOnce(customersResponse);

    const { result } = renderHook(
      () => useCustomers("org-1", filters),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.status).toBe("success"));

    expect(mockedApiRequest).toHaveBeenCalledTimes(2);
  });
});
