import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import {
  ApiError,
  apiRequest,
} from "@/lib/api";
import {
  useInventory,
  type InventoryFilters,
  type InventoryResponse,
  type StockAdjustmentResponse,
  type InventoryDetail,
  type StockMovementsResponse,
} from "@/hooks/use-inventory";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

const filters: InventoryFilters = {
  page: 1,
  limit: 10,
  search: "",
  stockStatus: "",
  sortBy: "updatedAt",
  sortOrder: "desc",
};

const inventoryResponse: InventoryResponse = {
  items: [
    {
      id: "inventory-1",
      name: "Wireless Mouse",
      sku: "MOUSE-001",
      barcode: "123456789",
      productStatus: "ACTIVE",
      currencyCode: "INR",
      categoryId: "category-1",
      categoryName: "Electronics",
      onHand: "20",
      reserved: "5",
      available: "15",
      reorderLevel: "10",
      stockStatus: "IN_STOCK",
      updatedAt: "2026-12-28T10:00:00.000Z",
    },
  ],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
  },
};

const adjustmentResponse: StockAdjustmentResponse = {
  product: {
    id: "product-1",
    name: "Wireless Mouse",
    sku: "MOUSE-001",
  },
  inventory: {
    id: "inventory-1",
    onHand: "25",
    reserved: "5",
    reorderLevel: "10",
    available: "20",
    organizationId: "org-1",
    productId: "product-1",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-28T10:00:00.000Z",
  },
  movement: {
    id: "movement-1",
    organizationId: "org-1",
    inventoryItemId: "inventory-1",
    type: "IN",
    quantity: "5",
    reason: "Restock",
    referenceType: null,
    referenceId: null,
    notes: null,
    createdById: "user-1",
    createdAt: "2026-12-28T10:00:00.000Z",
    createdBy: {
      id: "user-1",
      name: "Test User",
      email: "test@example.com",
    },
  },
};

const inventoryDetail: InventoryDetail = {
  product: {
    id: "product/123",
    name: "Wireless Mouse",
    description: "Wireless optical mouse",
    sku: "MOUSE-001",
    barcode: "123456789",
    status: "ACTIVE",
    price: "1500.00",
    cost: "900.00",
    currencyCode: "INR",
    category: {
      id: "category-1",
      name: "Electronics",
    },
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-28T10:00:00.000Z",
  },
  inventory: {
    id: "inventory-1",
    onHand: "20",
    reserved: "5",
    available: "15",
    reorderLevel: "10",
    movementCount: 3,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-28T10:00:00.000Z",
  },
};

