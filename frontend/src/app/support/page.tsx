"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  LifeBuoy,
  MessageSquare,
  Plus,
  Send,
  Ticket,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import { useOrganizationMembers } from "@/hooks/use-organization-management";
import {
  useAddSupportTicketMessage,
  useAssignSupportTicket,
  useCreateSupportTicket,
  useSupportTicket,
  useSupportTickets,
  useUpdateSupportTicketPriority,
  useUpdateSupportTicketStatus,
  type SupportTicketCategory,
  type SupportTicketFilters,
  type SupportTicketPriority,
  type SupportTicketStatus,
  type SupportTicketSummary,
} from "@/hooks/use-support";
import { useAuth } from "@/lib/auth-context";

const STATUSES: SupportTicketStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_ON_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];

const PRIORITIES: SupportTicketPriority[] = [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
];

const CATEGORIES: SupportTicketCategory[] = [
  "TECHNICAL",
  "BILLING",
  "ACCOUNT_ACCESS",
  "FEATURE_REQUEST",
  "OTHER",
];

const PAGE_SIZE = 10;

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusStyle(status: SupportTicketStatus) {
  switch (status) {
    case "OPEN":
      return "bg-amber-50 text-amber-800";
    case "IN_PROGRESS":
      return "bg-[#F1ECFA] text-[#6247AA]";
    case "WAITING_ON_CUSTOMER":
      return "bg-orange-50 text-orange-800";
    case "RESOLVED":
      return "bg-emerald-50 text-emerald-800";
    case "CLOSED":
      return "bg-slate-100 text-slate-600";
  }
}

function priorityStyle(priority: SupportTicketPriority) {
  switch (priority) {
    case "URGENT":
      return "bg-rose-50 text-rose-700";
    case "HIGH":
      return "bg-orange-50 text-orange-700";
    case "NORMAL":
      return "bg-slate-100 text-slate-700";
    case "LOW":
      return "bg-emerald-50 text-emerald-700";
  }
}

