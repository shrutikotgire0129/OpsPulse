import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api";
import {
  useOrders,
  type CreateOrderInput,
  type Order,
  type OrdersFilters,
  type OrdersResponse,
} from "@/hooks/use-orders";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

const filters: OrdersFilters = {
  page: 1,
  limit: 10,
  search: "",
  customerId: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

const order: Order = {
  id: "order-1",
  organizationId: "org-1",
  orderNumber: "ORD-1001",
  status: "PENDING",
  currencyCode: "INR",
  subtotal: "2000.00",
  discountTotal: "100.00",
  taxTotal: "342.00",
  shippingTotal: "50.00",
  grandTotal: "2292.00",
  channel: "ONLINE",
  notes: "Test order",
  customerId: "customer-1",
  customer: {
    id: "customer-1",
    firstName: "Asha",
    lastName: "Sharma",
    company: null,
    email: "asha@example.com",
    phone: "9876543210",
  },
  placedAt: "2026-12-28T10:00:00.000Z",
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
  items: [
    {
      id: "order-item-1",
      orderId: "order-1",
      productId: "product-1",
      lineNumber: 1,
      productName: "Wireless Mouse",
      sku: "MOUSE-001",
      quantity: "2",
      unitPrice: "1000.00",
      discountAmount: "100.00",
      taxAmount: "342.00",
      lineTotal: "2242.00",
    },
  ],
  _count: {
    items: 1,
    payments: 0,
  },
};

const ordersResponse: OrdersResponse = {
  items: [order],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
};

const createInput: CreateOrderInput = {
  customerId: "customer-1",
  items: [
    {
      productId: "product-1",
      quantity: "2",
      discountAmount: "100.00",
      taxAmount: "342.00",
    },
  ],
  shippingTotal: "50.00",
  channel: "ONLINE",
  notes: "Test order",
  billingAddress: {
    recipientName: "Asha Sharma",
    line1: "12 Main Road",
    city: "Nashik",
    region: "Maharashtra",
    postalCode: "422001",
    countryCode: "IN",
  },
};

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

  return {
    queryClient,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    ),
  };
}

describe("useOrders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("returns loading without an organization and does not fetch", () => {
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders(null, filters),
      { wrapper },
    );

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches orders with default filters and organization scope", async () => {
    mockedApiRequest.mockResolvedValueOnce(ordersResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/orders?page=1&limit=10&sortBy=createdAt&sortOrder=desc",
      expect.objectContaining({
        organizationId: "org-1",
        signal: expect.any(AbortSignal),
      }),
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(ordersResponse);
    }
  });

  it("applies normalized search, customer, status and sorting filters", async () => {
    mockedApiRequest.mockResolvedValueOnce(ordersResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useOrders("org-1", {
          ...filters,
          page: 2,
          limit: 25,
          search: "  ORD-1001  ",
          customerId: "customer-1",
          status: "PENDING",
          sortBy: "grandTotal",
          sortOrder: "asc",
        }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/orders?page=2&limit=25&sortBy=grandTotal&sortOrder=asc&search=ORD-1001&customerId=customer-1&status=PENDING",
      expect.objectContaining({
        organizationId: "org-1",
      }),
    );
  });

  it("creates an order with organization scope and updates mutation status", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(ordersResponse);

    const { wrapper, queryClient } = createWrapper();

    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: Order | undefined;

    await act(async () => {
      response = await result.current.create(createInput);
    });

    expect(response).toEqual(order);
    expect(result.current.createStatus).toBe("success");
    expect(result.current.createError).toBeNull();

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/orders",
      {
        method: "POST",
        organizationId: "org-1",
        body: createInput,
      },
    );

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-1"],
    });

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(3);
    });
  });

  it("invalidates dashboard analytics only for the current organization", async () => {
    const { wrapper, queryClient } = createWrapper();

    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(ordersResponse);

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await result.current.create(createInput);
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-1"],
    });

    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-2"],
    });
  });

  it("normalizes API errors from order creation", async () => {
    const apiError = new ApiError(
      409,
      "ORDER_CONFLICT",
      "The order cannot be created.",
      { reason: "Stock unavailable" },
    );

    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.create(createInput),
      ).rejects.toBe(apiError);
    });

    expect(result.current.createStatus).toBe("error");
    expect(result.current.createError).toEqual({
      message: "The order cannot be created.",
      code: "ORDER_CONFLICT",
      status: 409,
      details: { reason: "Stock unavailable" },
    });
  });

  it("normalizes unexpected order creation errors", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockRejectedValueOnce(new Error("Network unavailable"));

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.create(createInput),
      ).rejects.toThrow("Network unavailable");
    });

    expect(result.current.createStatus).toBe("error");
    expect(result.current.createError).toEqual({
      message: "Network unavailable",
      code: "UNKNOWN_ERROR",
      status: 0,
    });
  });

  it("fetches an order using an encoded order ID", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockResolvedValueOnce(order);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: Order | undefined;

    await act(async () => {
      response = await result.current.getOrder("order/123");
    });

    expect(response).toEqual(order);

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/orders/order%2F123",
      { organizationId: "org-1" },
    );
  });

  it("rejects order creation and detail retrieval without an organization", async () => {
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders(null, filters),
      { wrapper },
    );

    await expect(
      result.current.create(createInput),
    ).rejects.toThrow(
      "Select an organization before creating an order.",
    );

    await expect(
      result.current.getOrder("order-1"),
    ).rejects.toThrow(
      "Select an organization before viewing an order.",
    );

    expect(mockedApiRequest).not.toHaveBeenCalled();
    expect(result.current.createStatus).toBe("idle");
  });

  it("normalizes order query API errors", async () => {
    const apiError = new ApiError(
      403,
      "FORBIDDEN",
      "You cannot view orders.",
    );

    mockedApiRequest.mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "You cannot view orders.",
        code: "FORBIDDEN",
        status: 403,
        details: undefined,
      });
    }

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("normalizes unexpected order query errors", async () => {
    mockedApiRequest.mockRejectedValue(
      new Error("Network unavailable"),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Network unavailable",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    }
  });

  it("does not retry order queries for authorization errors", async () => {
    mockedApiRequest.mockRejectedValueOnce(
      new ApiError(401, "UNAUTHORIZED", "Session expired."),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("retries the order query when retry is called", async () => {
    mockedApiRequest.mockResolvedValue(ordersResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(2);
      expect(result.current.status).toBe("success");
    });
  });

  it("refreshes orders when refresh is called", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(ordersResponse)
      .mockResolvedValueOnce({
        ...ordersResponse,
        items: [],
      });

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useOrders("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      if (result.current.status === "success") {
        expect(result.current.data.items).toEqual([]);
      }
    });
  });
});
