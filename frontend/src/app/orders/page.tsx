"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import {
  type Order,
  type OrderSortField,
  type OrderStatus,
  useOrders,
} from "@/hooks/use-orders";
import { useAuth } from "@/lib/auth-context";
import { CreateOrderDialog } from "@/components/orders/create-order-dialog";
import type { CreateOrderInput } from "@/hooks/use-orders";

const STATUS_OPTIONS: { value: OrderStatus | ""; label: string }[] = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING", label: "Pending" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "REFUNDED", label: "Refunded" },
];

const SORT_OPTIONS: { value: OrderSortField; label: string }[] = [
  { value: "createdAt", label: "Date created" },
  { value: "orderNumber", label: "Order number" },
  { value: "status", label: "Status" },
  { value: "grandTotal", label: "Order total" },
  { value: "updatedAt", label: "Last updated" },
  { value: "placedAt", label: "Date placed" },
];

const STATUS_STYLES: Record<OrderStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  PENDING: "bg-amber-50 text-amber-700",
  CONFIRMED: "bg-blue-50 text-blue-700",
  PROCESSING: "bg-violet-50 text-violet-700",
  SHIPPED: "bg-indigo-50 text-indigo-700",
  DELIVERED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-rose-50 text-rose-700",
  REFUNDED: "bg-orange-50 text-orange-700",
};

