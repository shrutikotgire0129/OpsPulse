"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, apiRequest } from "@/lib/api";

export type PaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export type RefundStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export type ProviderOrderStatus =
  | "NOT_STARTED"
  | "CREATING"
  | "CREATED"
  | "UNKNOWN"
  | "FAILED";

export type PaymentMethod =
  | "CARD"
  | "BANK_TRANSFER"
  | "UPI"
  | "NET_BANKING"
  | "CASH"
  | "WALLET"
  | "OTHER";

export type CreatePaymentMethod =
  | "CARD"
  | "BANK_TRANSFER"
  | "UPI"
  | "NET_BANKING"
  | "WALLET";

export type PaymentSortField =
  | "amount"
  | "status"
  | "createdAt"
  | "updatedAt"
  | "paidAt";

export interface PaymentOrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  currencyCode: string;
}

export interface PaymentOrderDetails extends PaymentOrderSummary {
  grandTotal: string;
}

export interface PaymentRefund {
  id: string;
  organizationId: string;
  paymentId: string;
  status: RefundStatus;
  amount: string;
  provider: string | null;
  providerReference: string | null;
  idempotencyKey: string;
  requestFingerprint: string | null;
  reason: string | null;
  failureReason: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  organizationId: string;
  orderId: string;
  status: PaymentStatus;
  method: PaymentMethod;
  provider: string | null;
  providerOrderReference: string | null;
  providerOrderStatus: ProviderOrderStatus;
  providerOrderAttemptedAt: string | null;
  providerReference: string | null;
  idempotencyKey: string | null;
  requestFingerprint: string | null;
  amount: string;
  refundedAmount: string;
  currencyCode: string;
  paidAt: string | null;
  failedAt: string | null;
  expiresAt: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentListItem extends Payment {
  order: PaymentOrderSummary;
  _count: {
    refunds: number;
  };
}

export interface PaymentDetails extends Payment {
  order: PaymentOrderDetails;
  refunds: PaymentRefund[];
}

export interface PaymentPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaymentsResponse {
  items: PaymentListItem[];
  pagination: PaymentPagination;
}

export interface PaymentsFilters {
  page: number;
  limit: number;
  orderId: string;
  status: PaymentStatus | "";
  method: PaymentMethod | "";
  provider: string;
  sortBy: PaymentSortField;
  sortOrder: "asc" | "desc";
}

export interface CreatePaymentInput {
  orderId: string;
  amount: string;
  method: CreatePaymentMethod;
  provider: string;
  idempotencyKey: string;
}

export interface CreateRefundInput {
  amount: string;
  idempotencyKey: string;
  reason?: string;
}

export interface PaymentError {
  message: string;
  code: string;
  status: number;
  details?: unknown;
}

export const DEFAULT_PAYMENT_FILTERS: PaymentsFilters = {
  page: 1,
  limit: 20,
  orderId: "",
  status: "",
  method: "",
  provider: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

export const paymentKeys = {
  all: ["payments"] as const,
  lists: () => [...paymentKeys.all, "list"] as const,
  list: (organizationId: string, filters: PaymentsFilters) =>
    [...paymentKeys.lists(), organizationId, filters] as const,
  details: () => [...paymentKeys.all, "detail"] as const,
  detail: (organizationId: string, paymentId: string) =>
    [...paymentKeys.details(), organizationId, paymentId] as const,
  refund: (organizationId: string, paymentId: string, refundId: string) =>
    [
      ...paymentKeys.all,
      "refund",
      organizationId,
      paymentId,
      refundId,
    ] as const,
};

function normalizePaymentError(cause: unknown): PaymentError {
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

function shouldRetry(failureCount: number, error: Error): boolean {
  if (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403)
  ) {
    return false;
  }

  return failureCount < 1;
}

function buildPaymentQuery(filters: PaymentsFilters): string {
  const params = new URLSearchParams();

  params.set("page", String(filters.page));
  params.set("limit", String(filters.limit));
  params.set("sortBy", filters.sortBy);
  params.set("sortOrder", filters.sortOrder);

  if (filters.orderId) params.set("orderId", filters.orderId);
  if (filters.status) params.set("status", filters.status);
  if (filters.method) params.set("method", filters.method);
  if (filters.provider.trim()) {
    params.set("provider", filters.provider.trim());
  }

  return params.toString();
}

export function usePayments(
  organizationId: string | null,
  filters: PaymentsFilters,
) {
  const normalizedFilters = {
    ...DEFAULT_PAYMENT_FILTERS,
    ...filters,
  };

  return useQuery({
    queryKey: organizationId
      ? paymentKeys.list(organizationId, normalizedFilters)
      : [...paymentKeys.lists(), null, normalizedFilters],
    queryFn: ({ signal }) => {
      if (!organizationId) {
        throw new Error("Select an organization before viewing payments.");
      }

      return apiRequest<PaymentsResponse>(
        `/api/v1/payments?${buildPaymentQuery(normalizedFilters)}`,
        { organizationId, signal },
      );
    },
    enabled: Boolean(organizationId),
    retry: shouldRetry,
  });
}

export function usePayment(
  organizationId: string | null,
  paymentId: string | null,
) {
  return useQuery({
    queryKey:
      organizationId && paymentId
        ? paymentKeys.detail(organizationId, paymentId)
        : [...paymentKeys.details(), organizationId, paymentId],
    queryFn: () => {
      if (!organizationId || !paymentId) {
        throw new Error("Organization and payment are required.");
      }

      return apiRequest<PaymentDetails>(
        `/api/v1/payments/${encodeURIComponent(paymentId)}`,
        { organizationId },
      );
    },
    enabled: Boolean(organizationId && paymentId),
    retry: shouldRetry,
  });
}

export function useRefund(
  organizationId: string | null,
  paymentId: string | null,
  refundId: string | null,
) {
  return useQuery({
    queryKey:
      organizationId && paymentId && refundId
        ? paymentKeys.refund(organizationId, paymentId, refundId)
        : [...paymentKeys.all, "refund", organizationId, paymentId, refundId],
    queryFn: () => {
      if (!organizationId || !paymentId || !refundId) {
        throw new Error("Organization, payment, and refund are required.");
      }

      return apiRequest<PaymentRefund>(
        `/api/v1/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}`,
        { organizationId },
      );
    },
    enabled: Boolean(organizationId && paymentId && refundId),
    retry: shouldRetry,
  });
}

export function useCreatePayment(organizationId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePaymentInput) => {
      if (!organizationId) {
        throw new Error("Select an organization before creating a payment.");
      }

      return apiRequest<PaymentDetails>("/api/v1/payments", {
        method: "POST",
        organizationId,
        body: input,
      });
    },
    onSuccess: async () => {
      if (!organizationId) return;

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: paymentKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: ["orders", organizationId],
        }),
      ]);
    },
  });
}

export function useCreateRefund(
  organizationId: string | null,
  paymentId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRefundInput) => {
      if (!organizationId) {
        throw new Error("Select an organization before requesting a refund.");
      }

      return apiRequest<PaymentRefund>(
        `/api/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
        {
          method: "POST",
          organizationId,
          body: input,
        },
      );
    },
    onSuccess: async () => {
      if (!organizationId) return;

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: paymentKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: paymentKeys.detail(organizationId, paymentId),
        }),
      ]);
    },
  });
}

export { normalizePaymentError };
