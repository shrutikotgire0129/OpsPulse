"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export type ProductSortField = "name" | "price" | "createdAt" | "updatedAt";

export interface Product {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  price: string;
  cost: string | null;
  currencyCode: string;
  status: ProductStatus;
  categoryId: string | null;
  createdAt: string;
  updatedAt: string;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
  _count: {
    orderItems: number;
  };
}

export interface ProductPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ProductsResponse {
  items: Product[];
  pagination: ProductPagination;
}

export interface ProductsFilters {
  page: number;
  limit: number;
  search: string;
  categoryId: string;
  status: ProductStatus | "";
  sortBy: ProductSortField;
  sortOrder: "asc" | "desc";
}

export interface CreateProductInput {
  name: string;
  price: string;
  description?: string;
  sku?: string;
  barcode?: string;
  cost?: string;
  status?: ProductStatus;
  categoryId?: string;
}

export interface UpdateProductInput {
  name?: string;
  price?: string;
  description?: string | null;
  sku?: string | null;
  barcode?: string | null;
  cost?: string | null;
  status?: ProductStatus;
  categoryId?: string | null;
}

export interface ProductsError {
  message: string;
  code: string;
  status: number;
}

type ProductsState =
  | { status: "loading" }
  | { status: "success"; data: ProductsResponse }
  | { status: "error"; error: ProductsError };

type MutationStatus = "idle" | "loading" | "success" | "error";

const DEFAULT_FILTERS: ProductsFilters = {
  page: 1,
  limit: 10,
  search: "",
  categoryId: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

function normalizeProductsError(cause: unknown): ProductsError {
  if (cause instanceof ApiError) {
    return {
      message: cause.message,
      code: cause.code,
      status: cause.status,
    };
  }

  return {
    message:
      cause instanceof Error ? cause.message : "An unexpected error occurred.",
    code: "UNKNOWN_ERROR",
    status: 0,
  };
}

export function useProducts(
  organizationId: string | null,
  filters: ProductsFilters,
) {
  const [retryCount, setRetryCount] = useState(0);
  const [mutationCount, setMutationCount] = useState(0);

  const [createStatus, setCreateStatus] = useState<MutationStatus>("idle");
  const [createError, setCreateError] = useState<ProductsError | null>(null);

  const [updateStatus, setUpdateStatus] = useState<MutationStatus>("idle");
  const [updateError, setUpdateError] = useState<ProductsError | null>(null);

  const [archiveStatus, setArchiveStatus] = useState<MutationStatus>("idle");
  const [archiveError, setArchiveError] = useState<ProductsError | null>(null);

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const refresh = useCallback(() => {
    setMutationCount((count) => count + 1);
  }, []);

  const create = useCallback(
    async (input: CreateProductInput): Promise<Product> => {
      if (!organizationId) {
        throw new Error("Select an organization before creating a product.");
      }

      setCreateStatus("loading");
      setCreateError(null);

      try {
        const product = await apiRequest<Product>("/api/v1/products", {
          method: "POST",
          organizationId,
          body: input,
        });

        setCreateStatus("success");
        refresh();

        return product;
      } catch (cause: unknown) {
        const error = normalizeProductsError(cause);

        setCreateStatus("error");
        setCreateError(error);

        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const update = useCallback(
    async (productId: string, input: UpdateProductInput): Promise<Product> => {
      if (!organizationId) {
        throw new Error("Select an organization before updating a product.");
      }

      setUpdateStatus("loading");
      setUpdateError(null);

      try {
        const product = await apiRequest<Product>(
          `/api/v1/products/${encodeURIComponent(productId)}`,
          {
            method: "PATCH",
            organizationId,
            body: input,
          },
        );

        setUpdateStatus("success");
        refresh();

        return product;
      } catch (cause: unknown) {
        const error = normalizeProductsError(cause);

        setUpdateStatus("error");
        setUpdateError(error);

        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const archive = useCallback(
    async (productId: string): Promise<Product> => {
      if (!organizationId) {
        throw new Error("Select an organization before archiving a product.");
      }

      setArchiveStatus("loading");
      setArchiveError(null);

      try {
        const product = await apiRequest<Product>(
          `/api/v1/products/${encodeURIComponent(productId)}`,
          {
            method: "PATCH",
            organizationId,
            body: {
              status: "ARCHIVED",
            },
          },
        );

        setArchiveStatus("success");
        refresh();

        return product;
      } catch (cause: unknown) {
        const error = normalizeProductsError(cause);

        setArchiveStatus("error");
        setArchiveError(error);

        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const normalizedFilters = {
    ...DEFAULT_FILTERS,
    ...filters,
  };

  const requestKey = JSON.stringify({
    organizationId,
    ...normalizedFilters,
    retryCount,
    mutationCount,
  });

  const [state, setState] = useState<{
    requestKey: string;
    result: ProductsState;
  } | null>(null);

  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let active = true;

    const params = new URLSearchParams();

    params.set("page", String(normalizedFilters.page));
    params.set("limit", String(normalizedFilters.limit));
    params.set("sortBy", normalizedFilters.sortBy);
    params.set("sortOrder", normalizedFilters.sortOrder);

    if (normalizedFilters.search.trim()) {
      params.set("search", normalizedFilters.search.trim());
    }

    if (normalizedFilters.categoryId) {
      params.set("categoryId", normalizedFilters.categoryId);
    }

    if (normalizedFilters.status) {
      params.set("status", normalizedFilters.status);
    }

    apiRequest<ProductsResponse>(`/api/v1/products?${params.toString()}`, {
      organizationId,
    })
      .then((data) => {
        if (!active) return;

        setState({
          requestKey,
          result: {
            status: "success",
            data,
          },
        });
      })
      .catch((cause: unknown) => {
        if (!active) return;

        setState({
          requestKey,
          result: {
            status: "error",
            error: normalizeProductsError(cause),
          },
        });
      });

    return () => {
      active = false;
    };
  }, [
    organizationId,
    normalizedFilters.page,
    normalizedFilters.limit,
    normalizedFilters.search,
    normalizedFilters.categoryId,
    normalizedFilters.status,
    normalizedFilters.sortBy,
    normalizedFilters.sortOrder,
    requestKey,
  ]);

  const mutationState = {
    retry,
    refresh,
    create,
    createStatus,
    createError,
    update,
    updateStatus,
    updateError,
    archive,
    archiveStatus,
    archiveError,
  };

  if (!organizationId) {
    return {
      status: "loading",
      ...mutationState,
    } as const;
  }

  if (!state || state.requestKey !== requestKey) {
    return {
      status: "loading",
      ...mutationState,
    } as const;
  }

  return {
    ...state.result,
    ...mutationState,
  };
}
