"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";
import {
  normalizePaymentError,
  useCreatePayment,
  type CreatePaymentMethod,
} from "@/hooks/use-payments";
import { useOrders, type OrderStatus } from "@/hooks/use-orders";

const ELIGIBLE_STATUSES: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
];

const ORDER_FILTERS = ELIGIBLE_STATUSES.map((status) => ({
  page: 1,
  limit: 100,
  search: "",
  customerId: "",
  status,
  sortBy: "createdAt" as const,
  sortOrder: "desc" as const,
}));

function newIdempotencyKey() {
  return `payment-${crypto.randomUUID()}`;
}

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

export function CreatePaymentDialog({
  organizationId,
  currencyCode,
  onClose,
  onCreated,
}: {
  organizationId: string;
  currencyCode: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    onClose,
    canClose: true,
  });

  const pendingOrders = useOrders(organizationId, ORDER_FILTERS[0]);
  const confirmedOrders = useOrders(organizationId, ORDER_FILTERS[1]);
  const processingOrders = useOrders(organizationId, ORDER_FILTERS[2]);
  const shippedOrders = useOrders(organizationId, ORDER_FILTERS[3]);
  const deliveredOrders = useOrders(organizationId, ORDER_FILTERS[4]);

  const orderQueries = [
    pendingOrders,
    confirmedOrders,
    processingOrders,
    shippedOrders,
    deliveredOrders,
  ];

  const mutation = useCreatePayment(organizationId);

  const [orderId, setOrderId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CreatePaymentMethod>("UPI");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [createdPayment, setCreatedPayment] = useState<{
    id: string;
    status: string;
    orderNumber: string;
    amount: string;
    currencyCode: string;
  } | null>(null);

  const loadingOrders = orderQueries.some(
    (query) => query.status === "loading",
  );
  const orderError = orderQueries.find((query) => query.status === "error");
  const eligibleOrders = orderQueries.flatMap((query) =>
    query.status === "success"
      ? query.data.items.filter((order) =>
          ELIGIBLE_STATUSES.includes(order.status),
        )
      : [],
  );

  const hasMoreOrders = orderQueries.some(
    (query) =>
      query.status === "success" && query.data.pagination.hasNextPage,
  );

  const selectedOrder = eligibleOrders.find((order) => order.id === orderId);

  function changeInput(
    update: () => void,
  ) {
    update();
    setIdempotencyKey(newIdempotencyKey());
    setValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!selectedOrder) {
      setValidationError("Select an eligible order.");
      return;
    }

    const normalizedAmount = amount.trim();

    if (!/^\d{1,15}(\.\d{1,2})?$/.test(normalizedAmount)) {
      setValidationError(
        "Enter a valid positive amount with no more than two decimal places.",
      );
      return;
    }

    if (!Number.isFinite(Number(normalizedAmount)) || Number(normalizedAmount) <= 0) {
      setValidationError("Payment amount must be greater than zero.");
      return;
    }

    try {
      const payment = await mutation.mutateAsync({
        orderId: selectedOrder.id,
        amount: normalizedAmount,
        method,
        provider: "razorpay",
        idempotencyKey,
      });

      setCreatedPayment({
        id: payment.id,
        status: payment.status,
        orderNumber: payment.order.orderNumber,
        amount: payment.amount,
        currencyCode: payment.currencyCode,
      });
      onCreated();
    } catch (cause) {
      setValidationError(normalizePaymentError(cause).message);
    }
  }

  const isSubmitting = mutation.isPending;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-payment-title"
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7955C8]">
              Payments
            </p>
            <h2
              id="create-payment-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              Create payment
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close create payment dialog"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </div>

        {createdPayment ? (
          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <CheckCircle2 className="mt-0.5 shrink-0 text-amber-700" size={20} />
              <div>
                <h3 className="font-semibold text-amber-900">
                  Payment request created
                </h3>
                <p className="mt-1 text-sm leading-5 text-amber-800">
                  The payment record was created. This does not mean that the
                  customer has paid or that the payment has been captured.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Order</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {createdPayment.orderNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Amount</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {formatCurrency(
                    createdPayment.amount,
                    createdPayment.currencyCode,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Payment status</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {createdPayment.status}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Payment ID</dt>
                <dd className="mt-1 break-all text-xs text-slate-700">
                  {createdPayment.id}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA]"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
            <div>
              <label
                htmlFor="payment-order"
                className="text-sm font-medium text-slate-700"
              >
                Eligible order
              </label>
              {loadingOrders ? (
                <div className="mt-2 flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-500">
                  <LoaderCircle size={16} className="animate-spin" />
                  Loading eligible orders...
                </div>
              ) : orderError ? (
                <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {orderError.error.message}
                </div>
              ) : (
                <select
                  id="payment-order"
                  value={orderId}
                  onChange={(event) =>
                    changeInput(() => setOrderId(event.target.value))
                  }
                  required
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
                >
                  <option value="">Select an order</option>
                  {eligibleOrders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.orderNumber} — {formatCurrency(
                        order.grandTotal,
                        order.currencyCode,
                      )} ({order.status})
                    </option>
                  ))}
                </select>
              )}
              {!loadingOrders && !orderError && eligibleOrders.length === 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  No eligible orders were found.
                </p>
              )}
              {hasMoreOrders && (
                <p className="mt-2 text-xs text-amber-700">
                  The order selector currently shows the first 100 orders for
                  one or more eligible statuses. Additional orders may exist.
                </p>
              )}
            </div>

            {selectedOrder && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Selected order total</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {formatCurrency(
                    selectedOrder.grandTotal,
                    selectedOrder.currencyCode,
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  The backend validates the actual payable balance, including
                  captured payments and active payment reservations.
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="payment-amount"
                className="text-sm font-medium text-slate-700"
              >
                Payment amount ({currencyCode})
              </label>
              <input
                id="payment-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) =>
                  changeInput(() => setAmount(event.target.value))
                }
                required
                placeholder="0.00"
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              />
              <p className="mt-1 text-xs text-slate-500">
                Razorpay currently accepts INR payments with up to two decimal
                places. The backend validates the payable balance.
              </p>
            </div>

            <div>
              <label
                htmlFor="payment-method"
                className="text-sm font-medium text-slate-700"
              >
                Payment method
              </label>
              <select
                id="payment-method"
                value={method}
                onChange={(event) =>
                  changeInput(() =>
                    setMethod(event.target.value as CreatePaymentMethod),
                  )
                }
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              >
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="NET_BANKING">Net banking</option>
                <option value="WALLET">Wallet</option>
              </select>
            </div>

            {validationError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  loadingOrders ||
                  Boolean(orderError) ||
                  eligibleOrders.length === 0
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {isSubmitting ? "Creating request..." : "Create payment"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}


