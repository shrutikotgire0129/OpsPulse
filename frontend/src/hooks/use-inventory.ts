"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export type StockMovementType = "IN" | "OUT" | "ADJUSTMENT";

export type InventorySortField =
  | "name"
  | "sku"
  | "onHand"
  | "available"
  | "reorderLevel"
  | "updatedAt";

export interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  productStatus: string;
  currencyCode: string;
  categoryId: string | null;
  categoryName: string | null;
  onHand: string;
  reserved: string;
  available: string;
  reorderLevel: string;
  stockStatus: StockStatus;
  updatedAt: string;
}

export interface InventoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface InventoryResponse {
  items: InventoryItem[];
  pagination: InventoryPagination;
}

export interface InventoryFilters {
  page: number;
  limit: number;
  search: string;
  stockStatus: StockStatus | "";
  sortBy: InventorySortField;
  sortOrder: "asc" | "desc";
}

export interface InventoryProduct {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  status: string;
  price: string;
  cost: string | null;
  currencyCode: string;
  category: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryDetail {
  product: InventoryProduct;
  inventory: {
    id?: string;
    onHand: string;
    reserved: string;
    available: string;
    reorderLevel: string;
    movementCount: number;
    createdAt?: string;
    updatedAt: string;
  };
}

export interface StockMovement {
  id: string;
  organizationId: string;
  inventoryItemId: string;
  type: StockMovementType;
  quantity: string;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdById: string | null;
  createdAt: string;
  createdBy: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface StockMovementsResponse {
  product: {
    id: string;
    name: string;
    sku: string | null;
  };
  movements: StockMovement[];
  pagination: InventoryPagination;
}

export interface CreateStockAdjustmentInput {
  productId: string;
  type: StockMovementType;
  quantity: string;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
}

export interface StockAdjustmentResponse {
  product: {
    id: string;
    name: string;
    sku: string | null;
  };
  inventory: {
    id: string;
    onHand: string;
    reserved: string;
    reorderLevel: string;
    available: string;
    organizationId: string;
    productId: string;
    createdAt: string;
    updatedAt: string;
  };
  movement: StockMovement;
}

export interface InventoryError {
  message: string;
  code: string;
  status: number;
  details?: unknown;
}

type InventoryState =
  | { status: "loading" }
  | { status: "success"; data: InventoryResponse }
  | { status: "error"; error: InventoryError };

type MutationStatus = "idle" | "loading" | "success" | "error";

const DEFAULT_FILTERS: InventoryFilters = {
  page: 1,
  limit: 10,
  search: "",
  stockStatus: "",
  sortBy: "updatedAt",
  sortOrder: "desc",
};

function normalizeInventoryError(cause: unknown): InventoryError {
  if (cause instanceof ApiError) {
    return {
      message: cause.message,
      code: cause.code,
      status: cause.status,
      details: cause.details,
    };
  }

  return {
    message:
      cause instanceof Error ? cause.message : "An unexpected error occurred.",
    code: "UNKNOWN_ERROR",
    status: 0,
  };
}

export function useInventory(
  organizationId: string | null,
  filters: InventoryFilters,
) {
  const [retryCount, setRetryCount] = useState(0);
  const [mutationCount, setMutationCount] = useState(0);

  const [adjustmentStatus, setAdjustmentStatus] =
    useState<MutationStatus>("idle");
  const [adjustmentError, setAdjustmentError] = useState<InventoryError | null>(
    null,
  );

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const refresh = useCallback(() => {
    setMutationCount((count) => count + 1);
  }, []);

  const createAdjustment = useCallback(
    async (
      input: CreateStockAdjustmentInput,
    ): Promise<StockAdjustmentResponse> => {
      if (!organizationId) {
        throw new Error("Select an organization before adjusting inventory.");
      }

      setAdjustmentStatus("loading");
      setAdjustmentError(null);

      try {
        const result = await apiRequest<StockAdjustmentResponse>(
          "/api/v1/inventory/adjustments",
          {
            method: "POST",
            organizationId,
            body: input,
          },
        );

        setAdjustmentStatus("success");
        refresh();

        return result;
      } catch (cause: unknown) {
        setAdjustmentStatus("error");
        setAdjustmentError(normalizeInventoryError(cause));
        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const getInventoryDetail = useCallback(
    async (productId: string): Promise<InventoryDetail> => {
      if (!organizationId) {
        throw new Error(
          "Select an organization before viewing inventory details.",
        );
      }

      return apiRequest<InventoryDetail>(
        `/api/v1/inventory/${encodeURIComponent(productId)}`,
        { organizationId },
      );
    },
    [organizationId],
  );

  const getStockMovements = useCallback(
    async (
      productId: string,
      options: {
        page?: number;
        limit?: number;
        type?: StockMovementType | "";
        sortOrder?: "asc" | "desc";
      } = {},
    ): Promise<StockMovementsResponse> => {
      if (!organizationId) {
        throw new Error(
          "Select an organization before viewing stock movements.",
        );
      }

      const params = new URLSearchParams();

      params.set("page", String(options.page ?? 1));
      params.set("limit", String(options.limit ?? 10));
      params.set("sortOrder", options.sortOrder ?? "desc");

      if (options.type) {
        params.set("type", options.type);
      }

      return apiRequest<StockMovementsResponse>(
        `/api/v1/inventory/${encodeURIComponent(productId)}/movements?${params.toString()}`,
        { organizationId },
      );
    },
    [organizationId],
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
    result: InventoryState;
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

    if (normalizedFilters.stockStatus) {
      params.set("stockStatus", normalizedFilters.stockStatus);
    }

    apiRequest<InventoryResponse>(`/api/v1/inventory?${params.toString()}`, {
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
            error: normalizeInventoryError(cause),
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
    normalizedFilters.stockStatus,
    normalizedFilters.sortBy,
    normalizedFilters.sortOrder,
    requestKey,
  ]);

  const mutationState = {
    retry,
    refresh,
    createAdjustment,
    adjustmentStatus,
    adjustmentError,
    getInventoryDetail,
    getStockMovements,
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
