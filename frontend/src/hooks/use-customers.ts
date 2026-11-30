"use client";

import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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

  const query = useQuery({
    queryKey: [
      "customers",
      organizationId,
      normalizedFilters.page,
      normalizedFilters.limit,
      normalizedFilters.search.trim(),
      normalizedFilters.status,
      normalizedFilters.sortBy,
      normalizedFilters.sortOrder,
      retryCount,
      mutationCount,
    ],
    queryFn: async ({ signal }): Promise<CustomersResponse> => {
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

      return apiRequest<CustomersResponse>(
        `/api/v1/customers?${params.toString()}`,
        {
          organizationId: organizationId!,
          signal,
        },
      );
    },
    enabled: Boolean(organizationId),
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        return false;
      }

      return failureCount < 1;
    },
  });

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

  if (!organizationId || query.isPending) {
    return {
      status: "loading",
      ...mutationState,
    } as const;
  }

  if (query.isError) {
    return {
      status: "error",
      error: normalizeCustomersError(query.error),
      ...mutationState,
    } as const;
  }

  return {
    status: "success",
    data: query.data,
    ...mutationState,
  } as const;
}
