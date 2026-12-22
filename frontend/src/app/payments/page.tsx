"use client";

import { useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  RefreshCw,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import { CreatePaymentDialog } from "@/components/payments/create-payment-dialog";
import { CreateRefundDialog } from "@/components/payments/create-refund-dialog";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";
import {
  DEFAULT_PAYMENT_FILTERS,
  normalizePaymentError,
  usePayment,
  usePayments,
  type PaymentDetails,
  type PaymentListItem,
  type PaymentMethod,
  type PaymentSortField,
  type PaymentStatus,
  type PaymentsFilters,
  type RefundStatus,
} from "@/hooks/use-payments";
import { useAuth } from "@/lib/auth-context";

const PAYMENT_STATUSES: PaymentStatus[] = [
  "PENDING",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
];

const PAYMENT_METHODS: PaymentMethod[] = [
  "CARD",
  "BANK_TRANSFER",
  "UPI",
  "NET_BANKING",
  "CASH",
  "WALLET",
  "OTHER",
];

const SORT_FIELDS: { value: PaymentSortField; label: string }[] = [
  { value: "createdAt", label: "Created date" },
  { value: "updatedAt", label: "Updated date" },
  { value: "amount", label: "Amount" },
  { value: "status", label: "Status" },
  { value: "paidAt", label: "Paid date" },
];

function formatCurrency(amount: string, currencyCode: string) {
  const value = Number(amount);

  if (!Number.isFinite(value)) return `${currencyCode} ${amount}`;

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currencyCode} ${value.toFixed(2)}`;
  }
}

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function paymentStatusClass(status: PaymentStatus | RefundStatus) {
  switch (status) {
    case "SUCCEEDED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200";
    case "PARTIALLY_REFUNDED":
      return "bg-amber-50 text-amber-700 ring-amber-200";
    case "REFUNDED":
      return "bg-orange-50 text-orange-700 ring-orange-200";
    case "FAILED":
    case "CANCELLED":
      return "bg-rose-50 text-rose-700 ring-rose-200";
    case "PROCESSING":
      return "bg-violet-50 text-violet-700 ring-violet-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

function StatusBadge({ status }: { status: PaymentStatus | RefundStatus }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${paymentStatusClass(status)}`}
    >
      {humanize(status)}
    </span>
  );
}

function PaymentDetailsDialog({
  organizationId,
  paymentId,
  onClose,
  canManagePayments,
  onRequestRefund,
}: {
  organizationId: string;
  paymentId: string;
  onClose: () => void;
  canManagePayments: boolean;
  onRequestRefund: (payment: PaymentDetails) => void;
}) {
  const dialogRef = useDialogAccessibility<HTMLDivElement>({ onClose });
  const query = usePayment(organizationId, paymentId);
  const payment = query.data;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-details-title"
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7955C8]">
              Payment record
            </p>
            <h2
              id="payment-details-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              Payment details
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment details"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={19} />
          </button>
        </div>

        {query.isLoading ? (
          <DataFetchState
            status="loading"
            variant="compact"
            loadingMessage="Loading payment details..."
            errorTitle=""
            errorMessage=""
            errorIcon={<AlertCircle size={20} />}
            onRetry={() => void query.refetch()}
          />
        ) : query.isError ? (
          <DataFetchState
            status="error"
            variant="compact"
            loadingMessage=""
            errorTitle="Unable to load payment"
            errorMessage={normalizePaymentError(query.error).message}
            errorCode={normalizePaymentError(query.error).code}
            errorIcon={<AlertCircle size={20} />}
            onRetry={() => void query.refetch()}
          />
        ) : payment ? (
          <PaymentDetailsContent
            payment={payment}
            canManagePayments={canManagePayments}
            onRequestRefund={onRequestRefund}
          />
        ) : null}
      </div>
    </div>
  );
}

