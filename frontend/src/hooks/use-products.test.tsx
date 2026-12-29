import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api";
import {
  useProducts,
  type CreateProductInput,
  type Product,
  type ProductsFilters,
  type ProductsResponse,
  type UpdateProductInput,
} from "@/hooks/use-products";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

const filters: ProductsFilters = {
  page: 1,
  limit: 10,
  search: "",
  categoryId: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

const product: Product = {
  id: "product-1",
  organizationId: "org-1",
  name: "Wireless Mouse",
  slug: "wireless-mouse",
  description: "Wireless ergonomic mouse",
  sku: "MOUSE-001",
  barcode: "8901234567890",
  price: "1000.00",
  cost: "600.00",
  currencyCode: "INR",
  status: "ACTIVE",
  categoryId: "category-1",
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
  category: {
    id: "category-1",
    name: "Electronics",
    slug: "electronics",
  },
  _count: {
    orderItems: 5,
  },
};

const productsResponse: ProductsResponse = {
  items: [product],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
};

const createInput: CreateProductInput = {
  name: "Wireless Mouse",
  price: "1000.00",
  description: "Wireless ergonomic mouse",
  sku: "MOUSE-001",
  barcode: "8901234567890",
  cost: "600.00",
  status: "ACTIVE",
  categoryId: "category-1",
};

const updateInput: UpdateProductInput = {
  name: "Wireless Mouse Pro",
  price: "1250.00",
  description: "Updated product description",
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

describe("useProducts", () => {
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
      () => useProducts(null, filters),
      { wrapper },
    );

    expect(result.current.status).toBe("loading");
    expect(result.current.createStatus).toBe("idle");
    expect(result.current.updateStatus).toBe("idle");
    expect(result.current.archiveStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches products with default filters and organization scope", async () => {
    mockedApiRequest.mockResolvedValueOnce(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/products?page=1&limit=10&sortBy=createdAt&sortOrder=desc",
      expect.objectContaining({
        organizationId: "org-1",
        signal: expect.any(AbortSignal),
      }),
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(productsResponse);
    }
  });

  it("applies normalized search, category, status and sorting filters", async () => {
    mockedApiRequest.mockResolvedValueOnce(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () =>
        useProducts("org-1", {
          ...filters,
          page: 2,
          limit: 25,
          search: "  Wireless Mouse  ",
          categoryId: "category-1",
          status: "ACTIVE",
          sortBy: "price",
          sortOrder: "asc",
        }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/products?page=2&limit=25&sortBy=price&sortOrder=asc&search=Wireless+Mouse&categoryId=category-1&status=ACTIVE",
      expect.objectContaining({
        organizationId: "org-1",
      }),
    );
  });

  it("creates a product with organization scope and refreshes the list", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockResolvedValueOnce(product)
      .mockResolvedValueOnce(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: Product | undefined;

    await act(async () => {
      response = await result.current.create(createInput);
    });

    expect(response).toEqual(product);
    expect(result.current.createStatus).toBe("success");
    expect(result.current.createError).toBeNull();

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/products",
      {
        method: "POST",
        organizationId: "org-1",
        body: createInput,
      },
    );

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(3);
    });
  });

  it("updates a product using an encoded ID and refreshes the list", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockResolvedValueOnce(product)
      .mockResolvedValueOnce(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: Product | undefined;

    await act(async () => {
      response = await result.current.update("product/123", updateInput);
    });

    expect(response).toEqual(product);
    expect(result.current.updateStatus).toBe("success");
    expect(result.current.updateError).toBeNull();

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/products/product%2F123",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: updateInput,
      },
    );

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(3);
    });
  });

  it("archives a product by setting its status to ARCHIVED", async () => {
    const archivedProduct: Product = {
      ...product,
      status: "ARCHIVED",
    };

    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockResolvedValueOnce(archivedProduct)
      .mockResolvedValueOnce({
        ...productsResponse,
        items: [archivedProduct],
      });

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    let response: Product | undefined;

    await act(async () => {
      response = await result.current.archive("product-1");
    });

    expect(response).toEqual(archivedProduct);
    expect(result.current.archiveStatus).toBe("success");
    expect(result.current.archiveError).toBeNull();

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/products/product-1",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: {
          status: "ARCHIVED",
        },
      },
    );

    await waitFor(() => {
      expect(mockedApiRequest).toHaveBeenCalledTimes(3);
    });
  });

  it("keeps create, update and archive mutation states independent", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockResolvedValueOnce(product)
      .mockResolvedValueOnce(product)
      .mockResolvedValueOnce({
        ...product,
        status: "ARCHIVED",
      })
      .mockResolvedValue(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await result.current.create(createInput);
    });

    expect(result.current.createStatus).toBe("success");
    expect(result.current.updateStatus).toBe("idle");
    expect(result.current.archiveStatus).toBe("idle");

    await act(async () => {
      await result.current.update("product-1", updateInput);
    });

    expect(result.current.createStatus).toBe("success");
    expect(result.current.updateStatus).toBe("success");
    expect(result.current.archiveStatus).toBe("idle");

    await act(async () => {
      await result.current.archive("product-1");
    });

    expect(result.current.createStatus).toBe("success");
    expect(result.current.updateStatus).toBe("success");
    expect(result.current.archiveStatus).toBe("success");
  });

  it("normalizes API errors from product creation", async () => {
    const apiError = new ApiError(
      409,
      "PRODUCT_CONFLICT",
      "A product with this SKU already exists.",
    );

    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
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
      message: "A product with this SKU already exists.",
      code: "PRODUCT_CONFLICT",
      status: 409,
    });
  });

  it("normalizes unexpected update errors", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockRejectedValueOnce(new Error("Network unavailable"));

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.update("product-1", updateInput),
      ).rejects.toThrow("Network unavailable");
    });

    expect(result.current.updateStatus).toBe("error");
    expect(result.current.updateError).toEqual({
      message: "Network unavailable",
      code: "UNKNOWN_ERROR",
      status: 0,
    });
  });

  it("normalizes API errors from product archiving", async () => {
    const apiError = new ApiError(
      403,
      "FORBIDDEN",
      "You cannot archive this product.",
    );

    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      await expect(
        result.current.archive("product-1"),
      ).rejects.toBe(apiError);
    });

    expect(result.current.archiveStatus).toBe("error");
    expect(result.current.archiveError).toEqual({
      message: "You cannot archive this product.",
      code: "FORBIDDEN",
      status: 403,
    });
  });

  it("rejects all mutations without an organization", async () => {
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts(null, filters),
      { wrapper },
    );

    await expect(
      result.current.create(createInput),
    ).rejects.toThrow(
      "Select an organization before creating a product.",
    );

    await expect(
      result.current.update("product-1", updateInput),
    ).rejects.toThrow(
      "Select an organization before updating a product.",
    );

    await expect(
      result.current.archive("product-1"),
    ).rejects.toThrow(
      "Select an organization before archiving a product.",
    );

    expect(mockedApiRequest).not.toHaveBeenCalled();
    expect(result.current.createStatus).toBe("idle");
    expect(result.current.updateStatus).toBe("idle");
    expect(result.current.archiveStatus).toBe("idle");
  });

  it("normalizes product query API errors", async () => {
    const apiError = new ApiError(
      403,
      "FORBIDDEN",
      "You cannot view products.",
    );

    mockedApiRequest.mockRejectedValueOnce(apiError);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "You cannot view products.",
        code: "FORBIDDEN",
        status: 403,
      });
    }

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("normalizes unexpected product query errors", async () => {
    mockedApiRequest.mockRejectedValue(
      new Error("Network unavailable"),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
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

  it("does not retry product queries for authorization errors", async () => {
    mockedApiRequest.mockRejectedValueOnce(
      new ApiError(401, "UNAUTHORIZED", "Session expired."),
    );

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("retries the product query when retry is called", async () => {
    mockedApiRequest.mockResolvedValue(productsResponse);

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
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

  it("refreshes products when refresh is called", async () => {
    mockedApiRequest
      .mockResolvedValueOnce(productsResponse)
      .mockResolvedValueOnce({
        ...productsResponse,
        items: [],
      });

    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useProducts("org-1", filters),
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
