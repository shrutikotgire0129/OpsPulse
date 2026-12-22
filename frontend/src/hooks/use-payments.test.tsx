import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest } from "@/lib/api";

import {
  DEFAULT_PAYMENT_FILTERS,
  normalizePaymentError,
  paymentKeys,
  useCreatePayment,
  useCreateRefund,
  usePayment,
  usePayments,
  useRefund,
  type PaymentDetails,
  type PaymentRefund,
  type PaymentsResponse,
} from "./use-payments";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

const paymentDetails = {
  id: "payment_123",
  organizationId: "org_123",
  orderId: "order_123",
  status: "PENDING",
  method: "UPI",
  provider: "razorpay",
  providerOrderReference: "order_provider_123",
  providerOrderStatus: "CREATED",
  providerOrderAttemptedAt: null,
  providerReference: null,
  idempotencyKey: "payment-key-123",
  requestFingerprint: null,
  amount: "1250.00",
  refundedAmount: "0.00",
  currencyCode: "INR",
  paidAt: null,
  failedAt: null,
  expiresAt: null,
  failureReason: null,
  createdAt: "2026-12-22T10:00:00.000Z",
  updatedAt: "2026-12-22T10:00:00.000Z",
  order: {
    id: "order_123",
    orderNumber: "ORD-001",
    status: "CONFIRMED",
    currencyCode: "INR",
    grandTotal: "1250.00",
  },
  refunds: [],
} satisfies PaymentDetails;

const refundDetails = {
  id: "refund_123",
  organizationId: "org_123",
  paymentId: "payment_123",
  status: "PENDING",
  amount: "250.00",
  provider: "razorpay",
  providerReference: null,
  idempotencyKey: "refund-key-123",
  requestFingerprint: null,
  reason: "Customer request",
  failureReason: null,
  processedAt: null,
  createdAt: "2026-12-22T10:05:00.000Z",
  updatedAt: "2026-12-22T10:05:00.000Z",
} satisfies PaymentRefund;

