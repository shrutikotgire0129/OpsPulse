"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Boxes,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Package,
  RefreshCw,
  X,
} from "lucide-react";

import {
  type InventoryDetail,
  type StockMovement,
  type StockMovementType,
  type StockMovementsResponse,
} from "@/hooks/use-inventory";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";

type MovementOptions = {
  page?: number;
  limit?: number;
  type?: StockMovementType | "";
  sortOrder?: "asc" | "desc";
};

type Props = {
  productId: string;
  getInventoryDetail: (productId: string) => Promise<InventoryDetail>;
  getStockMovements: (
    productId: string,
    options?: MovementOptions,
  ) => Promise<StockMovementsResponse>;
  onClose: () => void;
};

type DetailState =
  | { status: "loading" }
  | { status: "success"; data: InventoryDetail }
  | { status: "error"; message: string };

type MovementState =
  | { status: "loading" }
  | { status: "success"; data: StockMovementsResponse }
  | { status: "error"; message: string };

const MOVEMENT_STYLES: Record<StockMovementType, string> = {
  IN: "bg-emerald-50 text-emerald-700",
  OUT: "bg-red-50 text-red-700",
  ADJUSTMENT: "bg-amber-50 text-amber-700",
};

function formatQuantity(value: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return value;

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 4,
  }).format(amount);
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getErrorMessage(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : "An unexpected error occurred.";
}

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-slate-900">
        {formatQuantity(value)}
      </p>
      <p className="mt-1 text-xs text-slate-400">{description}</p>
    </div>
  );
}

