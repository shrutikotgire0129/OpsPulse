"use client";

import { useState, type FormEvent } from "react";
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/lib/auth-context";
import {
  useCustomers,
  type CreateCustomerInput,
  type Customer,
  type CustomerSortField,
  type CustomerStatus,
  type CustomersFilters,
  type UpdateCustomerInput,
} from "@/hooks/use-customers";

const INITIAL_FILTERS: CustomersFilters = {
  page: 1,
  limit: 10,
  search: "",
  status: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

const STATUS_STYLES: Record<CustomerStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  ARCHIVED: "bg-slate-100 text-slate-600",
};

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10";

const LABEL_CLASS = "mb-1.5 block text-xs font-medium text-slate-600";

type CustomerAction = {
  customer: Customer;
  action: "archive" | "restore" | "delete";
};

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getCustomerName(customer: Customer) {
  return `${customer.firstName} ${customer.lastName}`;
}

export default function CustomersPage() {
  const { selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;

  const [filters, setFilters] = useState<CustomersFilters>(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [pendingAction, setPendingAction] = useState<CustomerAction | null>(
    null,
  );

  const customers = useCustomers(organizationId, filters);

  const canManageCustomers =
    selectedOrganization?.role === "OWNER" ||
    selectedOrganization?.role === "ADMIN" ||
    selectedOrganization?.role === "MANAGER";

  function updateFilter<K extends keyof CustomersFilters>(
    key: K,
    value: CustomersFilters[K],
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
      sortBy: sortBy as CustomerSortField,
      sortOrder: sortOrder as "asc" | "desc",
      page: 1,
    }));
  }

  async function handleCreateCustomer(input: CreateCustomerInput) {
    await customers.create(input);
    setIsCreateOpen(false);
    setFilters(INITIAL_FILTERS);
    setSearchInput("");
  }

  async function handleUpdateCustomer(
    customerId: string,
    input: UpdateCustomerInput,
  ) {
    await customers.update(customerId, input);
    setEditingCustomer(null);
  }

  async function handleConfirmAction() {
    if (!pendingAction) return;

    const { customer, action } = pendingAction;

    try {
      if (action === "archive") {
        await customers.archive(customer.id);
      } else if (action === "restore") {
        await customers.restore(customer.id);
      } else {
        await customers.remove(customer.id);
      }

      setPendingAction(null);
    } catch {
      // The hook exposes the structured API error in the confirmation dialog.
    }
  }

  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;

  const hasActiveFilters = Boolean(filters.search || filters.status);

  return (
    <AppShell>
      <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Users className="h-4 w-4" />
              <span>Commerce</span>
              <span>/</span>
              <span className="text-slate-700">Customers</span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
              Customers
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage customer profiles, contact details, and relationships.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!canManageCustomers && (
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500">
                Read-only access
              </span>
            )}

            {canManageCustomers && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-medium text-white transition hover:bg-[#6247AA]"
              >
                <Plus className="h-4 w-4" />
                Add customer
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
                  placeholder="Search by name, company, email or phone..."
                  aria-label="Search customers"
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

              <label className="flex flex-1 flex-col gap-1 sm:max-w-[180px]">
                <span className="text-xs text-slate-500">Status</span>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    updateFilter(
                      "status",
                      event.target.value as CustomerStatus | "",
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">All statuses</option>
                  <option value="ACTIVE">Active</option>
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
                    <option value="firstName:asc">First name: A to Z</option>
                    <option value="firstName:desc">First name: Z to A</option>
                    <option value="lastName:asc">Last name: A to Z</option>
                    <option value="lastName:desc">Last name: Z to A</option>
                    <option value="company:asc">Company: A to Z</option>
                    <option value="company:desc">Company: Z to A</option>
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
                Customer directory
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {customers.status === "success"
                  ? `${customers.data.pagination.total} customers found`
                  : "Your organization's customers"}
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

          {customers.status === "loading" && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
              <RefreshCw className="h-6 w-6 animate-spin text-[#7955C8]" />
              <p className="text-sm text-slate-500">Loading customers...</p>
            </div>
          )}

          {customers.status === "error" && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
              <div className="rounded-full bg-red-50 p-3 text-red-600">
                <Users className="h-6 w-6" />
              </div>

              <div>
                <h3 className="font-medium text-slate-900">
                  Unable to load customers
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {customers.error.message}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Error code: {customers.error.code}
                </p>
              </div>

              <button
                type="button"
                onClick={customers.retry}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            </div>
          )}

          {customers.status === "success" &&
            customers.data.items.length === 0 && (
              <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                <div className="rounded-full bg-[#F1ECFA] p-4 text-[#7955C8]">
                  <Users className="h-7 w-7" />
                </div>

                <h3 className="mt-4 font-semibold text-slate-900">
                  {hasActiveFilters
                    ? "No matching customers"
                    : "No customers yet"}
                </h3>

                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  {hasActiveFilters
                    ? "Try changing your search or filters to find customers."
                    : "Customers added to your organization will appear here."}
                </p>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-lg px-4 py-2 text-sm font-medium text-[#7955C8] hover:bg-[#F1ECFA]"
                  >
                    Clear filters
                  </button>
                )}

                {!hasActiveFilters && canManageCustomers && (
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(true)}
                    className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-medium text-white hover:bg-[#6247AA]"
                  >
                    <Plus className="h-4 w-4" />
                    Add customer
                  </button>
                )}
              </div>
            )}

          {customers.status === "success" &&
            customers.data.items.length > 0 && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70">
                        {[
                          "Customer",
                          "Company",
                          "Contact",
                          "Orders",
                          "Addresses",
                          "Status",
                          "Created",
                          ...(canManageCustomers ? ["Actions"] : []),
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
                      {customers.data.items.map((customer) => (
                        <tr
                          key={customer.id}
                          className="transition hover:bg-slate-50/70"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1ECFA] text-sm font-semibold text-[#7955C8]">
                                {customer.firstName.charAt(0).toUpperCase()}
                                {customer.lastName.charAt(0).toUpperCase()}
                              </div>

                              <div>
                                <div className="font-medium text-slate-900">
                                  {getCustomerName(customer)}
                                </div>
                                <div className="mt-1 text-xs text-slate-400">
                                  {customer.id}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4 text-sm text-slate-600">
                            {customer.company || "—"}
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex items-center gap-1.5 text-sm text-slate-700">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{customer.email || "—"}</span>
                            </div>
                            {customer.phone && (
                              <div className="mt-1 text-xs text-slate-400">
                                {customer.phone}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-4 text-sm tabular-nums text-slate-600">
                            {customer._count.orders}
                          </td>

                          <td className="px-4 py-4 text-sm tabular-nums text-slate-600">
                            {customer._count.addresses}
                          </td>

                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[customer.status]}`}
                            >
                              {customer.status.charAt(0) +
                                customer.status.slice(1).toLowerCase()}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-sm text-slate-500">
                            {formatDate(customer.createdAt)}
                          </td>

                          {canManageCustomers && (
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingCustomer(customer)}
                                  title="Edit customer"
                                  aria-label={`Edit ${getCustomerName(customer)}`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#7955C8] transition hover:bg-[#F1ECFA]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit
                                </button>

                                {customer.status === "ACTIVE" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({
                                        customer,
                                        action: "archive",
                                      })
                                    }
                                    title="Archive customer"
                                    aria-label={`Archive ${getCustomerName(customer)}`}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                                  >
                                    <Archive className="h-3.5 w-3.5" />
                                    Archive
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({
                                        customer,
                                        action: "restore",
                                      })
                                    }
                                    title="Restore customer"
                                    aria-label={`Restore ${getCustomerName(customer)}`}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-50"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Restore
                                  </button>
                                )}

                                {customer._count.orders === 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({
                                        customer,
                                        action: "delete",
                                      })
                                    }
                                    title="Delete customer"
                                    aria-label={`Delete ${getCustomerName(customer)}`}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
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
                    {(customers.data.pagination.page - 1) *
                      customers.data.pagination.limit +
                      1}{" "}
                    to{" "}
                    {Math.min(
                      customers.data.pagination.page *
                        customers.data.pagination.limit,
                      customers.data.pagination.total,
                    )}{" "}
                    of {customers.data.pagination.total} customers
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!customers.data.pagination.hasPreviousPage}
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
                      Page {customers.data.pagination.page} of{" "}
                      {customers.data.pagination.totalPages}
                    </span>

                    <button
                      type="button"
                      disabled={!customers.data.pagination.hasNextPage}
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
          <CustomerFormDialog
            mode="create"
            createStatus={customers.createStatus}
            createError={customers.createError?.message ?? null}
            onClose={() => setIsCreateOpen(false)}
            onSubmit={(input) =>
              handleCreateCustomer(input as CreateCustomerInput)
            }
          />
        )}

        {editingCustomer && (
          <CustomerFormDialog
            key={editingCustomer.id}
            mode="edit"
            customer={editingCustomer}
            updateStatus={customers.updateStatus}
            updateError={customers.updateError?.message ?? null}
            onClose={() => setEditingCustomer(null)}
            onSubmit={(input) =>
              handleUpdateCustomer(editingCustomer.id, input)
            }
          />
        )}

        {pendingAction && (
          <CustomerActionDialog
            customer={pendingAction.customer}
            action={pendingAction.action}
            actionStatus={
              pendingAction.action === "delete"
                ? customers.deleteStatus
                : customers.updateStatus
            }
            actionError={
              pendingAction.action === "delete"
                ? (customers.deleteError?.message ?? null)
                : (customers.updateError?.message ?? null)
            }
            onClose={() => setPendingAction(null)}
            onConfirm={handleConfirmAction}
          />
        )}
      </main>
    </AppShell>
  );
}

interface CustomerFormDialogProps {
  mode: "create" | "edit";
  customer?: Customer;
  createStatus?: "idle" | "loading" | "success" | "error";
  createError?: string | null;
  updateStatus?: "idle" | "loading" | "success" | "error";
  updateError?: string | null;
  onClose: () => void;
  onSubmit: (input: CreateCustomerInput | UpdateCustomerInput) => Promise<void>;
}

function CustomerFormDialog({
  mode,
  customer,
  createStatus = "idle",
  createError = null,
  updateStatus = "idle",
  updateError = null,
  onClose,
  onSubmit,
}: CustomerFormDialogProps) {
  const [firstName, setFirstName] = useState(customer?.firstName ?? "");
  const [lastName, setLastName] = useState(customer?.lastName ?? "");
  const [company, setCompany] = useState(customer?.company ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [status, setStatus] = useState<CustomerStatus>(
    customer?.status ?? "ACTIVE",
  );
  const [formError, setFormError] = useState<string | null>(null);

  const isSubmitting =
    mode === "create" ? createStatus === "loading" : updateStatus === "loading";

  const apiError = mode === "create" ? createError : updateError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const normalizedFirstName = firstName.trim();
    const normalizedLastName = lastName.trim();
    const normalizedCompany = company.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const normalizedNotes = notes.trim();

    if (normalizedFirstName.length < 1 || normalizedFirstName.length > 100) {
      setFormError("First name must contain between 1 and 100 characters.");
      return;
    }

    if (normalizedLastName.length < 1 || normalizedLastName.length > 100) {
      setFormError("Last name must contain between 1 and 100 characters.");
      return;
    }

    if (normalizedCompany.length > 160) {
      setFormError("Company name cannot exceed 160 characters.");
      return;
    }

    if (normalizedEmail.length > 320) {
      setFormError("Email cannot exceed 320 characters.");
      return;
    }

    if (
      normalizedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      setFormError("Enter a valid email address.");
      return;
    }

    if (normalizedPhone.length > 30) {
      setFormError("Phone number cannot exceed 30 characters.");
      return;
    }

    if (normalizedNotes.length > 5000) {
      setFormError("Notes cannot exceed 5000 characters.");
      return;
    }

    if (mode === "create") {
      const input: CreateCustomerInput = {
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
        status,
      };

      if (normalizedCompany) input.company = normalizedCompany;
      if (normalizedEmail) input.email = normalizedEmail;
      if (normalizedPhone) input.phone = normalizedPhone;
      if (normalizedNotes) input.notes = normalizedNotes;

      try {
        await onSubmit(input);
      } catch {
        // The hook exposes the API error in the dialog.
      }

      return;
    }

    const input: UpdateCustomerInput = {
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
      company: normalizedCompany || null,
      email: normalizedEmail || null,
      phone: normalizedPhone || null,
      notes: normalizedNotes || null,
      status,
    };

    try {
      await onSubmit(input);
    } catch {
      // The hook exposes the API error in the dialog.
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
        aria-labelledby="customer-form-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="customer-form-title"
              className="text-lg font-semibold text-slate-900"
            >
              {mode === "create" ? "Add customer" : "Edit customer"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === "create"
                ? "Add a new customer to your organization."
                : `Update the details for ${getCustomerName(customer!)}.`}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="customer-first-name" className={LABEL_CLASS}>
                First name <span className="text-red-500">*</span>
              </label>
              <input
                id="customer-first-name"
                autoFocus
                required
                minLength={1}
                maxLength={100}
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                placeholder="e.g. John"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="customer-last-name" className={LABEL_CLASS}>
                Last name <span className="text-red-500">*</span>
              </label>
              <input
                id="customer-last-name"
                required
                minLength={1}
                maxLength={100}
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                placeholder="e.g. Smith"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="customer-company" className={LABEL_CLASS}>
                Company
              </label>
              <input
                id="customer-company"
                maxLength={160}
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                placeholder="Company name"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="customer-email" className={LABEL_CLASS}>
                Email address
              </label>
              <input
                id="customer-email"
                type="email"
                maxLength={320}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="customer-phone" className={LABEL_CLASS}>
                Phone number
              </label>
              <input
                id="customer-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="Enter phone number"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="customer-status" className={LABEL_CLASS}>
                Status
              </label>
              <select
                id="customer-status"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as CustomerStatus)
                }
                className={INPUT_CLASS}
              >
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="customer-notes" className={LABEL_CLASS}>
              Notes
            </label>
            <textarea
              id="customer-notes"
              rows={4}
              maxLength={5000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Additional customer information..."
              className="w-full resize-y rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
            />
          </div>

          {(formError || apiError) && (
            <div
              role="alert"
              className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {formError || apiError}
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
              {isSubmitting
                ? mode === "create"
                  ? "Creating..."
                  : "Saving..."
                : mode === "create"
                  ? "Create customer"
                  : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

interface CustomerActionDialogProps {
  customer: Customer;
  action: "archive" | "restore" | "delete";
  actionStatus: "idle" | "loading" | "success" | "error";
  actionError: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function CustomerActionDialog({
  customer,
  action,
  actionStatus,
  actionError,
  onClose,
  onConfirm,
}: CustomerActionDialogProps) {
  const isSubmitting = actionStatus === "loading";

  const config = {
    archive: {
      title: "Archive customer?",
      description:
        "This customer will no longer be treated as active. Their profile and existing order history will be preserved.",
      button: "Archive customer",
      loading: "Archiving...",
      icon: <Archive className="h-5 w-5" />,
      iconStyle: "bg-amber-50 text-amber-700",
      buttonStyle: "bg-slate-800 hover:bg-slate-700",
    },
    restore: {
      title: "Restore customer?",
      description:
        "This customer will be moved back to Active status and will be available in your active customer records.",
      button: "Restore customer",
      loading: "Restoring...",
      icon: <RefreshCw className="h-5 w-5" />,
      iconStyle: "bg-emerald-50 text-emerald-700",
      buttonStyle: "bg-[#7955C8] hover:bg-[#6247AA]",
    },
    delete: {
      title: "Delete customer permanently?",
      description:
        "This will permanently remove this customer record. This action cannot be undone.",
      button: "Delete customer",
      loading: "Deleting...",
      icon: <Trash2 className="h-5 w-5" />,
      iconStyle: "bg-red-50 text-red-700",
      buttonStyle: "bg-red-600 hover:bg-red-700",
    },
  }[action];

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
        aria-labelledby="customer-action-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full ${config.iconStyle}`}
        >
          {config.icon}
        </div>

        <h2
          id="customer-action-title"
          className="mt-4 text-lg font-semibold text-slate-900"
        >
          {config.title}
        </h2>

        <p className="mt-2 text-sm leading-6 text-slate-600">
          {config.description}
        </p>

        <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5">
          <p className="text-sm font-medium text-slate-800">
            {getCustomerName(customer)}
          </p>
          {customer.email && (
            <p className="mt-1 text-xs text-slate-500">{customer.email}</p>
          )}
        </div>

        {action === "archive" && customer._count.orders > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            This customer has {customer._count.orders} order(s). Archiving
            preserves their order history.
          </p>
        )}

        {action === "delete" && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            Only customers without orders can be deleted. Customers with order
            history should be archived instead.
          </p>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {actionError}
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
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${config.buttonStyle}`}
          >
            {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" />}
            {isSubmitting ? config.loading : config.button}
          </button>
        </div>
      </section>
    </div>
  );
}
