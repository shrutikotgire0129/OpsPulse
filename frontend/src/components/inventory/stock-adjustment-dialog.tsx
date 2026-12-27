"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  X,
} from "lucide-react";

import type {
  CreateStockAdjustmentInput,
  InventoryItem,
  StockMovementType,
} from "@/hooks/use-inventory";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";

interface StockAdjustmentDialogProps {
  product: InventoryItem;
  onClose: () => void;
  onSubmit: (input: CreateStockAdjustmentInput) => Promise<void>;
}

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10";

const LABEL_CLASS = "mb-1.5 block text-xs font-medium text-slate-600";

const MOVEMENT_OPTIONS: {
  value: StockMovementType;
  label: string;
  description: string;
}[] = [
  {
    value: "IN",
    label: "Stock IN",
    description: "Receive additional stock.",
  },
  {
    value: "OUT",
    label: "Stock OUT",
    description: "Remove stock from inventory.",
  },
  {
    value: "ADJUSTMENT",
    label: "Adjustment",
    description: "Correct the recorded stock balance.",
  },
];

function formatQuantity(value: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return value;
  }

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 4,
  }).format(amount);
}

function validateQuantity(value: string, type: StockMovementType) {
  const normalized = value.trim();

  if (!normalized) {
    return "Enter a quantity.";
  }

  const pattern =
    type === "ADJUSTMENT"
      ? /^-?\d{1,15}(\.\d{1,4})?$/
      : /^\d{1,15}(\.\d{1,4})?$/;

  if (!pattern.test(normalized)) {
    return type === "ADJUSTMENT"
      ? "Enter a valid signed number with up to 4 decimal places."
      : "Enter a positive number with up to 4 decimal places.";
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount === 0) {
    return "Quantity must be greater than zero.";
  }

  return null;
}

function getSubmissionError(cause: unknown) {
  if (typeof cause === "object" && cause !== null && "code" in cause) {
    const code = String(cause.code);

    if (code === "INSUFFICIENT_STOCK") {
      return "This operation would make the stock balance negative.";
    }

    if (code === "INSUFFICIENT_AVAILABLE_STOCK") {
      return "The adjustment cannot reduce stock below the quantity already reserved for orders.";
    }

    if (code === "PRODUCT_NOT_FOUND") {
      return "This product could not be found in the selected organization.";
    }
  }

  return cause instanceof Error
    ? cause.message
    : "Unable to save the stock adjustment. Please try again.";
}

