"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

export type CustomerStatus = "ACTIVE" | "ARCHIVED";

export type CustomerSortField =
  | "firstName"
  | "lastName"
  | "company"
  | "createdAt"
  | "updatedAt";

export interface Customer {
  id: string;
  organizationId: string;
  firstName: string;
  lastName: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  status: CustomerStatus;
  createdAt: string;
  updatedAt: string;
  _count: {
    addresses: number;
    orders: number;
  };
}

export interface CustomerPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface CustomersResponse {
  items: Customer[];
  pagination: CustomerPagination;
}

export interface CustomersFilters {
  page: number;
  limit: number;
  search: string;
  status: CustomerStatus | "";
  sortBy: CustomerSortField;
  sortOrder: "asc" | "desc";
}

export interface CreateCustomerInput {
  firstName: string;
  lastName: string;
  company?: string;
  email?: string;
  phone?: string;
  notes?: string;
  status?: CustomerStatus;
}

export interface UpdateCustomerInput {
  firstName?: string;
  lastName?: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
  status?: CustomerStatus;
}

export interface CustomersError {
  message: string;
  code: string;
  status: number;
  details?: unknown;
}

type CustomersState =
  | { status: "loading" }
  | { status: "success"; data: CustomersResponse }
  | { status: "error"; error: CustomersError };

type MutationStatus = "idle" | "loading" | "success" | "error";

const DEFAULT_FILTERS: CustomersFilters = {
  page: 1,
  limit: 10,
  search: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

function normalizeCustomersError(cause: unknown): CustomersError {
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

export function useCustomers(
  organizationId: string | null,
  filters: CustomersFilters,
) {
  const [retryCount, setRetryCount] = useState(0);
  const [mutationCount, setMutationCount] = useState(0);

  const [createStatus, setCreateStatus] = useState<MutationStatus>("idle");
  const [createError, setCreateError] = useState<CustomersError | null>(null);

  const [updateStatus, setUpdateStatus] = useState<MutationStatus>("idle");
  const [updateError, setUpdateError] = useState<CustomersError | null>(null);

  const [deleteStatus, setDeleteStatus] = useState<MutationStatus>("idle");
  const [deleteError, setDeleteError] = useState<CustomersError | null>(null);

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const refresh = useCallback(() => {
    setMutationCount((count) => count + 1);
  }, []);

  const create = useCallback(
    async (input: CreateCustomerInput): Promise<Customer> => {
      if (!organizationId) {
        throw new Error("Select an organization before creating a customer.");
      }

      setCreateStatus("loading");
      setCreateError(null);

      try {
        const customer = await apiRequest<Customer>("/api/v1/customers", {
          method: "POST",
          organizationId,
          body: input,
        });

        setCreateStatus("success");
        refresh();

        return customer;
      } catch (cause: unknown) {
        setCreateStatus("error");
        setCreateError(normalizeCustomersError(cause));
        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const update = useCallback(
    async (
      customerId: string,
      input: UpdateCustomerInput,
    ): Promise<Customer> => {
      if (!organizationId) {
        throw new Error("Select an organization before updating a customer.");
      }

      setUpdateStatus("loading");
      setUpdateError(null);

      try {
        const customer = await apiRequest<Customer>(
          `/api/v1/customers/${encodeURIComponent(customerId)}`,
          {
            method: "PATCH",
            organizationId,
            body: input,
          },
        );

        setUpdateStatus("success");
        refresh();

        return customer;
      } catch (cause: unknown) {
        setUpdateStatus("error");
        setUpdateError(normalizeCustomersError(cause));
        throw cause;
      }
    },
    [organizationId, refresh],
  );

  const archive = useCallback(
    async (customerId: string): Promise<Customer> => {
      return update(customerId, { status: "ARCHIVED" });
    },
    [update],
  );

  const restore = useCallback(
    async (customerId: string): Promise<Customer> => {
      return update(customerId, { status: "ACTIVE" });
    },
    [update],
  );

  const remove = useCallback(
    async (customerId: string): Promise<{ id: string; deleted: boolean }> => {
      if (!organizationId) {
        throw new Error("Select an organization before deleting a customer.");
      }

      setDeleteStatus("loading");
      setDeleteError(null);

      try {
        const result = await apiRequest<{
          id: string;
          deleted: boolean;
        }>(`/api/v1/customers/${encodeURIComponent(customerId)}`, {
          method: "DELETE",
          organizationId,
        });

        setDeleteStatus("success");
        refresh();

        return result;
      } catch (cause: unknown) {
        setDeleteStatus("error");
        setDeleteError(normalizeCustomersError(cause));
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
    result: CustomersState;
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

    if (normalizedFilters.status) {
      params.set("status", normalizedFilters.status);
    }

    apiRequest<CustomersResponse>(`/api/v1/customers?${params.toString()}`, {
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
            error: normalizeCustomersError(cause),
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
    restore,
    remove,
    deleteStatus,
    deleteError,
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
