"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

export interface Category {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  parent: {
    id: string;
    name: string;
    slug: string;
  } | null;
  _count: {
    children: number;
    products: number;
  };
}

export interface CategoriesResponse {
  items: Category[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

interface CategoriesError {
  message: string;
  code: string;
  status: number;
}

type CategoriesState =
  | { status: "loading" }
  | { status: "success"; data: CategoriesResponse }
  | { status: "error"; error: CategoriesError };

export function useCategories(organizationId: string | null) {
  const [retryCount, setRetryCount] = useState(0);

  const [state, setState] = useState<{
    requestKey: string;
    result: CategoriesState;
  } | null>(null);

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const requestKey = `${organizationId ?? ""}:${retryCount}`;

  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let active = true;

    const params = new URLSearchParams({
      page: "1",
      limit: "100",
    });

    apiRequest<CategoriesResponse>(`/api/v1/categories?${params.toString()}`, {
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

        const error =
          cause instanceof ApiError
            ? {
                message: cause.message,
                code: cause.code,
                status: cause.status,
              }
            : {
                message:
                  cause instanceof Error
                    ? cause.message
                    : "Unable to load categories.",
                code: "UNKNOWN_ERROR",
                status: 0,
              };

        setState({
          requestKey,
          result: {
            status: "error",
            error,
          },
        });
      });

    return () => {
      active = false;
    };
  }, [organizationId, requestKey]);

  if (!organizationId) {
    return {
      status: "loading",
      retry,
    } as const;
  }

  if (!state || state.requestKey !== requestKey) {
    return {
      status: "loading",
      retry,
    } as const;
  }

  return {
    ...state.result,
    retry,
  };
}
