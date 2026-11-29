"use client";

import { useState, type FormEvent } from "react";
import {
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Package,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/lib/auth-context";
import {
  useInventory,
  type InventoryFilters,
  type InventoryItem,
  type InventorySortField,
  type StockStatus,
} from "@/hooks/use-inventory";
import { InventoryDetailDialog } from "@/components/inventory/inventory-detail-dialog";
import { StockAdjustmentDialog } from "@/components/inventory/stock-adjustment-dialog";

const INITIAL_FILTERS: InventoryFilters = {
  page: 1,
  limit: 10,
  search: "",
  stockStatus: "",
  sortBy: "updatedAt",
  sortOrder: "desc",
};

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10";

const STOCK_STATUS_STYLES: Record<StockStatus, string> = {
  IN_STOCK: "bg-emerald-50 text-emerald-700",
  LOW_STOCK: "bg-amber-50 text-amber-700",
  OUT_OF_STOCK: "bg-red-50 text-red-700",
};

const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  OUT_OF_STOCK: "Out of stock",
};

function formatQuantity(value: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return value;
  }

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 4,
  }).format(amount);
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function InventoryPage() {
  const { selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;

  const [filters, setFilters] = useState<InventoryFilters>(INITIAL_FILTERS);

  const [searchInput, setSearchInput] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );
  const [adjustmentProduct, setAdjustmentProduct] =
    useState<InventoryItem | null>(null);

  const inventory = useInventory(organizationId, filters);

  const canManageInventory =
    selectedOrganization?.role === "OWNER" ||
    selectedOrganization?.role === "ADMIN" ||
    selectedOrganization?.role === "MANAGER";

  function updateFilter<K extends keyof InventoryFilters>(
    key: K,
    value: InventoryFilters[K],
  ) {
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: 1,
    }));
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFilters((current) => ({
      ...current,
      search: searchInput.trim(),
      page: 1,
    }));
  }

  function clearFilters() {
    setSearchInput("");
    setFilters(INITIAL_FILTERS);
  }

  function handleSortChange(value: string) {
    const [sortBy, sortOrder] = value.split(":");

    setFilters((current) => ({
      ...current,
      sortBy: sortBy as InventorySortField,
      sortOrder: sortOrder as "asc" | "desc",
      page: 1,
    }));
  }

  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;

  const hasActiveFilters = filters.search !== "" || filters.stockStatus !== "";

  return (
    <AppShell>
      <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
        {/* Page heading */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Boxes className="h-4 w-4" />
              <span>Commerce</span>
              <span>/</span>
              <span className="text-slate-700">Inventory</span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
              Inventory
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Monitor stock levels, availability and reorder requirements across
              your product catalogue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!canManageInventory && (
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500">
                Read-only access
              </span>
            )}

            <button
              type="button"
              onClick={inventory.refresh}
              disabled={inventory.status === "loading"}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  inventory.status === "loading" ? "animate-spin" : ""
                }`}
              />
              Refresh
            </button>
          </div>
        </section>

        {/* Inventory table and filters */}
        <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <div className="flex flex-col gap-4">
              <form
                onSubmit={handleSearch}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search by product name, SKU or barcode..."
                    aria-label="Search inventory"
                    className={`${INPUT_CLASS} pl-10`}
                  />
                </div>

                <button
                  type="submit"
                  className="h-10 rounded-lg bg-[#7955C8] px-5 text-sm font-medium text-white transition hover:bg-[#6247AA]"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters
                </div>

                <label className="flex flex-1 flex-col gap-1 sm:max-w-[190px]">
                  <span className="text-xs text-slate-500">Stock status</span>

                  <select
                    value={filters.stockStatus}
                    onChange={(event) =>
                      updateFilter(
                        "stockStatus",
                        event.target.value as StockStatus | "",
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">All stock statuses</option>
                    <option value="IN_STOCK">In stock</option>
                    <option value="LOW_STOCK">Low stock</option>
                    <option value="OUT_OF_STOCK">Out of stock</option>
                  </select>
                </label>

                <label className="flex flex-1 flex-col gap-1 sm:max-w-[210px]">
                  <span className="text-xs text-slate-500">Sort by</span>

                  <div className="relative">
                    <select
                      value={sortValue}
                      onChange={(event) => handleSortChange(event.target.value)}
                      className={`${INPUT_CLASS} appearance-none pr-9`}
                    >
                      <option value="updatedAt:desc">Recently updated</option>
                      <option value="updatedAt:asc">Oldest updated</option>
                      <option value="name:asc">Product name A–Z</option>
                      <option value="name:desc">Product name Z–A</option>
                      <option value="sku:asc">SKU A–Z</option>
                      <option value="sku:desc">SKU Z–A</option>
                      <option value="onHand:asc">
                        On-hand quantity: low to high
                      </option>
                      <option value="onHand:desc">
                        On-hand quantity: high to low
                      </option>
                      <option value="available:asc">
                        Available: low to high
                      </option>
                      <option value="available:desc">
                        Available: high to low
                      </option>
                      <option value="reorderLevel:asc">
                        Reorder level: low to high
                      </option>
                      <option value="reorderLevel:desc">
                        Reorder level: high to low
                      </option>
                    </select>

                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                </label>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-10 items-center justify-center gap-1.5 self-end rounded-lg px-3 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X className="h-4 w-4" />
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Loading */}
          {inventory.status === "loading" && (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3">
              <RefreshCw className="h-6 w-6 animate-spin text-[#7955C8]" />
              <p className="text-sm text-slate-500">Loading inventory...</p>
            </div>
          )}

          {/* Error */}
          {inventory.status === "error" && (
            <div className="flex min-h-[320px] flex-col items-center justify-center px-5 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Boxes className="h-5 w-5" />
              </div>

              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Unable to load inventory
              </h2>

              <p className="mt-1 max-w-md text-sm text-slate-500">
                {inventory.error.message}
              </p>

              <button
                type="button"
                onClick={inventory.retry}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-medium text-white transition hover:bg-[#6247AA]"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            </div>
          )}

          {/* Success */}
          {inventory.status === "success" && (
            <>
              {inventory.data.items.length === 0 ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center px-5 text-center">
                  <div className="flex size-12 items-center justify-center rounded-full bg-[#F1ECFA] text-[#7955C8]">
                    <Package className="h-5 w-5" />
                  </div>

                  <h2 className="mt-4 text-base font-semibold text-slate-900">
                    {hasActiveFilters
                      ? "No matching inventory found"
                      : "No products in your catalogue"}
                  </h2>

                  <p className="mt-1 max-w-md text-sm text-slate-500">
                    {hasActiveFilters
                      ? "Try changing your search or stock status filters."
                      : "Add products to your catalogue to start monitoring inventory."}
                  </p>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 text-sm font-medium text-[#7955C8] hover:text-[#6247AA]"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <p className="text-sm text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {inventory.data.pagination.total.toLocaleString()}
                      </span>{" "}
                      products in catalogue
                    </p>

                    <p className="text-xs text-slate-400">
                      Showing{" "}
                      {(inventory.data.pagination.page - 1) *
                        inventory.data.pagination.limit +
                        1}
                      –
                      {Math.min(
                        inventory.data.pagination.page *
                          inventory.data.pagination.limit,
                        inventory.data.pagination.total,
                      )}{" "}
                      of {inventory.data.pagination.total}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[950px] text-left">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70">
                          <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                            Product
                          </th>
                          <th className="px-4 py-3 text-xs font-semibold text-slate-500">
                            SKU / Barcode
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500">
                            On hand
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500">
                            Reserved
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500">
                            Available
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500">
                            Reorder level
                          </th>
                          <th className="px-4 py-3 text-xs font-semibold text-slate-500">
                            Stock status
                          </th>
                          <th className="px-5 py-3 text-xs font-semibold text-slate-500">
                            Last updated
                          </th>
                          <th className="min-w-[120px] px-5 py-3 text-right text-xs font-semibold text-slate-500 whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {inventory.data.items.map((item) => (
                          <tr
                            key={item.id}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-5 py-4">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F1ECFA] text-[#7955C8]">
                                  <Package className="h-4 w-4" />
                                </div>

                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedProductId(item.id)
                                    }
                                    className="max-w-[240px] truncate text-left text-sm font-medium text-slate-800 transition hover:text-[#7955C8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7955C8] focus-visible:ring-offset-2"
                                  >
                                    {item.name}
                                  </button>
                                  <p className="mt-0.5 text-xs text-slate-400">
                                    {item.categoryName ?? "Uncategorized"}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-4">
                              <p className="text-sm text-slate-700">
                                {item.sku ?? "—"}
                              </p>
                              {item.barcode && (
                                <p className="mt-0.5 text-xs text-slate-400">
                                  {item.barcode}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-700">
                              {formatQuantity(item.onHand)}
                            </td>

                            <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-500">
                              {formatQuantity(item.reserved)}
                            </td>

                            <td className="px-4 py-4 text-right text-sm font-semibold tabular-nums text-slate-800">
                              {formatQuantity(item.available)}
                            </td>

                            <td className="px-4 py-4 text-right text-sm tabular-nums text-slate-600">
                              {formatQuantity(item.reorderLevel)}
                            </td>

                            <td className="px-4 py-4">
                              <span
                                className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                                  STOCK_STATUS_STYLES[item.stockStatus]
                                }`}
                              >
                                {STOCK_STATUS_LABELS[item.stockStatus]}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-sm text-slate-500">
                              {formatDate(item.updatedAt)}
                            </td>

                            <td className="min-w-[120px] px-5 py-4 text-right whitespace-nowrap">
                              {canManageInventory ? (
                                <button
                                  type="button"
                                  onClick={() => setAdjustmentProduct(item)}
                                  className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[#7955C8]/30 bg-[#F7F4FC] px-3 text-xs font-medium text-[#7955C8] transition hover:bg-[#F1ECFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7955C8]"
                                >
                                  Adjust stock
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  Read only
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">
                        Rows per page
                      </span>

                      <select
                        value={filters.limit}
                        onChange={(event) =>
                          updateFilter("limit", Number(event.target.value))
                        }
                        className="h-9 rounded-lg border border-border bg-white px-2 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                      >
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <p className="text-xs text-slate-500">
                        Page {inventory.data.pagination.page} of{" "}
                        {Math.max(inventory.data.pagination.totalPages, 1)}
                      </p>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Previous page"
                          disabled={inventory.data.pagination.page <= 1}
                          onClick={() =>
                            updateFilter(
                              "page",
                              inventory.data.pagination.page - 1,
                            )
                          }
                          className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          aria-label="Next page"
                          disabled={
                            inventory.data.pagination.page >=
                            inventory.data.pagination.totalPages
                          }
                          onClick={() =>
                            updateFilter(
                              "page",
                              inventory.data.pagination.page + 1,
                            )
                          }
                          className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </main>

      {selectedProductId && (
        <InventoryDetailDialog
          productId={selectedProductId}
          getInventoryDetail={inventory.getInventoryDetail}
          getStockMovements={inventory.getStockMovements}
          onClose={() => setSelectedProductId(null)}
        />
      )}

      {adjustmentProduct && (
        <StockAdjustmentDialog
          product={adjustmentProduct}
          onClose={() => setAdjustmentProduct(null)}
          onSubmit={async (input) => {
            await inventory.createAdjustment(input);
          }}
        />
      )}
    </AppShell>
  );
}