function PaymentDetailsContent({
  payment,
  canManagePayments,
  onRequestRefund,
}: {
  payment: PaymentDetails;
  canManagePayments: boolean;
  onRequestRefund: (payment: PaymentDetails) => void;
}) {
  const detailRows = [
    ["Payment ID", payment.id],
    ["Order", payment.order.orderNumber],
    ["Order status", humanize(payment.order.status)],
    ["Payment method", humanize(payment.method)],
    ["Provider", payment.provider ?? "—"],
    ["Provider order status", humanize(payment.providerOrderStatus)],
    ["Provider order reference", payment.providerOrderReference ?? "—"],
    ["Provider payment reference", payment.providerReference ?? "—"],
    ["Provider order attempted", formatDate(payment.providerOrderAttemptedAt)],
    ["Created", formatDate(payment.createdAt)],
    ["Last updated", formatDate(payment.updatedAt)],
    ["Paid at", formatDate(payment.paidAt)],
    ["Failed at", formatDate(payment.failedAt)],
    ["Reservation expires", formatDate(payment.expiresAt)],
  ];

  return (
    <div className="space-y-6 p-5 sm:p-6">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">Payment amount</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {formatCurrency(payment.amount, payment.currencyCode)}
            </p>
          </div>
          <StatusBadge status={payment.status} />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Refunded amount</p>
            <p className="mt-1 text-sm font-semibold text-slate-800">
              {formatCurrency(payment.refundedAmount, payment.currencyCode)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Order total</p>
            <p className="mt-1 text-sm font-semibold text-slate-800">
              {formatCurrency(payment.order.grandTotal, payment.currencyCode)}
            </p>
          </div>
        </div>
      </div>

      {payment.failureReason && (
        <div
          role="status"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <p className="font-semibold">Payment failure reason</p>
          <p className="mt-1 break-words">{payment.failureReason}</p>
        </div>
      )}

      <section>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Payment information
        </h3>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          {detailRows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-slate-800">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {canManagePayments &&
        payment.provider !== null &&
        (payment.status === "SUCCEEDED" ||
          payment.status === "PARTIALLY_REFUNDED") && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onRequestRefund(payment)}
              className="inline-flex h-10 items-center rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] focus:outline-none focus:ring-2 focus:ring-[#7955C8]/30 focus:ring-offset-2"
            >
              Request refund
            </button>
          </div>
        )}

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Refund history
          </h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {payment.refunds.length}{" "}
            {payment.refunds.length === 1 ? "record" : "records"}
          </span>
        </div>

        {payment.refunds.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            No refund requests have been recorded for this payment.
          </p>
        ) : (
          <div className="space-y-3">
            {payment.refunds.map((refund) => (
              <div
                key={refund.id}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(refund.amount, payment.currencyCode)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Requested {formatDate(refund.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={refund.status} />
                </div>
                <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-500">Provider</dt>
                    <dd className="mt-1 text-slate-800">
                      {refund.provider ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Provider reference</dt>
                    <dd className="mt-1 break-all text-slate-800">
                      {refund.providerReference ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Processed at</dt>
                    <dd className="mt-1 text-slate-800">
                      {formatDate(refund.processedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Reason</dt>
                    <dd className="mt-1 break-words text-slate-800">
                      {refund.reason ?? "—"}
                    </dd>
                  </div>
                </dl>
                {refund.failureReason && (
                  <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                    {refund.failureReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="rounded-lg bg-violet-50 p-3 text-xs leading-5 text-violet-800">
        Payment and refund statuses reflect the records currently reported by
        the backend. A pending or processing request does not mean that a
        payment or refund has completed.
      </p>
    </div>
  );
}

function PaymentsPageContent() {
  const { selectedOrganization, status: authStatus } = useAuth();
  const [filters, setFilters] = useState<PaymentsFilters>(
    DEFAULT_PAYMENT_FILTERS,
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
    null,
  );
  const [isCreatePaymentOpen, setIsCreatePaymentOpen] = useState(false);
  const [selectedRefundPayment, setSelectedRefundPayment] =
    useState<PaymentDetails | null>(null);

  const organizationId = selectedOrganization?.id ?? null;
  const role = selectedOrganization?.role;
  const canManagePayments = role === "OWNER" || role === "ADMIN";
  const canReadPayments =
    role === "OWNER" ||
    role === "ADMIN" ||
    role === "MANAGER" ||
    role === "ANALYST";

  const query = usePayments(organizationId, filters);
  const payments = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  function updateFilter<K extends keyof PaymentsFilters>(
    key: K,
    value: PaymentsFilters[K],
  ) {
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: key === "page" ? (value as number) : 1,
    }));
  }

  if (authStatus === "loading") {
    return (
      <AppShell>
        <DataFetchState
          status="loading"
          variant="standard"
          loadingMessage="Loading your organization..."
          errorTitle=""
          errorMessage=""
          errorIcon={<AlertCircle size={20} />}
          onRetry={() => window.location.reload()}
        />
      </AppShell>
    );
  }

  if (!selectedOrganization) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h1 className="font-semibold text-amber-900">
              No organization selected
            </h1>
            <p className="mt-1 text-sm text-amber-800">
              Select an organization to view its payment records.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!canReadPayments) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl p-6">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
            <h1 className="font-semibold text-rose-900">Access restricted</h1>
            <p className="mt-1 text-sm text-rose-800">
              Your role does not have permission to view payment records in
              this organization.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Management / Payments
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Payments
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Review payment attempts, provider references, and refund history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canManagePayments && (
              <button
                type="button"
                onClick={() => setIsCreatePaymentOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] focus:outline-none focus:ring-2 focus:ring-[#7955C8]/30 focus:ring-offset-2"
              >
                <CreditCard size={16} />
                Create payment
              </button>
            )}
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              <CreditCard size={16} className="text-[#7955C8]" />
              <span>{selectedOrganization.name}</span>
            </div>
          </div>
        </div>

        <section
          aria-label="Payment filters"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Filters</h2>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_PAYMENT_FILTERS)}
              className="text-xs font-semibold text-[#7955C8] transition hover:text-[#6247AA]"
            >
              Reset filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <label className="text-xs font-medium text-slate-600">
              Order ID
              <input
                value={filters.orderId}
                onChange={(event) => updateFilter("orderId", event.target.value)}
                placeholder="Filter by order ID"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              />
            </label>

            <label className="text-xs font-medium text-slate-600">
              Payment status
              <select
                value={filters.status}
                onChange={(event) =>
                  updateFilter("status", event.target.value as PaymentStatus | "")
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              >
                <option value="">All statuses</option>
                {PAYMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {humanize(status)}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600">
              Payment method
              <select
                value={filters.method}
                onChange={(event) =>
                  updateFilter("method", event.target.value as PaymentMethod | "")
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              >
                <option value="">All methods</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {humanize(method)}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600">
              Provider
              <input
                value={filters.provider}
                onChange={(event) => updateFilter("provider", event.target.value)}
                placeholder="e.g. razorpay"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              />
            </label>

            <label className="text-xs font-medium text-slate-600">
              Sort by
              <select
                value={filters.sortBy}
                onChange={(event) =>
                  updateFilter("sortBy", event.target.value as PaymentSortField)
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              >
                {SORT_FIELDS.map((field) => (
                  <option key={field.value} value={field.value}>
                    {field.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-600">
              Sort direction
              <select
                value={filters.sortOrder}
                onChange={(event) =>
                  updateFilter("sortOrder", event.target.value as "asc" | "desc")
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              >
                <option value="desc">Newest / highest first</option>
                <option value="asc">Oldest / lowest first</option>
              </select>
            </label>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-semibold text-slate-900">Payment directory</h2>
              <p className="mt-1 text-xs text-slate-500">
                {pagination
                  ? `${pagination.total} payment records`
                  : "Organization payment records"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={query.isFetching ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          {query.isLoading ? (
            <DataFetchState
              status="loading"
              variant="standard"
              loadingMessage="Loading payments..."
              errorTitle=""
              errorMessage=""
              errorIcon={<AlertCircle size={20} />}
              onRetry={() => void query.refetch()}
            />
          ) : query.isError ? (
            <DataFetchState
              status="error"
              variant="standard"
              loadingMessage=""
              errorTitle="Unable to load payments"
              errorMessage={normalizePaymentError(query.error).message}
              errorCode={normalizePaymentError(query.error).code}
              errorIcon={<AlertCircle size={22} />}
              onRetry={() => void query.refetch()}
            />
          ) : payments.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-violet-50 text-[#7955C8]">
                <CreditCard size={22} />
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">
                No payments found
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                No payment records match the current filters. Try changing or
                resetting your filters.
              </p>
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_PAYMENT_FILTERS)}
                className="mt-4 text-sm font-semibold text-[#7955C8] hover:text-[#6247AA]"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">Payment / Order</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Amount</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Method</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Provider</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Refunds</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Created</th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment: PaymentListItem) => (
                      <tr
                        key={payment.id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {payment.order.orderNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {payment.id}
                          </p>
                        </td>
                        <td className="px-5 py-4 font-semibold tabular-nums text-slate-900">
                          {formatCurrency(payment.amount, payment.currencyCode)}
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {humanize(payment.method)}
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {payment.provider ?? "—"}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={payment.status} />
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {payment._count.refunds}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-slate-600">
                          {formatDate(payment.createdAt)}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedPaymentId(payment.id)}
                            aria-label={`View payment for order ${payment.order.orderNumber}`}
                            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#7955C8]/25 px-3 text-xs font-semibold text-[#7955C8] transition hover:bg-violet-50 hover:text-[#6247AA]"
                          >
                            <Eye size={14} />
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>
                    Page {pagination?.page ?? filters.page} of{" "}
                    {pagination?.totalPages ?? 1}
                  </span>
                  <label className="flex items-center gap-2">
                    Rows
                    <select
                      value={filters.limit}
                      onChange={(event) =>
                        updateFilter("limit", Number(event.target.value))
                      }
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#7955C8]"
                    >
                      {[10, 20, 50, 100].map((limit) => (
                        <option key={limit} value={limit}>
                          {limit}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    disabled={!pagination?.hasPreviousPage || query.isFetching}
                    onClick={() => updateFilter("page", filters.page - 1)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!pagination?.hasNextPage || query.isFetching}
                    onClick={() => updateFilter("page", filters.page + 1)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {isCreatePaymentOpen && organizationId && selectedOrganization && (
        <CreatePaymentDialog
          organizationId={organizationId}
          currencyCode={selectedOrganization.currencyCode}
          onClose={() => setIsCreatePaymentOpen(false)}
          onCreated={() => void query.refetch()}
        />
      )}

      {selectedPaymentId && organizationId && (
        <PaymentDetailsDialog
          organizationId={organizationId}
          paymentId={selectedPaymentId}
          onClose={() => setSelectedPaymentId(null)}
          canManagePayments={canManagePayments}
          onRequestRefund={setSelectedRefundPayment}
        />
      )}

      {selectedRefundPayment && organizationId && (
        <CreateRefundDialog
          organizationId={organizationId}
          payment={selectedRefundPayment}
          onClose={() => setSelectedRefundPayment(null)}
        />
      )}
    </AppShell>
  );
}

export default function PaymentsPage() {
  return <PaymentsPageContent />;
}