function SupportContent() {
  const { user, selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;
  const userId = user?.id ?? null;
  const canManage =
    selectedOrganization?.role === "OWNER" ||
    selectedOrganization?.role === "ADMIN";

  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [newCategory, setNewCategory] =
    useState<SupportTicketCategory>("OTHER");
  const [newPriority, setNewPriority] =
    useState<SupportTicketPriority>("NORMAL");
  const [reply, setReply] = useState("");
  const [feedback, setFeedback] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const filters = useMemo<SupportTicketFilters>(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(statusFilter
        ? { status: statusFilter as SupportTicketStatus }
        : {}),
      ...(priorityFilter
        ? { priority: priorityFilter as SupportTicketPriority }
        : {}),
      ...(categoryFilter
        ? { category: categoryFilter as SupportTicketCategory }
        : {}),
    }),
    [page, statusFilter, priorityFilter, categoryFilter],
  );

  const ticketsQuery = useSupportTickets(
    organizationId,
    userId,
    filters,
  );
  const tickets = useMemo(() => ticketsQuery.data?.items ?? [], [ticketsQuery.data?.items]);
  const activeTicketId =
    selectedTicketId && tickets.some((ticket) => ticket.id === selectedTicketId)
      ? selectedTicketId
      : (tickets[0]?.id ?? null);
  const ticketQuery = useSupportTicket(
    organizationId,
    userId,
    activeTicketId,
  );
  const membersQuery = useOrganizationMembers(
    canManage ? organizationId : null,
  );

  const createTicket = useCreateSupportTicket(
    organizationId ?? "",
    userId ?? "",
  );
  const addMessage = useAddSupportTicketMessage(
    organizationId ?? "",
    userId ?? "",
    activeTicketId ?? "",
  );
  const updateStatus = useUpdateSupportTicketStatus(
    organizationId ?? "",
    userId ?? "",
    activeTicketId ?? "",
  );
  const updatePriority = useUpdateSupportTicketPriority(
    organizationId ?? "",
    userId ?? "",
    activeTicketId ?? "",
  );
  const assignTicket = useAssignSupportTicket(
    organizationId ?? "",
    userId ?? "",
    activeTicketId ?? "",
  );

  const pagination = ticketsQuery.data?.pagination;
  const selectedTicket = ticketQuery.data;

  function clearFeedback() {
    setFeedback("");
    setErrorMessage("");
  }

  async function handleCreateTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();

    try {
      const created = await createTicket.mutateAsync({
        subject: subject.trim(),
        description: description.trim(),
        category: newCategory,
        priority: newPriority,
      });

      setSubject("");
      setDescription("");
      setNewCategory("OTHER");
      setNewPriority("NORMAL");
      setShowCreateForm(false);
      setSelectedTicketId(created.id);
      setPage(1);
      setFeedback("Your support ticket has been created.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your support ticket.",
      );
    }
  }

  async function handleReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTicketId || !reply.trim()) return;

    clearFeedback();

    try {
      await addMessage.mutateAsync({ body: reply.trim() });
      setReply("");
      setFeedback("Your reply has been added.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to send your reply.",
      );
    }
  }

  async function handleStatusChange(status: SupportTicketStatus) {
    if (!activeTicketId) return;
    clearFeedback();

    try {
      await updateStatus.mutateAsync({ status });
      setFeedback("Ticket status updated.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to update status.",
      );
    }
  }

  async function handlePriorityChange(priority: SupportTicketPriority) {
    if (!activeTicketId) return;
    clearFeedback();

    try {
      await updatePriority.mutateAsync({ priority });
      setFeedback("Ticket priority updated.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to update priority.",
      );
    }
  }

  async function handleAssigneeChange(assigneeId: string) {
    if (!activeTicketId) return;
    clearFeedback();

    try {
      await assignTicket.mutateAsync({
        assigneeId: assigneeId || null,
      });
      setFeedback("Ticket assignment updated.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to update assignment.",
      );
    }
  }

  const isClosed =
    selectedTicket?.status === "CLOSED" ||
    selectedTicket?.status === "RESOLVED";

  return (
    <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-6 w-6 text-[#7955C8]" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Support
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Create support requests and track conversations with your support team.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            clearFeedback();
            setShowCreateForm((current) => !current);
          }}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA]"
        >
          <Plus size={16} />
          New ticket
        </button>
      </header>

      {feedback && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {feedback}
        </p>
      )}
      {errorMessage && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMessage}
        </p>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreateTicket}
          className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm"
        >
          <div>
            <h2 className="font-semibold text-slate-900">
              Create a support ticket
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Describe the issue and our team will follow up in this conversation.
            </p>
          </div>

          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            Subject
            <input
              required
              minLength={5}
              maxLength={200}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Briefly describe your issue"
              className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            Description
            <textarea
              required
              minLength={10}
              maxLength={10000}
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Include relevant details, steps to reproduce, or what you expected to happen."
              className="w-full rounded-lg border border-slate-200 p-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Category
              <select
                value={newCategory}
                onChange={(event) =>
                  setNewCategory(event.target.value as SupportTicketCategory)
                }
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {formatLabel(category)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium text-slate-700">
              Priority
              <select
                value={newPriority}
                onChange={(event) =>
                  setNewPriority(event.target.value as SupportTicketPriority)
                }
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3"
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {formatLabel(priority)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                createTicket.isPending ||
                subject.trim().length < 5 ||
                description.trim().length < 10
              }
              className="h-10 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createTicket.isPending ? "Creating..." : "Submit ticket"}
            </button>
          </div>
        </form>
      )}

      <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Ticket size={18} className="text-[#7955C8]" />
          <h2 className="font-semibold text-slate-900">Your tickets</h2>
          {pagination && (
            <span className="text-xs text-slate-400">
              {pagination.total} total
            </span>
          )}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-medium text-slate-500">
            Status
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700"
            >
              <option value="">All statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {formatLabel(status)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-500">
            Priority
            <select
              value={priorityFilter}
              onChange={(event) => {
                setPriorityFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700"
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {formatLabel(priority)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-500">
            Category
            <select
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {formatLabel(category)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {ticketsQuery.isPending || ticketsQuery.isError ? (
          <DataFetchState
            status={ticketsQuery.isPending ? "loading" : "error"}
            variant="standard"
            loadingMessage="Loading support tickets..."
            errorTitle="Unable to load tickets"
            errorMessage="Your support tickets could not be retrieved."
            errorIcon={<AlertCircle size={22} />}
            onRetry={() => void ticketsQuery.refetch()}
          />
        ) : tickets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-5 py-12 text-center">
            <CircleHelp className="mx-auto h-8 w-8 text-slate-300" />
            <h3 className="mt-3 font-semibold text-slate-800">
              No support tickets found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Create a ticket or adjust the filters to see other requests.
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {tickets.map((ticket: SupportTicketSummary) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => {
                    setSelectedTicketId(ticket.id);
                    clearFeedback();
                  }}
                  aria-pressed={activeTicketId === ticket.id}
                  className={`w-full rounded-lg px-3 py-4 text-left transition hover:bg-slate-50 ${
                    activeTicketId === ticket.id
                      ? "bg-[#F7F4FC] ring-1 ring-[#7955C8]/20"
                      : ""
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {ticket.subject}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {ticket.requester.name} · {formatLabel(ticket.category)} · Updated{" "}
                        {formatDate(ticket.updatedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${priorityStyle(ticket.priority)}`}
                      >
                        {formatLabel(ticket.priority)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(ticket.status)}`}
                      >
                        {formatLabel(ticket.status)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Page {pagination?.page ?? page} of {Math.max(1, pagination?.totalPages ?? 1)}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={!pagination || page >= pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {activeTicketId && (
        <section className="rounded-xl border border-border bg-white shadow-sm">
          {ticketQuery.isPending || ticketQuery.isError ? (
            <DataFetchState
              status={ticketQuery.isPending ? "loading" : "error"}
              variant="compact"
              loadingMessage="Loading ticket conversation..."
              errorTitle="Unable to load ticket"
              errorMessage="This ticket conversation could not be retrieved. It may no longer be available to your account."
              errorIcon={<AlertCircle size={20} />}
              onRetry={() => void ticketQuery.refetch()}
            />
          ) : selectedTicket ? (
            <div className="divide-y divide-slate-100">
              <div className="space-y-4 p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Ticket conversation
                    </p>
                    <h2 className="mt-1 break-words text-lg font-semibold text-slate-900">
                      {selectedTicket.subject}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Opened by {selectedTicket.requester.name} ·{" "}
                      {formatDate(selectedTicket.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(selectedTicket.status)}`}
                    >
                      {formatLabel(selectedTicket.status)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${priorityStyle(selectedTicket.priority)}`}
                    >
                      {formatLabel(selectedTicket.priority)}
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Category</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {formatLabel(selectedTicket.category)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Requester</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {selectedTicket.requester.name}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Assignee</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {selectedTicket.assignee?.name ?? "Unassigned"}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="grid gap-3 rounded-lg border border-[#E8E1F5] bg-[#FAF8FD] p-4 sm:grid-cols-3">
                    <label className="space-y-1 text-xs font-medium text-slate-600">
                      Update status
                      <select
                        aria-label="Update ticket status"
                        value={selectedTicket.status}
                        disabled={updateStatus.isPending}
                        onChange={(event) =>
                          void handleStatusChange(
                            event.target.value as SupportTicketStatus,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {formatLabel(status)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium text-slate-600">
                      Update priority
                      <select
                        aria-label="Update ticket priority"
                        value={selectedTicket.priority}
                        disabled={updatePriority.isPending}
                        onChange={(event) =>
                          void handlePriorityChange(
                            event.target.value as SupportTicketPriority,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                      >
                        {PRIORITIES.map((priority) => (
                          <option key={priority} value={priority}>
                            {formatLabel(priority)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium text-slate-600">
                      Assign ticket
                      <select
                        aria-label="Assign ticket"
                        value={selectedTicket.assigneeId ?? ""}
                        disabled={assignTicket.isPending || membersQuery.isPending}
                        onChange={(event) =>
                          void handleAssigneeChange(event.target.value)
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                      >
                        <option value="">Unassigned</option>
                        {membersQuery.data?.map((member) => (
                          <option key={member.user.id} value={member.user.id}>
                            {member.user.name} ({formatLabel(member.role)})
                          </option>
                        ))}
                      </select>
                    </label>
                    {membersQuery.isError && (
                      <p role="alert" className="text-xs text-rose-700 sm:col-span-3">
                        Organization members could not be loaded, so assignment is unavailable.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-4 p-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Conversation
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Ticket description and replies appear in chronological order.
                  </p>
                </div>

                <article className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-800">
                      {selectedTicket.requester.name}
                    </p>
                    <span className="text-xs text-slate-400">
                      Original request
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {selectedTicket.description}
                  </p>
                </article>

                {selectedTicket.messages.map((message) => (
                  <article
                    key={message.id}
                    className={`rounded-lg border p-4 ${
                      message.isStaffReply
                        ? "border-[#E8E1F5] bg-[#FAF8FD]"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {message.author.name}
                        </p>
                        {message.isStaffReply && (
                          <span className="rounded-full bg-[#F1ECFA] px-2 py-0.5 text-[10px] font-semibold text-[#6247AA]">
                            Support team
                          </span>
                        )}
                      </div>
                      <time className="text-xs text-slate-400">
                        {formatDate(message.createdAt)}
                      </time>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {message.body}
                    </p>
                  </article>
                ))}

                {selectedTicket.messages.length === 0 && (
                  <p className="py-3 text-center text-sm text-slate-400">
                    No replies yet.
                  </p>
                )}
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-center gap-2">
                  <Clock3 size={16} className="text-slate-400" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Activity history
                  </h3>
                </div>
                {selectedTicket.events.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No additional activity recorded.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {selectedTicket.events.map((event) => (
                      <li key={event.id} className="flex gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F1ECFA] text-[#7955C8]">
                          {event.type === "CREATED" ? (
                            <Plus size={14} />
                          ) : event.type === "ASSIGNED" ? (
                            <Ticket size={14} />
                          ) : event.type === "PRIORITY_CHANGED" ? (
                            <ArrowUp size={14} />
                          ) : (
                            <CheckCircle2 size={14} />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-700">
                            <span className="font-medium">
                              {event.actor.name}
                            </span>{" "}
                            {formatLabel(event.type).toLowerCase()}
                            {event.fromValue || event.toValue
                              ? `: ${event.fromValue ? formatLabel(event.fromValue) : "—"} → ${event.toValue ? formatLabel(event.toValue) : "—"}`
                              : ""}
                          </p>
                          {event.note && (
                            <p className="mt-1 text-sm text-slate-500">
                              {event.note}
                            </p>
                          )}
                          <time className="mt-1 block text-xs text-slate-400">
                            {formatDate(event.createdAt)}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="p-5">
                {isClosed ? (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                    This ticket is {selectedTicket.status.toLowerCase()}. Replies are disabled.
                  </p>
                ) : (
                  <form onSubmit={handleReply} className="space-y-3">
                    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                      <span className="flex items-center gap-2">
                        <MessageSquare size={16} className="text-[#7955C8]" />
                        Add a reply
                      </span>
                      <textarea
                        required
                        minLength={1}
                        maxLength={10000}
                        rows={4}
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        placeholder="Write your message..."
                        className="w-full rounded-lg border border-slate-200 p-3 font-normal outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
                      />
                    </label>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={addMessage.isPending || !reply.trim()}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send size={15} />
                        {addMessage.isPending ? "Sending..." : "Send reply"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}

export default function SupportPage() {
  return (
    <AppShell>
      <SupportContent />
    </AppShell>
  );
}