export function StockAdjustmentDialog({
  product,
  onClose,
  onSubmit,
}: StockAdjustmentDialogProps) {
  const [type, setType] = useState<StockMovementType>("IN");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [referenceType, setReferenceType] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useDialogAccessibility({
    onClose,
    canClose: !submitting,
  });

  const quantityError = quantity ? validateQuantity(quantity, type) : null;

  const parsedQuantity = Number(quantity);
  const currentOnHand = Number(product.onHand);
  const currentAvailable = Number(product.available);

  const projectedOnHand =
    type === "IN"
      ? currentOnHand + parsedQuantity
      : type === "OUT"
        ? currentOnHand - parsedQuantity
        : currentOnHand + parsedQuantity;

  const projectedAvailable =
    type === "IN"
      ? currentAvailable + parsedQuantity
      : type === "OUT"
        ? currentAvailable - parsedQuantity
        : currentAvailable + parsedQuantity;

  const projectedBalanceIsValid =
    !quantityError &&
    Number.isFinite(projectedOnHand) &&
    Number.isFinite(projectedAvailable) &&
    projectedOnHand >= 0 &&
    projectedAvailable >= 0;

  const balanceWarning =
    !quantityError &&
    Number.isFinite(parsedQuantity) &&
    parsedQuantity !== 0 &&
    !projectedBalanceIsValid
      ? "This adjustment would reduce stock below the reserved quantity or below zero."
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const validationError = validateQuantity(quantity, type);

    if (validationError) {
      setError(validationError);
      return;
    }

    if (!reason.trim() || reason.trim().length < 2) {
      setError("Enter a reason with at least 2 characters.");
      return;
    }

    if (reason.trim().length > 150) {
      setError("Reason cannot exceed 150 characters.");
      return;
    }

    if (referenceType.trim().length > 50) {
      setError("Reference type cannot exceed 50 characters.");
      return;
    }

    if (referenceId.trim().length > 100) {
      setError("Reference ID cannot exceed 100 characters.");
      return;
    }

    if (notes.trim().length > 5000) {
      setError("Notes cannot exceed 5,000 characters.");
      return;
    }

    if (balanceWarning) {
      setError(balanceWarning);
      return;
    }

    const input: CreateStockAdjustmentInput = {
      productId: product.id,
      type,
      quantity: quantity.trim(),
      reason: reason.trim(),
      ...(referenceType.trim() ? { referenceType: referenceType.trim() } : {}),
      ...(referenceId.trim() ? { referenceId: referenceId.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };

    setSubmitting(true);

    try {
      await onSubmit(input);
      onClose();
    } catch (cause: unknown) {
      setError(getSubmissionError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-adjustment-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#7955C8]">
              <Boxes className="h-4 w-4" />
              Inventory management
            </div>

            <h2
              id="stock-adjustment-title"
              className="mt-1 text-lg font-semibold text-slate-900"
            >
              Adjust stock
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Record a stock movement for {product.name}.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close stock adjustment"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {product.name}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  SKU: {product.sku ?? "Not assigned"}
                </p>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-xs text-slate-500">Current on hand</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                  {formatQuantity(product.onHand)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
              <div>
                <p className="text-xs text-slate-500">Reserved</p>
                <p className="mt-1 text-sm font-medium tabular-nums text-slate-700">
                  {formatQuantity(product.reserved)}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Available</p>
                <p className="mt-1 text-sm font-medium tabular-nums text-slate-700">
                  {formatQuantity(product.available)}
                </p>
              </div>
            </div>
          </div>

          <fieldset disabled={submitting}>
            <legend className={LABEL_CLASS}>Movement type</legend>

            <div className="grid grid-cols-3 gap-2">
              {MOVEMENT_OPTIONS.map((option) => {
                const selected = type === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setType(option.value);
                      setError(null);
                    }}
                    aria-pressed={selected}
                    className={`rounded-lg border p-3 text-left transition ${
                      selected
                        ? "border-[#7955C8] bg-[#F7F4FC] ring-2 ring-[#7955C8]/10"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      {option.value === "IN" ? (
                        <ArrowDownToLine className="h-4 w-4 text-emerald-600" />
                      ) : option.value === "OUT" ? (
                        <ArrowUpFromLine className="h-4 w-4 text-amber-600" />
                      ) : (
                        <Boxes className="h-4 w-4 text-[#7955C8]" />
                      )}
                      {option.label}
                    </span>

                    <span className="mt-1 block text-[11px] leading-4 text-slate-500">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="adjustment-quantity" className={LABEL_CLASS}>
              Quantity
            </label>

            <input
              id="adjustment-quantity"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                setError(null);
              }}
              placeholder={type === "ADJUSTMENT" ? "e.g. 5 or -2" : "e.g. 10"}
              disabled={submitting}
              aria-invalid={Boolean(quantityError && quantity.length > 0)}
              aria-describedby={[
                "adjustment-quantity-help",
                quantityError && quantity.length > 0 ? "adjustment-quantity-error" : null,
              ].filter(Boolean).join(" ")}
              className={INPUT_CLASS}
            />

            <p id="adjustment-quantity-help" className="mt-1.5 text-xs text-slate-400">
              {type === "ADJUSTMENT"
                ? "Use a positive value to increase stock or a negative value to decrease it."
                : "Enter a positive quantity. The movement type determines whether stock increases or decreases."}
            </p>

            {quantityError && quantity.length > 0 && (
              <p id="adjustment-quantity-error" className="mt-1 text-xs text-red-600">{quantityError}</p>
            )}
          </div>

          {quantity && !quantityError && Number.isFinite(parsedQuantity) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-500">Projected on-hand</span>
                <span className="font-semibold tabular-nums text-slate-800">
                  {formatQuantity(String(projectedOnHand))}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-500">Projected available</span>
                <span
                  className={`font-semibold tabular-nums ${
                    projectedBalanceIsValid ? "text-slate-800" : "text-red-600"
                  }`}
                >
                  {formatQuantity(String(projectedAvailable))}
                </span>
              </div>

              {balanceWarning && (
                <p className="mt-2 text-xs text-red-600">{balanceWarning}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="adjustment-reason" className={LABEL_CLASS}>
              Reason <span className="text-red-500">*</span>
            </label>

            <input
              id="adjustment-reason"
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="e.g. Supplier delivery, damaged goods"
              maxLength={150}
              disabled={submitting}
              required
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="adjustment-reference-type"
                className={LABEL_CLASS}
              >
                Reference type
              </label>

              <input
                id="adjustment-reference-type"
                type="text"
                value={referenceType}
                onChange={(event) => setReferenceType(event.target.value)}
                placeholder="e.g. Purchase order"
                maxLength={50}
                disabled={submitting}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="adjustment-reference-id" className={LABEL_CLASS}>
                Reference ID
              </label>

              <input
                id="adjustment-reference-id"
                type="text"
                value={referenceId}
                onChange={(event) => setReferenceId(event.target.value)}
                placeholder="e.g. PO-2026-001"
                maxLength={100}
                disabled={submitting}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="adjustment-notes" className={LABEL_CLASS}>
              Notes
            </label>

            <textarea
              id="adjustment-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Additional information about this stock movement..."
              rows={3}
              maxLength={5000}
              disabled={submitting}
              className="w-full resize-y rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {notes.length.toLocaleString()} / 5,000
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 rounded-lg border border-border bg-white px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting || !quantity || Boolean(quantityError)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-5 text-sm font-medium text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save adjustment"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