const stockMovementsResponse: StockMovementsResponse = {
  product: {
    id: "product/123",
    name: "Wireless Mouse",
    sku: "MOUSE-001",
  },
  movements: [
    {
      id: "movement-1",
      organizationId: "org-1",
      inventoryItemId: "inventory-1",
      type: "IN",
      quantity: "5",
      reason: "Restock",
      referenceType: null,
      referenceId: null,
      notes: null,
      createdById: "user-1",
      createdAt: "2026-12-28T10:00:00.000Z",
      createdBy: {
        id: "user-1",
        name: "Test User",
        email: "test@example.com",
      },
    },
  ],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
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

describe("useInventory", () => {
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
      () => useInventory(null, filters),
      { wrapper },
    );

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches inventory with default filters and organization scope", async () => {
    mockedApiRequest.mockResolvedValueOnce(inventoryResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/inventory?page=1&limit=10&sortBy=updatedAt&sortOrder=desc",
      expect.objectContaining({
        organizationId: "org-1",
        signal: expect.any(AbortSignal),
      }),
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(inventoryResponse);
    }
  });

  it("applies normalized search, stock status, pagination and sorting filters", async () => {
    mockedApiRequest.mockResolvedValueOnce(inventoryResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useInventory("org-1", {
          ...filters,
          page: 2,
          limit: 25,
          search: "  Mouse  ",
          stockStatus: "LOW_STOCK",
          sortBy: "name",
          sortOrder: "asc",
        }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/inventory?page=2&limit=25&sortBy=name&sortOrder=asc&search=Mouse&stockStatus=LOW_STOCK",
      expect.objectContaining({
        organizationId: "org-1",
      }),
    );
  });

  it("creates a stock adjustment and refreshes inventory", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockResolvedValueOnce(adjustmentResponse)
      .mockResolvedValueOnce(inventoryResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    const input = {
      productId: "product-1",
      type: "IN" as const,
      quantity: "5",
      reason: "Restock",
      notes: "Monthly replenishment",
    };

    let response: StockAdjustmentResponse | undefined;

    await act(async () => {
      response = await result.current.createAdjustment(input);
    });

    expect(response).toEqual(adjustmentResponse);
    expect(result.current.adjustmentStatus).toBe("success");
    expect(result.current.adjustmentError).toBeNull();

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/inventory/adjustments",
      {
        method: "POST",
        organizationId: "org-1",
        body: input,
      },
    );

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(3);
    });
  });

  it("normalizes API errors from stock adjustments", async () => {
    const apiError = new ApiError(
      400,
      "INSUFFICIENT_STOCK",
      "Insufficient stock available.",
      { available: "2" },
    );

    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.createAdjustment({
          productId: "product-1",
          type: "OUT",
          quantity: "5",
          reason: "Damaged stock",
        }),
      ).rejects.toBe(apiError);
    });

    expect(result.current.adjustmentStatus).toBe("error");
    expect(result.current.adjustmentError).toEqual({
      message: "Insufficient stock available.",
      code: "INSUFFICIENT_STOCK",
      status: 400,
      details: { available: "2" },
    });
  });

  it("normalizes unexpected stock adjustment errors", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockRejectedValueOnce(new Error("Network unavailable"));

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.createAdjustment({
          productId: "product-1",
          type: "ADJUSTMENT",
          quantity: "2",
          reason: "Stock correction",
        }),
      ).rejects.toThrow("Network unavailable");
    });

    expect(result.current.adjustmentStatus).toBe("error");
    expect(result.current.adjustmentError).toEqual({
      message: "Network unavailable",
      code: "UNKNOWN_ERROR",
      status: 0,
    });
  });

  it("fetches inventory detail using an encoded product ID", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockResolvedValueOnce(inventoryDetail);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: InventoryDetail | undefined;

    await act(async () => {
      response = await result.current.getInventoryDetail("product/123");
    });

    expect(response).toEqual(inventoryDetail);

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/inventory/product%2F123",
      { organizationId: "org-1" },
    );
  });

  it("fetches stock movements with pagination, type and sorting options", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockResolvedValueOnce(stockMovementsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: StockMovementsResponse | undefined;

    await act(async () => {
      response = await result.current.getStockMovements(
        "product/123",
        {
          page: 2,
          limit: 20,
          type: "OUT",
          sortOrder: "asc",
        },
      );
    });

    expect(response).toEqual(stockMovementsResponse);

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/inventory/product%2F123/movements?page=2&limit=20&sortOrder=asc&type=OUT",
      { organizationId: "org-1" },
    );
  });

  it("uses default stock movement options when none are supplied", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockResolvedValueOnce(stockMovementsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await result.current.getStockMovements("product-1");
    });

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/inventory/product-1/movements?page=1&limit=10&sortOrder=desc",
      { organizationId: "org-1" },
    );
  });

  it("rejects adjustment and detail operations without an organization", async () => {
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory(null, filters),
      { wrapper },
    );

    await expect(
      result.current.createAdjustment({
        productId: "product-1",
        type: "IN",
        quantity: "5",
        reason: "Restock",
      }),
    ).rejects.toThrow(
      "Select an organization before adjusting inventory.",
    );

    await expect(
      result.current.getInventoryDetail("product-1"),
    ).rejects.toThrow(
      "Select an organization before viewing inventory details.",
    );

    await expect(
      result.current.getStockMovements("product-1"),
    ).rejects.toThrow(
      "Select an organization before viewing stock movements.",
    );

    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("normalizes inventory query API errors", async () => {
    const apiError = new ApiError(
      403,
      "FORBIDDEN",
      "You cannot view inventory.",
    );

    mockedApiRequest.mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "You cannot view inventory.",
        code: "FORBIDDEN",
        status: 403,
        details: undefined,
      });
    }

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("normalizes unexpected inventory query errors", async () => {
    mockedApiRequest.mockRejectedValue(
      new Error("Network unavailable"),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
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

  it("does not retry inventory queries for authorization errors", async () => {
    mockedApiRequest.mockRejectedValueOnce(
      new ApiError(401, "UNAUTHORIZED", "Session expired."),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("retries the inventory query when retry is called", async () => {
    mockedApiRequest.mockResolvedValue(inventoryResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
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

  it("refreshes inventory when refresh is called", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(inventoryResponse)
      .mockResolvedValueOnce({
        ...inventoryResponse,
        items: [],
      });

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useInventory("org-1", filters),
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
