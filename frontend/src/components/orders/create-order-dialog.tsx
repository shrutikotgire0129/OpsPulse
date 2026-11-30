"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { type CreateOrderInput, type Order } from "@/hooks/use-orders";
import { useProducts, type Product } from "@/hooks/use-products";
import { useCustomers } from "@/hooks/use-customers";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";

interface CreateOrderDialogProps {
  organizationId: string;
  currencyCode: string;
  onClose: () => void;
  onCreate: (input: CreateOrderInput) => Promise<Order>;
}

interface OrderDraftItem {
  product: Product;
  quantity: string;
  discountAmount: string;
  taxAmount: string;
}

const DECIMAL_PATTERN = /^\d{1,15}(\.\d{1,4})?$/;

function formatMoney(amount: number, currencyCode: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

function isValidAmount(value: string) {
  return DECIMAL_PATTERN.test(value) && Number(value) >= 0;
}

export function CreateOrderDialog({
  organizationId,
  currencyCode,
  onClose,
  onCreate,
}: CreateOrderDialogProps) {
  const [productSearch, setProductSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");

  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  const [items, setItems] = useState<OrderDraftItem[]>([]);
  const [shippingTotal, setShippingTotal] = useState("0");
  const [channel, setChannel] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const dialogRef = useDialogAccessibility({
    onClose,
    canClose: !submitting,
  });

  const products = useProducts(organizationId, {
    page: 1,
    limit: 100,
    search: productSearch,
    categoryId: "",
    status: "ACTIVE",
    sortBy: "name",
    sortOrder: "asc",
  });

  const customers = useCustomers(organizationId, {
    page: 1,
    limit: 100,
    search: customerSearch,
    status: "ACTIVE",
    sortBy: "firstName",
    sortOrder: "asc",
  });

  const availableProducts =
    products.status === "success"
      ? products.data.items.filter(
          (product) =>
            product.currencyCode === currencyCode &&
            !items.some((item) => item.product.id === product.id),
        )
      : [];

  const subtotal = items.reduce(
    (total, item) => total + Number(item.product.price) * Number(item.quantity),
    0,
  );

  const discountTotal = items.reduce(
    (total, item) => total + Number(item.discountAmount || 0),
    0,
  );

  const taxTotal = items.reduce(
    (total, item) => total + Number(item.taxAmount || 0),
    0,
  );

  const estimatedTotal =
    subtotal - discountTotal + taxTotal + Number(shippingTotal || 0);

  function addProduct() {
    const product = availableProducts.find(
      (item) => item.id === selectedProductId,
    );

    if (!product) return;

    setItems((current) => [
      ...current,
      {
        product,
        quantity: "1",
        discountAmount: "0",
        taxAmount: "0",
      },
    ]);

    setSelectedProductId("");
    setSubmitError(null);
  }

  function updateItem(
    productId: string,
    field: "quantity" | "discountAmount" | "taxAmount",
    value: string,
  ) {
    setItems((current) =>
      current.map((item) =>
        item.product.id === productId ? { ...item, [field]: value } : item,
      ),
    );
  }

  function removeItem(productId: string) {
    setItems((current) =>
      current.filter((item) => item.product.id !== productId),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (items.length === 0) {
      setSubmitError("Add at least one product to create an order.");
      return;
    }

    if (
      !items.every(
        (item) =>
          DECIMAL_PATTERN.test(item.quantity) && Number(item.quantity) > 0,
      )
    ) {
      setSubmitError(
        "Every item must have a valid quantity greater than zero.",
      );
      return;
    }

    if (
      !items.every(
        (item) =>
          isValidAmount(item.discountAmount) && isValidAmount(item.taxAmount),
      )
    ) {
      setSubmitError(
        "Discount and tax values must be valid non-negative amounts with up to four decimal places.",
      );
      return;
    }

    const hasExcessiveDiscount = items.some(
      (item) =>
        Number(item.discountAmount) >
        Number(item.product.price) * Number(item.quantity),
    );

    if (hasExcessiveDiscount) {
      setSubmitError(
        "An item's discount cannot exceed its calculated line subtotal.",
      );
      return;
    }

    if (!isValidAmount(shippingTotal)) {
      setSubmitError(
        "Shipping must be a valid non-negative amount with up to four decimal places.",
      );
      return;
    }

    const payload: CreateOrderInput = {
      items: items.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        discountAmount: item.discountAmount,
        taxAmount: item.taxAmount,
      })),
      shippingTotal,
      ...(selectedCustomerId ? { customerId: selectedCustomerId } : {}),
      ...(channel.trim() ? { channel: channel.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };

    setSubmitting(true);

    try {
      await onCreate(payload);
    } catch (cause) {
      setSubmitError(
        cause instanceof Error
          ? cause.message
          : "Unable to create the order. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6"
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
        aria-labelledby="create-order-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-medium text-slate-400">Commerce</p>
            <h2
              id="create-order-title"
              className="mt-0.5 text-lg font-semibold text-slate-900"
            >
              Create order
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Add products and order information.
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close create order dialog"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X size={19} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="space-y-6 p-5 sm:p-6">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <p>{submitError}</p>
              </div>
            )}

            <section>
              <h3 className="text-sm font-semibold text-slate-900">Customer</h3>
              <p className="mt-1 text-xs text-slate-500">
                Customer selection is optional.
              </p>

              <div className="mt-3 space-y-2">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={customerSearch}
                    onChange={(event) => setCustomerSearch(event.target.value)}
                    placeholder="Search active customers..."
                    className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
                  />
                </div>

                {customers.status === "loading" && (
                  <p className="text-xs text-slate-500">Loading customers...</p>
                )}

                {customers.status === "error" && (
                  <div className="flex items-center justify-between gap-2 text-xs text-rose-600">
                    <span>{customers.error.message}</span>
                    <button
                      type="button"
                      onClick={customers.retry}
                      className="font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {customers.status === "success" && (
                  <>
                    <select
                      value={selectedCustomerId}
                      onChange={(event) =>
                        setSelectedCustomerId(event.target.value)
                      }
                      className="h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                    >
                      <option value="">No customer / Guest order</option>
                      {customers.data.items.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {`${customer.firstName} ${customer.lastName}`.trim()}
                          {customer.company ? ` — ${customer.company}` : ""}
                          {customer.email ? ` (${customer.email})` : ""}
                        </option>
                      ))}
                    </select>

                    {customers.data.pagination.total > 100 && (
                      <p className="text-xs text-amber-700">
                        More than 100 active customers exist. Use search to
                        locate customers outside the first 100 results.
                      </p>
                    )}

                    {customers.data.items.length === 0 && (
                      <p className="text-xs text-slate-500">
                        No active customers match this search.
                      </p>
                    )}
                  </>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900">Products</h3>
              <p className="mt-1 text-xs text-slate-500">
                Only active products priced in {currencyCode} are available.
              </p>

              <div className="mt-3 space-y-2">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={productSearch}
                    onChange={(event) => setProductSearch(event.target.value)}
                    placeholder="Search active products by name or SKU..."
                    className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
                  />
                </div>

                {products.status === "loading" && (
                  <p className="text-xs text-slate-500">Loading products...</p>
                )}

                {products.status === "error" && (
                  <div className="flex items-center justify-between gap-2 text-xs text-rose-600">
                    <span>{products.error.message}</span>
                    <button
                      type="button"
                      onClick={products.retry}
                      className="font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {products.status === "success" && (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={selectedProductId}
                        onChange={(event) =>
                          setSelectedProductId(event.target.value)
                        }
                        className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                      >
                        <option value="">Select a product</option>
                        {availableProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name}
                            {product.sku ? ` · ${product.sku}` : ""}
                            {" — "}
                            {formatMoney(
                              Number(product.price),
                              product.currencyCode,
                            )}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={!selectedProductId}
                        onClick={addProduct}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus size={16} />
                        Add product
                      </button>
                    </div>

                    {products.data.pagination.total > 100 && (
                      <p className="text-xs text-amber-700">
                        More than 100 active products exist. Use search to
                        locate products outside the first 100 results.
                      </p>
                    )}

                    {products.data.items.length === 0 && (
                      <p className="text-xs text-slate-500">
                        No active products match this search.
                      </p>
                    )}

                    {products.data.items.length > 0 &&
                      availableProducts.length === 0 &&
                      !productSearch && (
                        <p className="text-xs text-slate-500">
                          No additional matching products are available.
                          Products already added or priced in another currency
                          are excluded.
                        </p>
                      )}
                  </>
                )}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Order items
                </h3>
                <span className="text-xs text-slate-500">
                  {items.length} {items.length === 1 ? "product" : "products"}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-border bg-slate-50 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    No products added
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Select a product above to start building this order.
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {items.map((item) => {
                    const lineSubtotal =
                      Number(item.product.price) * Number(item.quantity);

                    return (
                      <div
                        key={item.product.id}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-800">
                              {item.product.name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.product.sku || "No SKU"} ·{" "}
                              {formatMoney(
                                Number(item.product.price),
                                currencyCode,
                              )}{" "}
                              per unit
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(item.product.id)}
                            aria-label={`Remove ${item.product.name}`}
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Quantity
                            </label>
                            <input
                              type="number"
                              min="0.0001"
                              step="0.0001"
                              value={item.quantity}
                              onChange={(event) =>
                                updateItem(
                                  item.product.id,
                                  "quantity",
                                  event.target.value,
                                )
                              }
                              required
                              className="h-9 w-full rounded-lg border border-border px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                            />
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Discount ({currencyCode})
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              value={item.discountAmount}
                              onChange={(event) =>
                                updateItem(
                                  item.product.id,
                                  "discountAmount",
                                  event.target.value,
                                )
                              }
                              required
                              className="h-9 w-full rounded-lg border border-border px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                            />
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Tax ({currencyCode})
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              value={item.taxAmount}
                              onChange={(event) =>
                                updateItem(
                                  item.product.id,
                                  "taxAmount",
                                  event.target.value,
                                )
                              }
                              required
                              className="h-9 w-full rounded-lg border border-border px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex justify-between border-t border-border pt-3 text-xs">
                          <span className="text-slate-500">
                            Estimated line total
                          </span>
                          <span className="font-semibold text-slate-800">
                            {formatMoney(
                              lineSubtotal -
                                Number(item.discountAmount || 0) +
                                Number(item.taxAmount || 0),
                              currencyCode,
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Additional information
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="order-shipping"
                    className="mb-1.5 block text-xs font-medium text-slate-600"
                  >
                    Shipping amount ({currencyCode})
                  </label>
                  <input
                    id="order-shipping"
                    type="number"
                    min="0"
                    step="0.0001"
                    value={shippingTotal}
                    onChange={(event) => setShippingTotal(event.target.value)}
                    required
                    className="h-10 w-full rounded-lg border border-border px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-channel"
                    className="mb-1.5 block text-xs font-medium text-slate-600"
                  >
                    Sales channel
                  </label>
                  <input
                    id="order-channel"
                    value={channel}
                    onChange={(event) => setChannel(event.target.value)}
                    maxLength={100}
                    placeholder="e.g. Website, Store, Marketplace"
                    className="h-10 w-full rounded-lg border border-border px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="order-notes"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  Order notes
                </label>
                <textarea
                  id="order-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="Optional notes about this order..."
                  className="w-full resize-y rounded-lg border border-border px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-[#7955C8]"
                />
              </div>
            </section>

            <section className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Estimated order total
              </h3>

              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal, currencyCode)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{formatMoney(discountTotal, currencyCode)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span>{formatMoney(taxTotal, currencyCode)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>
                    {formatMoney(Number(shippingTotal || 0), currencyCode)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-violet-200 pt-3 text-base font-semibold text-slate-900">
                  <span>Grand total</span>
                  <span>{formatMoney(estimatedTotal, currencyCode)}</span>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                This is a frontend estimate. The server independently calculates
                and validates the final order totals.
              </p>
            </section>
          </div>

          <div className="sticky bottom-0 flex flex-col-reverse justify-end gap-2 border-t border-border bg-white px-5 py-4 sm:flex-row sm:px-6">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-5 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && (
                <LoaderCircle size={16} className="animate-spin" />
              )}
              {submitting ? "Creating order..." : "Create order"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
