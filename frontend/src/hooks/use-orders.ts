"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

export type OrderStatus =
  | "DRAFT"
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";

export type OrderSortField =
  | "orderNumber"
  | "status"
  | "grandTotal"
  | "createdAt"
  | "updatedAt"
  | "placedAt";

export interface OrderCustomer {
  id: string;
  firstName: string;
  lastName: string;
  company: string | null;
  email: string | null;
  phone?: string | null;
}

export interface OrderItem {
  id: string;
  orderId?: string;
  productId?: string;
  lineNumber: number;
  productName: string;
  sku: string | null;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface Order {
  id: string;
  organizationId: string;
  orderNumber: string;
  status: OrderStatus;
  currencyCode: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  shippingTotal: string;
  grandTotal: string;
  channel: string | null;
  notes: string | null;
  customerId: string | null;
  customer: OrderCustomer | null;
  billingAddress?: OrderAddress | null;
  shippingAddress?: OrderAddress | null;
  placedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items?: OrderItem[];
  _count?: {
    items: number;
    payments: number;
  };
}

export interface OrderAddress {
  recipientName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode: string;
  countryCode: string;
}

export interface OrderPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface OrdersResponse {
  items: Order[];
  pagination: OrderPagination;
}

export interface OrdersFilters {
  page: number;
  limit: number;
  search: string;
  customerId: string;
  status: OrderStatus | "";
  sortBy: OrderSortField;
  sortOrder: "asc" | "desc";
}

export interface CreateOrderItemInput {
  productId: string;
  quantity: string;
  discountAmount?: string;
  taxAmount?: string;
}

export interface CreateOrderInput {
  customerId?: string;
  items: CreateOrderItemInput[];
  shippingTotal?: string;
  billingAddress?: OrderAddress;
  shippingAddress?: OrderAddress;
  channel?: string;
  notes?: string;
}

export interface OrdersError {
  message: string;
  code: string;
  status: number;
  details?: unknown;
}

type OrdersState =
  | { status: "loading" }
  | { status: "success"; data: OrdersResponse }
  | { status: "error"; error: OrdersError };

type MutationStatus = "idle" | "loading" | "success" | "error";

const DEFAULT_FILTERS: OrdersFilters = {
  page: 1,
  limit: 10,
  search: "",
  customerId: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

function normalizeOrdersError(cause: unknown): OrdersError {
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

export function useOrders(
  organizationId: string | null,
  filters: OrdersFilters,
) {
  const [retryCount, setRetryCount] = useState(0);
  const [mutationCount, setMutationCount] = useState(0);

  const [createStatus, setCreateStatus] = useState<MutationStatus>("idle");
  const [createError, setCreateError] = useState<OrdersError | null>(null);

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const refresh = useCallback(() => {
    setMutationCount((count) => count + 1);
  }, []);

  const create = useCallback(
    async (input: CreateOrderInput): Promise<Order> => {
      if (!organizationId) {
        throw new Error("Select an organization before creating an order.");
      }

      setCreateStatus("loading");
      setCreateError(null);

      try {
        const order = await apiRequest<Order>("/api/v1/orders", {
          method: "POST",
          organizationId,
          body: input,
        });

        setCreateStatus("success");
        refresh();

        return order;
      } catch (cause: unknown) {
        setCreateStatus("error");
        setCreateError(normalizeOrdersError(cause));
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
    result: OrdersState;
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

    if (normalizedFilters.customerId) {
      params.set("customerId", normalizedFilters.customerId);
    }

    if (normalizedFilters.status) {
      params.set("status", normalizedFilters.status);
    }

    apiRequest<OrdersResponse>(`/api/v1/orders?${params.toString()}`, {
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
            error: normalizeOrdersError(cause),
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
    normalizedFilters.customerId,
    normalizedFilters.status,
    normalizedFilters.sortBy,
    normalizedFilters.sortOrder,
    requestKey,
  ]);

  const getOrder = useCallback(
    async (orderId: string): Promise<Order> => {
      if (!organizationId) {
        throw new Error("Select an organization before viewing an order.");
      }

      return apiRequest<Order>(
        `/api/v1/orders/${encodeURIComponent(orderId)}`,
        { organizationId },
      );
    },
    [organizationId],
  );

  const mutationState = {
    retry,
    refresh,
    create,
    createStatus,
    createError,
    getOrder,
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
