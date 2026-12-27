"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Boxes,
  LoaderCircle,
  Package,
  Search,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import type { ProductsResponse } from "@/hooks/use-products";
import type { CustomersResponse } from "@/hooks/use-customers";
import type { OrdersResponse } from "@/hooks/use-orders";
import type { InventoryResponse } from "@/hooks/use-inventory";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";

interface GlobalSearchProps {
  open: boolean;
  organizationId: string;
  onClose: () => void;
}

const MIN_SEARCH_LENGTH = 2;
const RESULT_LIMIT = 5;

export function GlobalSearch({
  open,
  organizationId,
  onClose,
}: GlobalSearchProps) {
  const router = useRouter();
  const dialogRef = useDialogAccessibility<HTMLElement>({
    onClose,
    enabled: open,
  });
  const inputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeResultIndex, setActiveResultIndex] = useState(-1);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setDebouncedSearch("");
      return;
    }

    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [search]);

  const canSearch =
    open &&
    Boolean(organizationId) &&
    debouncedSearch.length >= MIN_SEARCH_LENGTH;

  const productsQuery = useQuery({
    queryKey: ["global-search", "products", organizationId, debouncedSearch],
    queryFn: ({ signal }) =>
      apiRequest<ProductsResponse>(
        `/api/v1/products?page=1&limit=${RESULT_LIMIT}&search=${encodeURIComponent(debouncedSearch)}&sortBy=name&sortOrder=asc`,
        { organizationId, signal },
      ),
    enabled: canSearch,
    staleTime: 15_000,
    retry: false,
  });

  const customersQuery = useQuery({
    queryKey: ["global-search", "customers", organizationId, debouncedSearch],
    queryFn: ({ signal }) =>
      apiRequest<CustomersResponse>(
        `/api/v1/customers?page=1&limit=${RESULT_LIMIT}&search=${encodeURIComponent(debouncedSearch)}&sortBy=firstName&sortOrder=asc`,
        { organizationId, signal },
      ),
    enabled: canSearch,
    staleTime: 15_000,
    retry: false,
  });

  const ordersQuery = useQuery({
    queryKey: ["global-search", "orders", organizationId, debouncedSearch],
    queryFn: ({ signal }) =>
      apiRequest<OrdersResponse>(
        `/api/v1/orders?page=1&limit=${RESULT_LIMIT}&search=${encodeURIComponent(debouncedSearch)}&sortBy=orderNumber&sortOrder=asc`,
        { organizationId, signal },
      ),
    enabled: canSearch,
    staleTime: 15_000,
    retry: false,
  });

  const inventoryQuery = useQuery({
    queryKey: ["global-search", "inventory", organizationId, debouncedSearch],
    queryFn: ({ signal }) =>
      apiRequest<InventoryResponse>(
        `/api/v1/inventory?page=1&limit=${RESULT_LIMIT}&search=${encodeURIComponent(debouncedSearch)}&sortBy=name&sortOrder=asc`,
        { organizationId, signal },
      ),
    enabled: canSearch,
    staleTime: 15_000,
    retry: false,
  });

  if (!open) return null;

  const queries = [productsQuery, customersQuery, ordersQuery, inventoryQuery];

  const isLoading = canSearch && queries.some((query) => query.isLoading);
  const hasError = canSearch && queries.some((query) => query.isError);

  const products = productsQuery.data?.items ?? [];
  const customers = customersQuery.data?.items ?? [];
  const orders = ordersQuery.data?.items ?? [];
  const inventory = inventoryQuery.data?.items ?? [];

  const totalResults =
    products.length + customers.length + orders.length + inventory.length;

  const results = [
    ...products.map((product) => ({
      key: product.id,
      title: product.name,
      description: product.sku ? `SKU: ${product.sku}` : product.status,
      path: "/products",
    })),
    ...customers.map((customer) => ({
      key: customer.id,
      title:
        `${customer.firstName} ${customer.lastName}`.trim() ||
        customer.company ||
        "Unnamed customer",
      description: customer.email || customer.company || "Customer",
      path: "/customers",
    })),
    ...orders.map((order) => ({
      key: order.id,
      title: order.orderNumber,
      description: order.status,
      path: "/orders",
    })),
    ...inventory.map((item) => ({
      key: item.id,
      title: item.name,
      description: item.sku
        ? `SKU: ${item.sku} · ${item.stockStatus.replaceAll("_", " ")}`
        : item.stockStatus.replaceAll("_", " "),
      path: "/inventory",
    })),
  ];

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setActiveResultIndex((current) =>
        current < 0 ? 0 : (current + 1) % results.length,
      );
    }

    if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActiveResultIndex((current) =>
        current <= 0 ? results.length - 1 : current - 1,
      );
    }

    if (event.key === "Enter" && activeResultIndex >= 0) {
      event.preventDefault();
      const selected = results[activeResultIndex];

      if (selected) {
        navigateTo(selected.path);
      }
    }
  }

  function navigateTo(path: string) {
    const params = new URLSearchParams({ search: search.trim() });
    onClose();
    router.push(`${path}?${params.toString()}`);
  }

  function resultButton(
    key: string,
    title: string,
    description: string,
    path: string,
  ) {
    const index = results.findIndex(
      (result) => result.key === key && result.path === path,
    );
    const isActive = index === activeResultIndex;

    return (
      <button
        key={key}
        id={`global-search-result-${index}`}
        type="button"
        aria-current={isActive ? "true" : undefined}
        onMouseEnter={() => setActiveResultIndex(index)}
        onClick={() => navigateTo(path)}
        className={`group flex h-[58px] w-full items-center justify-between gap-3 rounded-lg px-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7955C8]/30 ${
          isActive ? "bg-[#7955C8]/10" : "hover:bg-[#7955C8]/5"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-[#6247AA]">
            {title}
          </span>
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            {description}
          </span>
        </span>
        <ArrowUpRight
          size={15}
          className="shrink-0 text-slate-300 transition-colors group-hover:text-[#7955C8]"
        />
      </button>
    );
  }

  function section(
    title: string,
    icon: React.ReactNode,
    children: React.ReactNode,
  ) {
    return (
      <section className="py-2">
        <div className="flex items-center gap-2 px-3 pb-1.5">
          <span className="text-slate-400">{icon}</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
            {title}
          </span>
        </div>
        {children}
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/35 px-4 pb-8 pt-[13vh] backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-search-title"
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_20px_60px_-15px_rgba(15,23,42,0.3)]"
      >
        <h2 id="global-search-title" className="sr-only">
          Search your organization
        </h2>

        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search size={18} className="shrink-0 text-slate-400" />

          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setActiveResultIndex(-1);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search products, customers, orders..."
            aria-label="Search across your organization"
            aria-keyshortcuts="ArrowDown ArrowUp Enter"
            className="h-[58px] min-w-0 flex-1 appearance-none border-0 bg-transparent text-sm text-slate-800 shadow-none outline-none ring-0 placeholder:text-slate-400 focus:!border-0 focus:!ring-0 focus:!shadow-none focus-visible:!outline-2 focus-visible:!outline-solid focus-visible:!outline-[#7955C8] focus-visible:!outline-offset-2"
          />

          {isLoading && (
            <LoaderCircle
              size={17}
              className="shrink-0 animate-spin text-[#7955C8]"
              aria-label="Searching"
            />
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>

        <p
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {!canSearch
            ? "Enter at least two characters to search."
            : isLoading
              ? "Searching."
              : hasError
                ? `${totalResults} results available. Some results could not be loaded.`
                : `${totalResults} ${totalResults === 1 ? "result" : "results"} found.`}
        </p>

        <div className="max-h-[min(58vh,440px)] overflow-y-auto px-2 py-2">
          {search.trim().length < MIN_SEARCH_LENGTH && (
            <div className="px-3 py-5">
              <p className="text-sm text-slate-500">
                Search across your workspace
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Enter at least two characters to find matching records.
              </p>
            </div>
          )}

          {search.trim().length >= MIN_SEARCH_LENGTH &&
            debouncedSearch !== search.trim() && (
              <div className="flex items-center gap-2 px-3 py-5 text-xs text-slate-500">
                <LoaderCircle
                  size={14}
                  className="animate-spin text-[#7955C8]"
                />
                Preparing search...
              </div>
            )}

          {canSearch && !isLoading && totalResults === 0 && !hasError && (
            <div className="px-3 py-6">
              <p className="text-sm font-medium text-slate-700">
                No results found
              </p>
              <p className="mt-1 text-xs text-slate-400">
                No matches for &quot;{debouncedSearch}&quot;.
              </p>
            </div>
          )}

          {canSearch && hasError && (
            <div
              role="status"
              className="mx-2 my-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>
                Some search results could not be loaded. Available results are
                shown below.
              </span>
            </div>
          )}

          {canSearch &&
            products.length > 0 &&
            section(
              "Products",
              <Package size={14} />,
              products.map((product) =>
                resultButton(
                  product.id,
                  product.name,
                  product.sku ? `SKU: ${product.sku}` : product.status,
                  "/products",
                ),
              ),
            )}

          {canSearch &&
            customers.length > 0 &&
            section(
              "Customers",
              <Users size={14} />,
              customers.map((customer) => {
                const name =
                  `${customer.firstName} ${customer.lastName}`.trim();

                return resultButton(
                  customer.id,
                  name || customer.company || "Unnamed customer",
                  customer.email || customer.company || "Customer",
                  "/customers",
                );
              }),
            )}

          {canSearch &&
            orders.length > 0 &&
            section(
              "Orders",
              <ShoppingCart size={14} />,
              orders.map((order) =>
                resultButton(
                  order.id,
                  order.orderNumber,
                  order.status,
                  "/orders",
                ),
              ),
            )}

          {canSearch &&
            inventory.length > 0 &&
            section(
              "Inventory",
              <Boxes size={14} />,
              inventory.map((item) =>
                resultButton(
                  item.id,
                  item.name,
                  item.sku
                    ? `SKU: ${item.sku} · ${item.stockStatus.replaceAll("_", " ")}`
                    : item.stockStatus.replaceAll("_", " "),
                  "/inventory",
                ),
              ),
            )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
          <p className="text-[11px] text-slate-400">
            Search across your selected organization
          </p>
          {canSearch && totalResults > 0 && (
            <span className="shrink-0 text-[11px] font-medium text-slate-500">
              {totalResults} {totalResults === 1 ? "result" : "results"}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
