"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";
import {
  normalizePaymentError,
  useCreateRefund,
  type PaymentDetails,
} from "@/hooks/use-payments";

const MONEY_SCALE = BigInt("10000");

function toMoneyUnits(value: string): bigint {
  const normalized = value.trim();

  if (!/^\d{1,15}(\.\d{1,4})?$/.test(normalized)) {
    throw new Error("Invalid monetary value.");
  }

  const [whole, fraction = ""] = normalized.split(".");
  return BigInt(whole) * MONEY_SCALE + BigInt(fraction.padEnd(4, "0"));
}

function fromMoneyUnits(value: bigint): string {
  const whole = value / MONEY_SCALE;
  const fraction = (value % MONEY_SCALE).toString().padStart(4, "0");
  const trimmedFraction = fraction.replace(/0+$/, "");

  return trimmedFraction ? `${whole}.${trimmedFraction}` : whole.toString();
}

function formatCurrency(amount: string, currencyCode: string) {
  const value = Number(amount);

  if (!Number.isFinite(value)) return `${currencyCode} ${amount}`;

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 4,
    }).format(value);
  } catch {
    return `${currencyCode} ${amount}`;
  }
}

function newIdempotencyKey() {
  return `refund-${crypto.randomUUID()}`;
}

function getRefundableBalance(payment: PaymentDetails): bigint {
  const amount = toMoneyUnits(payment.amount);
  const refunded = toMoneyUnits(payment.refundedAmount);

  const reserved = payment.refunds
    .filter(
      (refund) =>
        refund.status === "PENDING" || refund.status === "PROCESSING",
    )
    .reduce((total, refund) => total + toMoneyUnits(refund.amount), BigInt("0"));

  const available = amount - refunded - reserved;
  return available > BigInt("0") ? available : BigInt("0");
}

export function CreateRefundDialog({
  organizationId,
  payment,
  onClose,
}: {
  organizationId: string;
  payment: PaymentDetails;
  onClose: () => void;
}) {
  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    onClose,
    canClose: true,
  });

  const mutation = useCreateRefund(organizationId, payment.id);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [createdRefund, setCreatedRefund] = useState<{
    id: string;
    status: string;
    amount: string;
  } | null>(null);

  const availableUnits = getRefundableBalance(payment);
  const availableAmount = fromMoneyUnits(availableUnits);
  const isSubmitting = mutation.isPending;

  function changeInput(update: () => void) {
    update();
    setIdempotencyKey(newIdempotencyKey());
    setValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    const normalizedAmount = amount.trim();

    if (!/^\d{1,15}(\.\d{1,4})?$/.test(normalizedAmount)) {
      setValidationError(
        "Enter a valid positive amount with no more than four decimal places.",
      );
      return;
    }

    let requestedUnits: bigint;

    try {
      requestedUnits = toMoneyUnits(normalizedAmount);
    } catch {
      setValidationError("Enter a valid refund amount.");
      return;
    }

    if (requestedUnits <= BigInt("0")) {
      setValidationError("Refund amount must be greater than zero.");
      return;
    }

    if (requestedUnits > availableUnits) {
      setValidationError(
        `The refund amount cannot exceed the available balance of ${formatCurrency(availableAmount, payment.currencyCode)}.`,
      );
      return;
    }

    const normalizedReason = reason.trim();

    if (normalizedReason.length > 1000) {
      setValidationError("The reason cannot exceed 1000 characters.");
      return;
    }

    try {
      const refund = await mutation.mutateAsync({
        amount: normalizedAmount,
        idempotencyKey,
        ...(normalizedReason ? { reason: normalizedReason } : {}),
      });

      setCreatedRefund({
        id: refund.id,
        status: refund.status,
        amount: refund.amount,
      });
    } catch (cause) {
      setValidationError(normalizePaymentError(cause).message);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-refund-title"
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7955C8]">
              Payment refund
            </p>
            <h2
              id="create-refund-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              Request refund
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close refund dialog"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </div>

        {createdRefund ? (
          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <CheckCircle2
                className="mt-0.5 shrink-0 text-amber-700"
                size={20}
              />
              <div>
                <h3 className="font-semibold text-amber-900">
                  Refund request created
                </h3>
                <p className="mt-1 text-sm leading-5 text-amber-800">
                  The refund request is recorded as {createdRefund.status}.
                  This does not mean the provider has processed the refund or
                  returned money to the customer.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Refund amount</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {formatCurrency(
                    createdRefund.amount,
                    payment.currencyCode,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Refund status</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {createdRefund.status}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Refund ID</dt>
                <dd className="mt-1 break-all text-xs text-slate-700">
                  {createdRefund.id}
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">
                  Payment amount
                </span>
                <span className="text-sm font-semibold text-slate-900">
                  {formatCurrency(payment.amount, payment.currencyCode)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">
                  Already refunded
                </span>
                <span className="text-sm font-medium text-slate-800">
                  {formatCurrency(
                    payment.refundedAmount,
                    payment.currencyCode,
                  )}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <span className="text-sm font-semibold text-slate-900">
                  Available to request
                </span>
                <span className="text-base font-bold text-[#7955C8]">
                  {formatCurrency(availableAmount, payment.currencyCode)}
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Pending and processing refund requests are deducted from this
                balance. The backend validates the current balance again when
                you submit.
              </p>
            </div>

            <div>
              <label
                htmlFor="refund-amount"
                className="text-sm font-medium text-slate-700"
              >
                Refund amount ({payment.currencyCode})
              </label>
              <input
                id="refund-amount"
                type="number"
                min="0.0001"
                max={availableAmount}
                step="0.0001"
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
                Maximum refundable amount:{" "}
                {formatCurrency(availableAmount, payment.currencyCode)}.
              </p>
            </div>

            <div>
              <label
                htmlFor="refund-reason"
                className="text-sm font-medium text-slate-700"
              >
                Reason (optional)
              </label>
              <textarea
                id="refund-reason"
                value={reason}
                onChange={(event) =>
                  changeInput(() => setReason(event.target.value))
                }
                maxLength={1000}
                rows={3}
                placeholder="Add a reason for this refund request"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {reason.length}/1000
              </p>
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

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              Submitting creates a refund request only. Provider-side refund
              execution and confirmation are not currently available.
            </div>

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
                  availableUnits <= BigInt("0") ||
                  payment.provider === null
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {isSubmitting ? "Submitting request..." : "Request refund"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