function formatStatus(status: OrderStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function formatCurrency(amount: string, currencyCode: string) {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    return `${currencyCode} ${amount}`;
  }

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

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getCustomerName(order: Order) {
  if (!order.customer) return "Guest customer";

  const name = `${order.customer.firstName} ${order.customer.lastName}`.trim();

  return name || order.customer.company || "Unnamed customer";
}

function OrderDetailsDialog({
  order,
  loading,
  error,
  onClose,
}: {
  order: Order | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}) {
  if (!loading && !order && !error) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-details-title"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-white shadow-xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-medium text-slate-400">Order details</p>
            <h2
              id="order-details-title"
              className="mt-0.5 text-lg font-semibold text-slate-900"
            >
              {order?.orderNumber ?? "Order"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={19} />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {loading && (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500">
              <LoaderCircle size={18} className="animate-spin" />
              Loading order details...
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          )}

          {order && !loading && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-border p-4">
                  <p className="text-xs text-slate-500">Order status</p>
                  <span
                    className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[order.status]}`}
                  >
                    {formatStatus(order.status)}
                  </span>
                </div>

                <div className="rounded-xl border border-border p-4">
                  <p className="text-xs text-slate-500">Order date</p>
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {formatDate(order.createdAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-border p-4">
                  <p className="text-xs text-slate-500">Order total</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {formatCurrency(order.grandTotal, order.currencyCode)}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Customer
                </h3>
                <div className="mt-3 rounded-xl border border-border p-4">
                  <p className="text-sm font-semibold text-slate-800">
                    {getCustomerName(order)}
                  </p>
                  {order.customer?.company && (
                    <p className="mt-1 text-sm text-slate-500">
                      {order.customer.company}
                    </p>
                  )}
                  {order.customer?.email && (
                    <p className="mt-1 text-sm text-slate-500">
                      {order.customer.email}
                    </p>
                  )}
                  {order.customer?.phone && (
                    <p className="mt-1 text-sm text-slate-500">
                      {order.customer.phone}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Order items
                </h3>

                <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[540px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Product</th>
                        <th className="px-4 py-3 text-right font-medium">
                          Quantity
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Unit price
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Line total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {order.items?.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800">
                              {item.productName}
                            </p>
                            {item.sku && (
                              <p className="mt-0.5 text-xs text-slate-400">
                                SKU: {item.sku}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600">
                            {formatCurrency(item.unitPrice, order.currencyCode)}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-800">
                            {formatCurrency(item.lineTotal, order.currencyCode)}
                          </td>
                        </tr>
                      ))}

                      {(!order.items || order.items.length === 0) && (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-8 text-center text-sm text-slate-500"
                          >
                            No line items were returned for this order.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ml-auto w-full space-y-2 sm:max-w-xs">
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(order.subtotal, order.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Discount</span>
                  <span>
                    -{formatCurrency(order.discountTotal, order.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Tax</span>
                  <span>
                    {formatCurrency(order.taxTotal, order.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Shipping</span>
                  <span>
                    {formatCurrency(order.shippingTotal, order.currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base font-semibold text-slate-900">
                  <span>Grand total</span>
                  <span>
                    {formatCurrency(order.grandTotal, order.currencyCode)}
                  </span>
                </div>
              </div>

              {(order.channel || order.notes) && (
                <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                  {order.channel && (
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Sales channel
                      </p>
                      <p className="mt-1 text-sm text-slate-800">
                        {order.channel}
                      </p>
                    </div>
                  )}
                  {order.notes && (
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Notes
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                        {order.notes}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function OrdersPage() {
  const { selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;
  const role = selectedOrganization?.role;

  const canCreateOrders =
    role === "OWNER" || role === "ADMIN" || role === "MANAGER";

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [sortBy, setSortBy] = useState<OrderSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const orders = useOrders(organizationId, {
    page,
    limit,
    search,
    customerId: "",
    status,
    sortBy,
    sortOrder,
  });

  async function handleCreateOrder(input: CreateOrderInput) {
    const createdOrder = await orders.create(input);

    setPage(1);
    setIsCreateOpen(false);

    return createdOrder;
  }

  async function openOrder(orderId: string) {
    setSelectedOrder(null);
    setDetailError(null);
    setDetailLoading(true);

    try {
      const order = await orders.getOrder(orderId);
      setSelectedOrder(order);
    } catch (cause) {
      setDetailError(
        cause instanceof Error
          ? cause.message
          : "Unable to load order details.",
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setStatus("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  }

  const hasFilters =
    search.trim() !== "" ||
    status !== "" ||
    sortBy !== "createdAt" ||
    sortOrder !== "desc";

  return (
    <AppShell>
      <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
              <span>Commerce</span>
              <span>/</span>
              <span className="text-slate-600">Orders</span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Orders
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              View and manage orders across your organization.
            </p>
          </div>

          {canCreateOrders ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA]"
            >
              <ShoppingBag size={16} />
              Add order
            </button>
          ) : (
            <span className="inline-flex h-10 items-center rounded-lg border border-border bg-white px-3 text-xs font-medium text-slate-500">
              Read-only access
            </span>
          )}
        </div>

        <section className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search order number or customer..."
                className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
              />
            </div>

            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as OrderStatus | "");
                setPage(1);
              }}
              aria-label="Filter by order status"
              className="h-10 rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as OrderSortField);
                setPage(1);
              }}
              aria-label="Sort orders by"
              className="h-10 rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
                setPage(1);
              }}
              aria-label={`Sort ${sortOrder === "asc" ? "descending" : "ascending"}`}
              title={`Currently ${sortOrder === "asc" ? "ascending" : "descending"}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm text-slate-600 transition hover:bg-slate-50"
            >
              {sortOrder === "asc" ? (
                <ArrowUp size={16} />
              ) : (
                <ArrowDown size={16} />
              )}
              {sortOrder === "asc" ? "Ascending" : "Descending"}
            </button>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-10 rounded-lg px-2 text-sm font-medium text-[#7955C8] transition hover:bg-violet-50"
              >
                Clear filters
              </button>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Order directory
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Orders recorded in the selected organization.
              </p>
            </div>

            {orders.status === "success" && (
              <span className="text-xs text-slate-500">
                {orders.data.pagination.total}{" "}
                {orders.data.pagination.total === 1 ? "order" : "orders"} found
              </span>
            )}
          </div>

          {orders.status === "loading" && (
            <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
              <LoaderCircle size={18} className="animate-spin" />
              Loading orders...
            </div>
          )}

          {orders.status === "error" && (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <AlertCircle size={20} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Unable to load orders
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                {orders.error.message}
              </p>
              <button
                type="button"
                onClick={orders.retry}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw size={14} />
                Try again
              </button>
            </div>
          )}

          {orders.status === "success" && orders.data.items.length === 0 && (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-50 text-[#7955C8]">
                <Package size={22} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                {hasFilters ? "No matching orders" : "No orders yet"}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {hasFilters
                  ? "Try changing your search or filters to find the order you're looking for."
                  : "Orders created in your organization will appear here."}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 text-sm font-semibold text-[#7955C8] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {orders.status === "success" && orders.data.items.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="border-b border-border bg-slate-50">
                    <tr className="text-xs font-medium text-slate-500">
                      <th className="px-5 py-3.5">Order</th>
                      <th className="px-5 py-3.5">Customer</th>
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5 text-center">Items</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Total</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border">
                    {orders.data.items.map((order) => (
                      <tr
                        key={order.id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-slate-800">
                            {order.orderNumber}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {order.channel || "No channel"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-medium text-slate-800">
                            {getCustomerName(order)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {order.customer?.email || "No email"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {formatDate(order.placedAt || order.createdAt)}
                        </td>

                        <td className="px-5 py-4 text-center text-sm text-slate-600">
                          {order._count?.items ?? "—"}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[order.status]}`}
                          >
                            {formatStatus(order.status)}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right text-sm font-semibold text-slate-800">
                          {formatCurrency(order.grandTotal, order.currencyCode)}
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => void openOrder(order.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-slate-600 transition hover:border-[#7955C8]/30 hover:bg-violet-50 hover:text-[#7955C8]"
                          >
                            <Eye size={14} />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col justify-between gap-4 border-t border-border px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Rows per page</span>
                  <select
                    value={limit}
                    onChange={(event) => {
                      setLimit(Number(event.target.value));
                      setPage(1);
                    }}
                    aria-label="Rows per page"
                    className="h-8 rounded-md border border-border bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#7955C8]"
                  >
                    {[10, 20, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                  <span>
                    Showing{" "}
                    {(orders.data.pagination.page - 1) *
                      orders.data.pagination.limit +
                      1}
                    –
                    {Math.min(
                      orders.data.pagination.page *
                        orders.data.pagination.limit,
                      orders.data.pagination.total,
                    )}{" "}
                    of {orders.data.pagination.total}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-xs text-slate-500">
                    Page {orders.data.pagination.page} of{" "}
                    {Math.max(orders.data.pagination.totalPages, 1)}
                  </span>

                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={!orders.data.pagination.hasPreviousPage}
                      onClick={() => setPage((current) => current - 1)}
                      aria-label="Previous page"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft size={16} />
                    </button>

                    <button
                      type="button"
                      disabled={!orders.data.pagination.hasNextPage}
                      onClick={() => setPage((current) => current + 1)}
                      aria-label="Next page"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      <OrderDetailsDialog
        order={selectedOrder}
        loading={detailLoading}
        error={detailError}
        onClose={() => {
          setSelectedOrder(null);
          setDetailError(null);
        }}
      />

      {isCreateOpen && organizationId && selectedOrganization && (
        <CreateOrderDialog
          organizationId={organizationId}
          currencyCode={selectedOrganization.currencyCode}
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateOrder}
        />
      )}
    </AppShell>
  );
}
