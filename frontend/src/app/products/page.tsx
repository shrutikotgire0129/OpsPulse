"use client";

import { useState, type FormEvent } from "react";
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/lib/auth-context";
import {
  useProducts,
  type CreateProductInput,
  type Product,
  type ProductSortField,
  type ProductStatus,
  type ProductsFilters,
  type UpdateProductInput,
} from "@/hooks/use-products";
import { useCategories } from "@/hooks/use-categories";

const INITIAL_FILTERS: ProductsFilters = {
  page: 1,
  limit: 10,
  search: "",
  categoryId: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

const STATUS_STYLES: Record<ProductStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  DRAFT: "bg-amber-50 text-amber-700",
  ARCHIVED: "bg-slate-100 text-slate-600",
};

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10";

const LABEL_CLASS = "mb-1.5 block text-xs font-medium text-slate-600";

function formatPrice(value: string, currencyCode: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return `${currencyCode} ${value}`;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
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

export default function ProductsPage() {
  const { selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;

  const [filters, setFilters] = useState<ProductsFilters>(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [archivingProduct, setArchivingProduct] = useState<Product | null>(
    null,
  );

  const products = useProducts(organizationId, filters);
  const categories = useCategories(organizationId);

  const canManageProducts =
    selectedOrganization?.role === "OWNER" ||
    selectedOrganization?.role === "ADMIN" ||
    selectedOrganization?.role === "MANAGER";

  function updateFilter<K extends keyof ProductsFilters>(
    key: K,
    value: ProductsFilters[K],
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
      sortBy: sortBy as ProductSortField,
      sortOrder: sortOrder as "asc" | "desc",
      page: 1,
    }));
  }

  async function handleCreateProduct(input: CreateProductInput) {
    await products.create(input);
    setIsCreateOpen(false);
    setFilters((current) => ({
      ...current,
      page: 1,
      search: "",
      categoryId: "",
      status: "",
      sortBy: "createdAt",
      sortOrder: "desc",
    }));
    setSearchInput("");
  }

  async function handleUpdateProduct(
    productId: string,
    input: UpdateProductInput,
  ) {
    await products.update(productId, input);
    setEditingProduct(null);
  }

  async function handleArchiveProduct() {
    if (!archivingProduct) return;

    try {
      await products.archive(archivingProduct.id);
      setArchivingProduct(null);
    } catch {
      // The hook exposes the structured API error below.
    }
  }

  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;

  return (
    <AppShell>
      <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Package className="h-4 w-4" />
              <span>Commerce</span>
              <span>/</span>
              <span className="text-slate-700">Products</span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
              Products
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage your product catalogue and monitor product details.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!canManageProducts && (
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500">
                Read-only access
              </span>
            )}

            {canManageProducts && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-medium text-white transition hover:bg-[#6247AA]"
              >
                <Plus className="h-4 w-4" />
                Add product
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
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
                  aria-label="Search products"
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
                <span className="text-xs text-slate-500">Category</span>
                <select
                  value={filters.categoryId}
                  onChange={(event) =>
                    updateFilter("categoryId", event.target.value)
                  }
                  disabled={categories.status !== "success"}
                  className={INPUT_CLASS}
                >
                  <option value="">All categories</option>
                  {categories.status === "success" &&
                    categories.data.items.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              </label>

              <label className="flex flex-1 flex-col gap-1 sm:max-w-[160px]">
                <span className="text-xs text-slate-500">Status</span>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    updateFilter(
                      "status",
                      event.target.value as ProductStatus | "",
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="DRAFT">Draft</option>
                  <option value="ARCHIVED">Archived</option>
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
                    <option value="createdAt:desc">Newest first</option>
                    <option value="createdAt:asc">Oldest first</option>
                    <option value="name:asc">Name: A to Z</option>
                    <option value="name:desc">Name: Z to A</option>
                    <option value="price:asc">Price: low to high</option>
                    <option value="price:desc">Price: high to low</option>
                    <option value="updatedAt:desc">Recently updated</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </label>

              <button
                type="button"
                onClick={clearFilters}
                className="mt-auto h-10 rounded-lg px-3 text-sm font-medium text-[#7955C8] transition hover:bg-[#F1ECFA]"
              >
                Clear filters
              </button>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Product catalogue
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {products.status === "success"
                  ? `${products.data.pagination.total} products found`
                  : "Your organization's products"}
              </p>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-500">
              Rows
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
            </label>
          </div>

          {products.status === "loading" && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
              <RefreshCw className="h-6 w-6 animate-spin text-[#7955C8]" />
              <p className="text-sm text-slate-500">Loading products...</p>
            </div>
          )}

          {products.status === "error" && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
              <div className="rounded-full bg-red-50 p-3 text-red-600">
                <Package className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-medium text-slate-900">
                  Unable to load products
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {products.error.message}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Error code: {products.error.code}
                </p>
              </div>
              <button
                type="button"
                onClick={products.retry}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            </div>
          )}

          {products.status === "success" &&
            products.data.items.length === 0 && (
              <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                <div className="rounded-full bg-[#F1ECFA] p-4 text-[#7955C8]">
                  <Package className="h-7 w-7" />
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">
                  {filters.search || filters.categoryId || filters.status
                    ? "No matching products"
                    : "No products yet"}
                </h3>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  {filters.search || filters.categoryId || filters.status
                    ? "Try changing your search or filters to find products."
                    : "Products added to your organization will appear here."}
                </p>
                {(filters.search || filters.categoryId || filters.status) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-lg px-4 py-2 text-sm font-medium text-[#7955C8] hover:bg-[#F1ECFA]"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}

          {products.status === "success" && products.data.items.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1010px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70">
                      {[
                        "Product",
                        "SKU",
                        "Category",
                        "Price",
                        "Status",
                        "Orders",
                        "Created",
                        ...(canManageProducts ? ["Actions"] : []),
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 first:pl-5 last:pr-5"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {products.data.items.map((product) => (
                      <tr
                        key={product.id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4">
                          <div className="font-medium text-slate-900">
                            {product.name}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {product.barcode
                              ? `Barcode: ${product.barcode}`
                              : product.slug}
                          </div>
                        </td>

                        <td className="px-4 py-4 text-sm text-slate-600">
                          {product.sku || "—"}
                        </td>

                        <td className="px-4 py-4 text-sm text-slate-600">
                          {product.category?.name || "Uncategorized"}
                        </td>

                        <td className="px-4 py-4 text-sm font-medium tabular-nums text-slate-800">
                          {formatPrice(product.price, product.currencyCode)}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[product.status]}`}
                          >
                            {product.status.charAt(0) +
                              product.status.slice(1).toLowerCase()}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-sm tabular-nums text-slate-600">
                          {product._count.orderItems}
                        </td>

                        <td className="px-4 py-4 text-sm text-slate-500">
                          {formatDate(product.createdAt)}
                        </td>

                        {canManageProducts && (
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingProduct(product)}
                                title="Edit product"
                                aria-label={`Edit ${product.name}`}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#7955C8] transition hover:bg-[#F1ECFA]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>

                              {product.status !== "ARCHIVED" && (
                                <button
                                  type="button"
                                  onClick={() => setArchivingProduct(product)}
                                  title="Archive product"
                                  aria-label={`Archive ${product.name}`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                  Archive
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500">
                  Showing{" "}
                  {(products.data.pagination.page - 1) *
                    products.data.pagination.limit +
                    1}{" "}
                  to{" "}
                  {Math.min(
                    products.data.pagination.page *
                      products.data.pagination.limit,
                    products.data.pagination.total,
                  )}{" "}
                  of {products.data.pagination.total} products
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!products.data.pagination.hasPreviousPage}
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        page: current.page - 1,
                      }))
                    }
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>

                  <span className="px-2 text-sm tabular-nums text-slate-600">
                    Page {products.data.pagination.page} of{" "}
                    {products.data.pagination.totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={!products.data.pagination.hasNextPage}
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        page: current.page + 1,
                      }))
                    }
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {isCreateOpen && (
          <CreateProductDialog
            currencyCode={selectedOrganization?.currencyCode ?? "USD"}
            categories={
              categories.status === "success" ? categories.data.items : []
            }
            categoriesLoading={categories.status === "loading"}
            categoriesError={
              categories.status === "error" ? categories.error.message : null
            }
            createStatus={products.createStatus}
            createError={products.createError?.message ?? null}
            onRetryCategories={categories.retry}
            onClose={() => setIsCreateOpen(false)}
            onSubmit={handleCreateProduct}
          />
        )}

        {editingProduct && (
          <EditProductDialog
            key={editingProduct.id}
            product={editingProduct}
            currencyCode={selectedOrganization?.currencyCode ?? "USD"}
            categories={
              categories.status === "success" ? categories.data.items : []
            }
            categoriesLoading={categories.status === "loading"}
            categoriesError={
              categories.status === "error" ? categories.error.message : null
            }
            updateStatus={products.updateStatus}
            updateError={products.updateError?.message ?? null}
            onRetryCategories={categories.retry}
            onClose={() => setEditingProduct(null)}
            onSubmit={(input) => handleUpdateProduct(editingProduct.id, input)}
          />
        )}

        {archivingProduct && (
          <ConfirmArchiveDialog
            product={archivingProduct}
            archiveStatus={products.archiveStatus}
            archiveError={products.archiveError?.message ?? null}
            onClose={() => setArchivingProduct(null)}
            onConfirm={handleArchiveProduct}
          />
        )}
      </main>
    </AppShell>
  );
}

interface CategoryOption {
  id: string;
  name: string;
}

interface SharedCategoryProps {
  categories: CategoryOption[];
  categoriesLoading: boolean;
  categoriesError: string | null;
  onRetryCategories: () => void;
}

interface CreateProductDialogProps extends SharedCategoryProps {
  currencyCode: string;
  createStatus: "idle" | "loading" | "success" | "error";
  createError: string | null;
  onClose: () => void;
  onSubmit: (input: CreateProductInput) => Promise<void>;
}

function CreateProductDialog({
  currencyCode,
  categories,
  categoriesLoading,
  categoriesError,
  createStatus,
  createError,
  onRetryCategories,
  onClose,
  onSubmit,
}: CreateProductDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE">("ACTIVE");
  const [formError, setFormError] = useState<string | null>(null);

  const isSubmitting = createStatus === "loading";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const normalizedName = name.trim();
    const normalizedPrice = price.trim();
    const normalizedCost = cost.trim();
    const moneyPattern = /^\d{1,15}(\.\d{1,4})?$/;

    if (normalizedName.length < 2 || normalizedName.length > 160) {
      setFormError("Product name must contain between 2 and 160 characters.");
      return;
    }

    if (!moneyPattern.test(normalizedPrice)) {
      setFormError(
        "Enter a valid non-negative price with up to 4 decimal places.",
      );
      return;
    }

    if (normalizedCost && !moneyPattern.test(normalizedCost)) {
      setFormError(
        "Enter a valid non-negative cost with up to 4 decimal places.",
      );
      return;
    }

    const input: CreateProductInput = {
      name: normalizedName,
      price: normalizedPrice,
      status,
    };

    if (description.trim()) input.description = description.trim();
    if (sku.trim()) input.sku = sku.trim();
    if (barcode.trim()) input.barcode = barcode.trim();
    if (normalizedCost) input.cost = normalizedCost;
    if (categoryId) input.categoryId = categoryId;

    try {
      await onSubmit(input);
    } catch {
      // The hook exposes the structured API error in the dialog.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-product-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="create-product-title"
              className="text-lg font-semibold text-slate-900"
            >
              Add product
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Add a new item to your product catalogue.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
          <div>
            <label htmlFor="product-name" className={LABEL_CLASS}>
              Product name <span className="text-red-500">*</span>
            </label>
            <input
              id="product-name"
              autoFocus
              required
              minLength={2}
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Wireless Headphones"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="product-description" className={LABEL_CLASS}>
              Description
            </label>
            <textarea
              id="product-description"
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the product..."
              className="w-full resize-y rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="product-price" className={LABEL_CLASS}>
                Selling price ({currencyCode}){" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                id="product-price"
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="0.00"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="product-cost" className={LABEL_CLASS}>
                Cost price ({currencyCode})
              </label>
              <input
                id="product-cost"
                type="text"
                inputMode="decimal"
                value={cost}
                onChange={(event) => setCost(event.target.value)}
                placeholder="0.00"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="product-sku" className={LABEL_CLASS}>
                SKU
              </label>
              <input
                id="product-sku"
                maxLength={100}
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                placeholder="e.g. WH-1001"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="product-barcode" className={LABEL_CLASS}>
                Barcode
              </label>
              <input
                id="product-barcode"
                maxLength={100}
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                placeholder="Enter barcode"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="product-category" className={LABEL_CLASS}>
                Category
              </label>
              <select
                id="product-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={categoriesLoading || Boolean(categoriesError)}
                className={INPUT_CLASS}
              >
                <option value="">Uncategorized</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>

              {categoriesLoading && (
                <p className="mt-1 text-xs text-slate-400">
                  Loading categories...
                </p>
              )}

              {categoriesError && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-red-600">{categoriesError}</p>
                  <button
                    type="button"
                    onClick={onRetryCategories}
                    className="shrink-0 text-xs font-medium text-[#7955C8]"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="product-status" className={LABEL_CLASS}>
                Initial status
              </label>
              <select
                id="product-status"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as "DRAFT" | "ACTIVE")
                }
                className={INPUT_CLASS}
              >
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>
          </div>

          {(formError || createError) && (
            <div
              role="alert"
              className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {formError || createError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-5 text-sm font-medium text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" />}
              {isSubmitting ? "Creating..." : "Create product"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

interface EditProductDialogProps extends SharedCategoryProps {
  product: Product;
  currencyCode: string;
  updateStatus: "idle" | "loading" | "success" | "error";
  updateError: string | null;
  onClose: () => void;
  onSubmit: (input: UpdateProductInput) => Promise<void>;
}

function EditProductDialog({
  product,
  currencyCode,
  categories,
  categoriesLoading,
  categoriesError,
  updateStatus,
  updateError,
  onRetryCategories,
  onClose,
  onSubmit,
}: EditProductDialogProps) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description ?? "");
  const [sku, setSku] = useState(product.sku ?? "");
  const [barcode, setBarcode] = useState(product.barcode ?? "");
  const [price, setPrice] = useState(product.price);
  const [cost, setCost] = useState(product.cost ?? "");
  const [categoryId, setCategoryId] = useState(product.categoryId ?? "");
  const [status, setStatus] = useState<ProductStatus>(product.status);
  const [formError, setFormError] = useState<string | null>(null);

  const isSubmitting = updateStatus === "loading";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const normalizedName = name.trim();
    const normalizedPrice = price.trim();
    const normalizedCost = cost.trim();
    const moneyPattern = /^\d{1,15}(\.\d{1,4})?$/;

    if (normalizedName.length < 2 || normalizedName.length > 160) {
      setFormError("Product name must contain between 2 and 160 characters.");
      return;
    }

    if (!moneyPattern.test(normalizedPrice)) {
      setFormError(
        "Enter a valid non-negative price with up to 4 decimal places.",
      );
      return;
    }

    if (normalizedCost && !moneyPattern.test(normalizedCost)) {
      setFormError(
        "Enter a valid non-negative cost with up to 4 decimal places.",
      );
      return;
    }

    if (description.trim().length > 5000) {
      setFormError("Description cannot exceed 5000 characters.");
      return;
    }

    const input: UpdateProductInput = {
      name: normalizedName,
      description: description.trim() || null,
      sku: sku.trim() || null,
      barcode: barcode.trim() || null,
      price: normalizedPrice,
      cost: normalizedCost || null,
      categoryId: categoryId || null,
      status,
    };

    try {
      await onSubmit(input);
    } catch {
      // The hook exposes the structured API error in the dialog.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-product-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="edit-product-title"
              className="text-lg font-semibold text-slate-900"
            >
              Edit product
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Update the details for {product.name}.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
          <div>
            <label htmlFor="edit-product-name" className={LABEL_CLASS}>
              Product name <span className="text-red-500">*</span>
            </label>
            <input
              id="edit-product-name"
              autoFocus
              required
              minLength={2}
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="edit-product-description" className={LABEL_CLASS}>
              Description
            </label>
            <textarea
              id="edit-product-description"
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the product..."
              className="w-full resize-y rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-product-price" className={LABEL_CLASS}>
                Selling price ({currencyCode}){" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                id="edit-product-price"
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="edit-product-cost" className={LABEL_CLASS}>
                Cost price ({currencyCode})
              </label>
              <input
                id="edit-product-cost"
                type="text"
                inputMode="decimal"
                value={cost}
                onChange={(event) => setCost(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="edit-product-sku" className={LABEL_CLASS}>
                SKU
              </label>
              <input
                id="edit-product-sku"
                maxLength={100}
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="edit-product-barcode" className={LABEL_CLASS}>
                Barcode
              </label>
              <input
                id="edit-product-barcode"
                maxLength={100}
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="edit-product-category" className={LABEL_CLASS}>
                Category
              </label>
              <select
                id="edit-product-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={categoriesLoading || Boolean(categoriesError)}
                className={INPUT_CLASS}
              >
                <option value="">Uncategorized</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>

              {categoriesLoading && (
                <p className="mt-1 text-xs text-slate-400">
                  Loading categories...
                </p>
              )}

              {categoriesError && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-red-600">{categoriesError}</p>
                  <button
                    type="button"
                    onClick={onRetryCategories}
                    className="shrink-0 text-xs font-medium text-[#7955C8]"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="edit-product-status" className={LABEL_CLASS}>
                Status
              </label>
              <select
                id="edit-product-status"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as ProductStatus)
                }
                className={INPUT_CLASS}
              >
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          {updateError && (
            <div
              role="alert"
              className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {updateError}
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-5 text-sm font-medium text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" />}
              {isSubmitting ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

interface ConfirmArchiveDialogProps {
  product: Product;
  archiveStatus: "idle" | "loading" | "success" | "error";
  archiveError: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function ConfirmArchiveDialog({
  product,
  archiveStatus,
  archiveError,
  onClose,
  onConfirm,
}: ConfirmArchiveDialogProps) {
  const isSubmitting = archiveStatus === "loading";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-product-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <Archive className="h-5 w-5" />
        </div>

        <h2
          id="archive-product-title"
          className="mt-4 text-lg font-semibold text-slate-900"
        >
          Archive product?
        </h2>

        <p className="mt-2 text-sm leading-6 text-slate-600">
          You are about to archive <strong>{product.name}</strong>. It will no
          longer be treated as an active product, but its record and existing
          order history will be preserved.
        </p>

        {product._count.orderItems > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            This product is referenced by {product._count.orderItems} order
            item(s). Archiving preserves those records.
          </p>
        )}

        {archiveError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {archiveError}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" />}
            {isSubmitting ? "Archiving..." : "Archive product"}
          </button>
        </div>
      </section>
    </div>
  );
}
