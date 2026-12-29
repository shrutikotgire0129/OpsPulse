import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api";
import {
  useSupportTickets,
  useSupportTicket,
  useCreateSupportTicket,
  useAddSupportTicketMessage,
  useUpdateSupportTicketStatus,
  useUpdateSupportTicketPriority,
  useAssignSupportTicket,
} from "@/hooks/use-support";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

function createWrapper(queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false },
  },
})) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

const listResponse = {
  items: [],
  pagination: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  },
};

const ticketDetails = {
  id: "ticket/123",
  subject: "Cannot access dashboard",
  description: "Dashboard access is failing.",
  category: "TECHNICAL" as const,
  priority: "HIGH" as const,
  status: "OPEN" as const,
  requesterId: "user-1",
  assigneeId: null,
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
  resolvedAt: null,
  requester: {
    id: "user-1",
    name: "Requester",
    email: "requester@example.com",
  },
  assignee: null,
  messages: [],
  events: [],
};

describe("support hooks", () => {
  beforeEach(() => {
    mockedApiRequest.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("fetches tickets with default pagination and organization scope", async () => {
    mockedApiRequest.mockResolvedValueOnce(listResponse);

    const { result } = renderHook(
      () => useSupportTickets("org-1", "user-1"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support?page=1&limit=20",
      expect.objectContaining({ organizationId: "org-1" }),
    );
  });

  it("applies ticket filters and pagination", async () => {
    mockedApiRequest.mockResolvedValueOnce(listResponse);

    const { result } = renderHook(
      () => useSupportTickets("org-1", "user-1", {
        page: 2,
        limit: 10,
        status: "IN_PROGRESS",
        priority: "URGENT",
        category: "TECHNICAL",
      }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support?page=2&limit=10&status=IN_PROGRESS&priority=URGENT&category=TECHNICAL",
      expect.objectContaining({ organizationId: "org-1" }),
    );
  });

  it("does not fetch tickets when organization or user is missing", () => {
    const { result } = renderHook(
      () => useSupportTickets(null, "user-1"),
      { wrapper: createWrapper() },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("respects the explicit disabled flag for ticket lists", () => {
    const { result } = renderHook(
      () => useSupportTickets("org-1", "user-1", {}, false),
      { wrapper: createWrapper() },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("fetches ticket details using an encoded ticket ID", async () => {
    mockedApiRequest.mockResolvedValueOnce(ticketDetails);

    const { result } = renderHook(
      () => useSupportTicket("org-1", "user-1", "ticket/123"),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket%2F123",
      expect.objectContaining({ organizationId: "org-1" }),
    );
  });

  it("does not fetch ticket details when required identifiers are missing", () => {
    const { result } = renderHook(
      () => useSupportTicket("org-1", "user-1", null),
      { wrapper: createWrapper() },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("respects the explicit disabled flag for ticket details", () => {
    const { result } = renderHook(
      () => useSupportTicket("org-1", "user-1", "ticket-1", false),
      { wrapper: createWrapper() },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiRequest).not.toHaveBeenCalled();
  });

  it("creates a ticket and invalidates organization support queries", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    mockedApiRequest.mockResolvedValueOnce(ticketDetails);

    const { result } = renderHook(
      () => useCreateSupportTicket("org-1", "user-1"),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        subject: "Cannot access dashboard",
        description: "Dashboard access is failing.",
        category: "TECHNICAL",
        priority: "HIGH",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support",
      {
        method: "POST",
        organizationId: "org-1",
        body: {
          subject: "Cannot access dashboard",
          description: "Dashboard access is failing.",
          category: "TECHNICAL",
          priority: "HIGH",
        },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["support", "org-1", "user-1"],
    });
  });

  it("adds a message and invalidates support list and ticket detail", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    mockedApiRequest.mockResolvedValueOnce({
      id: "message-1",
      authorId: "user-1",
      body: "Additional information",
      isStaffReply: false,
      createdAt: "2026-12-28T10:00:00.000Z",
      author: { id: "user-1", name: "Requester" },
    });

    const { result } = renderHook(
      () => useAddSupportTicketMessage("org-1", "user-1", "ticket/123"),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({ body: "Additional information" });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket%2F123/messages",
      {
        method: "POST",
        organizationId: "org-1",
        body: { body: "Additional information" },
      },
    );

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["support", "org-1", "user-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["support", "org-1", "user-1", "detail", "ticket/123"],
    });
  });

  it("updates ticket status and invalidates support queries", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    mockedApiRequest.mockResolvedValueOnce({
      ticket: ticketDetails,
      changed: true,
    });

    const { result } = renderHook(
      () => useUpdateSupportTicketStatus("org-1", "user-1", "ticket-1"),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        status: "IN_PROGRESS",
        note: "Investigation started",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket-1/status",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: {
          status: "IN_PROGRESS",
          note: "Investigation started",
        },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it("updates ticket priority and invalidates support queries", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    mockedApiRequest.mockResolvedValueOnce({
      ticket: ticketDetails,
      changed: true,
    });

    const { result } = renderHook(
      () => useUpdateSupportTicketPriority("org-1", "user-1", "ticket-1"),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        priority: "URGENT",
        note: "Production impact",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket-1/priority",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: {
          priority: "URGENT",
          note: "Production impact",
        },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it("assigns a ticket and invalidates support queries", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    mockedApiRequest.mockResolvedValueOnce({
      ticket: ticketDetails,
      changed: true,
    });

    const { result } = renderHook(
      () => useAssignSupportTicket("org-1", "user-1", "ticket-1"),
      { wrapper: createWrapper(queryClient) },
    );

    await act(async () => {
      await result.current.mutateAsync({
        assigneeId: "staff-1",
        note: "Assigning to support",
      });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket-1/assignee",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: {
          assigneeId: "staff-1",
          note: "Assigning to support",
        },
      },
    );
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it("supports unassigning a ticket by passing a null assignee", async () => {
    mockedApiRequest.mockResolvedValueOnce({
      ticket: ticketDetails,
      changed: true,
    });

    const { result } = renderHook(
      () => useAssignSupportTicket("org-1", "user-1", "ticket-1"),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.mutateAsync({ assigneeId: null });
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/support/ticket-1/assignee",
      {
        method: "PATCH",
        organizationId: "org-1",
        body: { assigneeId: null },
      },
    );
  });
});