const paymentsResponse = {
  items: [
    {
      ...paymentDetails,
      order: {
        id: "order_123",
        orderNumber: "ORD-001",
        status: "CONFIRMED",
        currencyCode: "INR",
      },
      _count: {
        refunds: 0,
      },
    },
  ],
  pagination: {
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
} satisfies PaymentsResponse;

describe("payment hooks", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = createQueryClient();
    mockedApiRequest.mockReset();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  describe("usePayments", () => {
    it("does not fetch payments without an organization", () => {
      const { result } = renderHook(
        () => usePayments(null, DEFAULT_PAYMENT_FILTERS),
        { wrapper: createWrapper(queryClient) },
      );

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });

    it("fetches organization-scoped payments with normalized filters", async () => {
      mockedApiRequest.mockResolvedValueOnce(paymentsResponse);

      const filters = {
        ...DEFAULT_PAYMENT_FILTERS,
        page: 2,
        limit: 10,
        orderId: "order_123",
        status: "PENDING" as const,
        method: "UPI" as const,
        provider: " razorpay ",
        sortBy: "amount" as const,
        sortOrder: "asc" as const,
      };

      const { result } = renderHook(() => usePayments("org_123", filters), {
        wrapper: createWrapper(queryClient),
      });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual(paymentsResponse);
      expect(mockedApiRequest).toHaveBeenCalledTimes(1);

      const [requestUrl, options] = mockedApiRequest.mock.calls[0];

      expect(requestUrl).toContain("/api/v1/payments?");
      expect(requestUrl).toContain("page=2");
      expect(requestUrl).toContain("limit=10");
      expect(requestUrl).toContain("orderId=order_123");
      expect(requestUrl).toContain("status=PENDING");
      expect(requestUrl).toContain("method=UPI");
      expect(requestUrl).toContain("provider=razorpay");
      expect(requestUrl).toContain("sortBy=amount");
      expect(requestUrl).toContain("sortOrder=asc");
      expect(options).toEqual(
        expect.objectContaining({
          organizationId: "org_123",
        }),
      );
    });
  });

  describe("usePayment", () => {
    it("does not fetch when the organization or payment ID is missing", () => {
      const { result } = renderHook(() => usePayment("org_123", null), {
        wrapper: createWrapper(queryClient),
      });

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });

    it("fetches payment details for the selected organization", async () => {
      mockedApiRequest.mockResolvedValueOnce(paymentDetails);

      const { result } = renderHook(
        () => usePayment("org_123", "payment_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual(paymentDetails);
      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/payments/payment_123",
        expect.objectContaining({
          organizationId: "org_123",
        }),
      );
    });

    it("encodes payment IDs in request URLs", async () => {
      mockedApiRequest.mockResolvedValueOnce(paymentDetails);

      const { result } = renderHook(
        () => usePayment("org_123", "payment/123"),
        { wrapper: createWrapper(queryClient) },
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/payments/payment%2F123",
        expect.any(Object),
      );
    });
  });

  describe("useRefund", () => {
    it("does not fetch when any required identifier is missing", () => {
      const { result } = renderHook(
        () => useRefund("org_123", "payment_123", null),
        { wrapper: createWrapper(queryClient) },
      );

      expect(result.current.fetchStatus).toBe("idle");
      expect(mockedApiRequest).not.toHaveBeenCalled();
    });

    it("fetches organization-scoped refund details", async () => {
      mockedApiRequest.mockResolvedValueOnce(refundDetails);

      const { result } = renderHook(
        () => useRefund("org_123", "payment_123", "refund_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual(refundDetails);
      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/payments/payment_123/refunds/refund_123",
        expect.objectContaining({
          organizationId: "org_123",
        }),
      );
    });
  });

  describe("useCreatePayment", () => {
    it("creates a payment and invalidates payment lists and organization orders", async () => {
      mockedApiRequest.mockResolvedValueOnce(paymentDetails);

      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

      const { result } = renderHook(() => useCreatePayment("org_123"), {
        wrapper: createWrapper(queryClient),
      });

      const input = {
        orderId: "order_123",
        amount: "1250.00",
        method: "UPI" as const,
        provider: "razorpay",
        idempotencyKey: "payment-key-123",
      };

      await result.current.mutateAsync(input);

      expect(mockedApiRequest).toHaveBeenCalledWith("/api/v1/payments", {
        method: "POST",
        organizationId: "org_123",
        body: input,
      });

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: paymentKeys.lists(),
      });

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["orders", "org_123"],
      });
    });

    it("rejects payment creation without an organization", async () => {
      const { result } = renderHook(() => useCreatePayment(null), {
        wrapper: createWrapper(queryClient),
      });

      await expect(
        result.current.mutateAsync({
          orderId: "order_123",
          amount: "1250.00",
          method: "UPI",
          provider: "razorpay",
          idempotencyKey: "payment-key-123",
        }),
      ).rejects.toThrow("Select an organization before creating a payment.");

      expect(mockedApiRequest).not.toHaveBeenCalled();
    });
  });

  describe("useCreateRefund", () => {
    it("creates a refund request and invalidates payment data", async () => {
      mockedApiRequest.mockResolvedValueOnce(refundDetails);

      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

      const { result } = renderHook(
        () => useCreateRefund("org_123", "payment_123"),
        { wrapper: createWrapper(queryClient) },
      );

      const input = {
        amount: "250.00",
        idempotencyKey: "refund-key-123",
        reason: "Customer request",
      };

      await result.current.mutateAsync(input);

      expect(mockedApiRequest).toHaveBeenCalledWith(
        "/api/v1/payments/payment_123/refunds",
        {
          method: "POST",
          organizationId: "org_123",
          body: input,
        },
      );

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: paymentKeys.lists(),
      });

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: paymentKeys.detail("org_123", "payment_123"),
      });
    });

    it("rejects refund requests without an organization", async () => {
      const { result } = renderHook(
        () => useCreateRefund(null, "payment_123"),
        { wrapper: createWrapper(queryClient) },
      );

      await expect(
        result.current.mutateAsync({
          amount: "250.00",
          idempotencyKey: "refund-key-123",
        }),
      ).rejects.toThrow("Select an organization before requesting a refund.");

      expect(mockedApiRequest).not.toHaveBeenCalled();
    });
  });

  describe("normalizePaymentError", () => {
    it("normalizes API errors while preserving structured details", () => {
      const details = {
        fieldErrors: {
          amount: ["Amount exceeds refundable balance."],
        },
      };

      const error = new ApiError(
        422,
        "VALIDATION_ERROR",
        "Payment validation failed.",
        details,
        "request_123",
      );

      expect(normalizePaymentError(error)).toEqual({
        message: "Payment validation failed.",
        code: "VALIDATION_ERROR",
        status: 422,
        details,
      });
    });

    it("normalizes ordinary errors", () => {
      expect(normalizePaymentError(new Error("Network unavailable."))).toEqual({
        message: "Network unavailable.",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    });

    it("normalizes non-error values", () => {
      expect(normalizePaymentError("unexpected")).toEqual({
        message: "An unexpected error occurred.",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    });
  });
});