export function InventoryDetailDialog({
  productId,
  getInventoryDetail,
  getStockMovements,
  onClose,
}: Props) {
  const [detail, setDetail] = useState<DetailState>({
    status: "loading",
  });

  const [movements, setMovements] = useState<MovementState>({
    status: "loading",
  });

  const [movementType, setMovementType] = useState<StockMovementType | "">("");

  const [movementPage, setMovementPage] = useState(1);

  const dialogRef = useDialogAccessibility({
    onClose,
  });

  useEffect(() => {
    let active = true;

    getInventoryDetail(productId)
      .then((data) => {
        if (active) {
          setDetail({ status: "success", data });
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setDetail({
            status: "error",
            message: getErrorMessage(cause),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [productId, getInventoryDetail]);

  useEffect(() => {
    let active = true;

    getStockMovements(productId, {
      page: movementPage,
      limit: 10,
      type: movementType,
      sortOrder: "desc",
    })
      .then((data) => {
        if (active) {
          setMovements({ status: "success", data });
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setMovements({
            status: "error",
            message: getErrorMessage(cause),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [productId, movementPage, movementType, getStockMovements]);

  function handleMovementTypeChange(value: StockMovementType | "") {
    setMovementType(value);
    setMovementPage(1);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inventory-detail-title"
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F1ECFA] text-[#7955C8]">
              <Boxes className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <h2
                id="inventory-detail-title"
                className="text-lg font-semibold text-slate-900"
              >
                Inventory details
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Stock overview and movement history
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory details"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-6">
          {/* Detail loading */}
          {detail.status === "loading" && (
            <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw className="h-5 w-5 animate-spin text-[#7955C8]" />
              Loading product details...
            </div>
          )}

          {/* Detail error */}
          {detail.status === "error" && (
            <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-semibold text-red-800">
                  Unable to load product details
                </p>
                <p className="mt-1 text-sm text-red-700">{detail.message}</p>
              </div>
            </div>
          )}

          {/* Detail success */}
          {detail.status === "success" && (
            <>
              <section>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="break-words text-xl font-semibold text-slate-900">
                      {detail.data.product.name}
                    </h3>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>SKU: {detail.data.product.sku ?? "—"}</span>
                      <span>Barcode: {detail.data.product.barcode ?? "—"}</span>
                      <span>
                        Category:{" "}
                        {detail.data.product.category?.name ?? "Uncategorized"}
                      </span>
                    </div>
                  </div>

                  <span className="inline-flex w-fit rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    {detail.data.product.status}
                  </span>
                </div>

                {detail.data.product.description && (
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    {detail.data.product.description}
                  </p>
                )}
              </section>

              {/* Stock summary */}
              <section className="mt-6">
                <div className="mb-3 flex items-center gap-2">
                  <Package className="h-4 w-4 text-[#7955C8]" />
                  <h3 className="text-sm font-semibold text-slate-800">
                    Stock summary
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <SummaryCard
                    label="On hand"
                    value={detail.data.inventory.onHand}
                    description="Physical stock"
                  />

                  <SummaryCard
                    label="Reserved"
                    value={detail.data.inventory.reserved}
                    description="Allocated stock"
                  />

                  <SummaryCard
                    label="Available"
                    value={detail.data.inventory.available}
                    description="Ready to sell"
                  />

                  <SummaryCard
                    label="Reorder level"
                    value={detail.data.inventory.reorderLevel}
                    description="Stock threshold"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  <span>
                    <span className="font-medium text-slate-700">
                      {detail.data.inventory.movementCount}
                    </span>{" "}
                    total movements
                  </span>

                  <span>
                    <span className="font-medium text-slate-700">
                      {detail.data.product.currencyCode}
                    </span>{" "}
                    product currency
                  </span>

                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Updated {formatDate(detail.data.inventory.updatedAt)}
                  </span>
                </div>
              </section>
            </>
          )}

          {/* Movement history */}
          <section className="mt-7">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Stock movement history
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Auditable record of stock changes
                </p>
              </div>

              <select
                value={movementType}
                onChange={(event) =>
                  handleMovementTypeChange(
                    event.target.value as StockMovementType | "",
                  )
                }
                aria-label="Filter movement type"
                className="h-9 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] sm:w-44"
              >
                <option value="">All movement types</option>
                <option value="IN">Stock in</option>
                <option value="OUT">Stock out</option>
                <option value="ADJUSTMENT">Adjustments</option>
              </select>
            </div>

            {movements.status === "loading" && (
              <div className="flex min-h-36 items-center justify-center gap-3 text-sm text-slate-500">
                <RefreshCw className="h-5 w-5 animate-spin text-[#7955C8]" />
                Loading movement history...
              </div>
            )}

            {movements.status === "error" && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="text-sm font-semibold text-red-800">
                    Unable to load movement history
                  </p>
                  <p className="mt-1 text-sm text-red-700">
                    {movements.message}
                  </p>
                </div>
              </div>
            )}

            {movements.status === "success" && (
              <>
                {movements.data.movements.length === 0 ? (
                  <div className="flex min-h-36 flex-col items-center justify-center text-center">
                    <Boxes className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      No stock movements yet
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Stock changes will appear here when recorded.
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left">
                      <thead>
                        <tr className="border-b border-slate-100">
                          <th className="px-3 py-3 text-xs font-semibold text-slate-500">
                            Type
                          </th>
                          <th className="px-3 py-3 text-right text-xs font-semibold text-slate-500">
                            Quantity
                          </th>
                          <th className="px-3 py-3 text-xs font-semibold text-slate-500">
                            Reason
                          </th>
                          <th className="px-3 py-3 text-xs font-semibold text-slate-500">
                            Reference
                          </th>
                          <th className="px-3 py-3 text-xs font-semibold text-slate-500">
                            Date
                          </th>
                          <th className="px-3 py-3 text-xs font-semibold text-slate-500">
                            Created by
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {movements.data.movements.map(
                          (movement: StockMovement) => (
                            <tr key={movement.id}>
                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                                    MOVEMENT_STYLES[movement.type]
                                  }`}
                                >
                                  {movement.type}
                                </span>
                              </td>

                              <td
                                className={`px-3 py-3 text-right text-sm font-semibold tabular-nums ${
                                  movement.quantity.startsWith("-")
                                    ? "text-red-600"
                                    : "text-emerald-700"
                                }`}
                              >
                                {movement.quantity.startsWith("-") ? "" : "+"}
                                {formatQuantity(movement.quantity)}
                              </td>

                              <td className="max-w-[180px] px-3 py-3 text-sm text-slate-700">
                                <p className="truncate">{movement.reason}</p>
                                {movement.notes && (
                                  <p className="mt-0.5 truncate text-xs text-slate-400">
                                    {movement.notes}
                                  </p>
                                )}
                              </td>

                              <td className="px-3 py-3 text-sm text-slate-500">
                                {movement.referenceId ?? "—"}
                              </td>

                              <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                                {formatDate(movement.createdAt)}
                              </td>

                              <td className="px-3 py-3 text-sm text-slate-500">
                                {movement.createdBy?.name ?? "System"}
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {movements.data.pagination.totalPages > 1 && (
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                    <p className="text-xs text-slate-500">
                      Page {movements.data.pagination.page} of{" "}
                      {movements.data.pagination.totalPages}
                    </p>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Previous movement page"
                        disabled={movementPage <= 1}
                        onClick={() => setMovementPage((page) => page - 1)}
                        className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        aria-label="Next movement page"
                        disabled={
                          movementPage >= movements.data.pagination.totalPages
                        }
                        onClick={() => setMovementPage((page) => page + 1)}
                        className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-100 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-border bg-white px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  );
}
