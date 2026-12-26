import type { ReactNode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useSupportTickets: vi.fn(),
  useSupportTicket: vi.fn(),
  useOrganizationMembers: vi.fn(),
  createTicket: vi.fn(),
  addMessage: vi.fn(),
  updateStatus: vi.fn(),
  updatePriority: vi.fn(),
  assignTicket: vi.fn(),
}));

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/hooks/use-organization-management", () => ({
  useOrganizationMembers: mocks.useOrganizationMembers,
}));

vi.mock("@/hooks/use-support", () => ({
  useSupportTickets: mocks.useSupportTickets,
  useSupportTicket: mocks.useSupportTicket,
  useCreateSupportTicket: () => ({ mutateAsync: mocks.createTicket, isPending: false }),
  useAddSupportTicketMessage: () => ({ mutateAsync: mocks.addMessage, isPending: false }),
  useUpdateSupportTicketStatus: () => ({ mutateAsync: mocks.updateStatus, isPending: false }),
  useUpdateSupportTicketPriority: () => ({ mutateAsync: mocks.updatePriority, isPending: false }),
  useAssignSupportTicket: () => ({ mutateAsync: mocks.assignTicket, isPending: false }),
}));

import SupportPage from "./page";

const ticket = {
  id: "ticket-1",
  subject: "Unable to update inventory",
  category: "TECHNICAL" as const,
  priority: "HIGH" as const,
  status: "OPEN" as const,
  requesterId: "user-1",
  assigneeId: null,
  createdAt: "2026-12-26T10:00:00.000Z",
  updatedAt: "2026-12-26T11:00:00.000Z",
  resolvedAt: null,
  requester: {
    id: "user-1",
    name: "Alex Requester",
    email: "alex@example.com",
  },
  assignee: null,
};

const ticketDetails = {
  ...ticket,
  description: "Inventory quantity does not save after adjustment.",
  messages: [
    {
      id: "message-1",
      authorId: "user-1",
      body: "I have tried this several times.",
      isStaffReply: false,
      createdAt: "2026-12-26T10:30:00.000Z",
      author: { id: "user-1", name: "Alex Requester" },
    },
    {
      id: "message-2",
      authorId: "admin-1",
      body: "We are investigating the issue.",
      isStaffReply: true,
      createdAt: "2026-12-26T10:45:00.000Z",
      author: { id: "admin-1", name: "Support Admin" },
    },
  ],
  events: [
    {
      id: "event-1",
      actorId: "user-1",
      type: "CREATED" as const,
      fromValue: null,
      toValue: "OPEN",
      note: null,
      createdAt: "2026-12-26T10:00:00.000Z",
      actor: { id: "user-1", name: "Alex Requester" },
    },
  ],
};

const listResponse = {
  items: [ticket],
  pagination: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
  },
};

const members = [
  {
    id: "membership-1",
    role: "ADMIN" as const,
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
    user: {
      id: "admin-1",
      name: "Support Admin",
      email: "admin@example.com",
      status: "ACTIVE" as const,
    },
  },
];

function configurePage(role: "OWNER" | "ADMIN" | "MANAGER" | "ANALYST" | "MEMBER" = "MEMBER") {
  mocks.useAuth.mockReturnValue({
    user: { id: "user-1", name: "Alex Requester" },
    selectedOrganization: { id: "org-1", role },
  });

  mocks.useSupportTickets.mockReturnValue({
    data: listResponse,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  });

  mocks.useSupportTicket.mockReturnValue({
    data: ticketDetails,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  });

  mocks.useOrganizationMembers.mockReturnValue({
    data: members,
    isPending: false,
    isError: false,
  });

  mocks.createTicket.mockResolvedValue({ id: "ticket-2" });
  mocks.addMessage.mockResolvedValue({});
  mocks.updateStatus.mockResolvedValue({ ticket: ticketDetails, changed: true });
  mocks.updatePriority.mockResolvedValue({ ticket: ticketDetails, changed: true });
  mocks.assignTicket.mockResolvedValue({ ticket: ticketDetails, changed: true });
}

beforeEach(() => {
  vi.clearAllMocks();
  configurePage();
});

afterEach(() => cleanup());

describe("SupportPage", () => {
  it("renders the ticket list and selected conversation", async () => {
    render(<SupportPage />);

    expect(screen.getByRole("heading", { name: "Support" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Your tickets" })).toBeTruthy();
    expect(screen.getAllByText(ticket.subject)).toHaveLength(2);

    await waitFor(() => {
      expect(screen.getByText(ticketDetails.description)).toBeTruthy();
    });

    expect(screen.getByText("We are investigating the issue.")).toBeTruthy();
    expect(screen.getByText("Support team")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Activity history" })).toBeTruthy();
  });

  it("passes selected filters to the ticket query and resets pagination", async () => {
    render(<SupportPage />);

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "IN_PROGRESS" },
    });
    fireEvent.change(screen.getAllByLabelText("Priority")[0], {
      target: { value: "URGENT" },
    });
    fireEvent.change(screen.getAllByLabelText("Category")[0], {
      target: { value: "BILLING" },
    });

    await waitFor(() => {
      const lastCall = mocks.useSupportTickets.mock.calls.at(-1);
      expect(lastCall?.[0]).toBe("org-1");
      expect(lastCall?.[1]).toBe("user-1");
      expect(lastCall?.[2]).toMatchObject({
        page: 1,
        limit: 10,
        status: "IN_PROGRESS",
        priority: "URGENT",
        category: "BILLING",
      });
    });
  });

  it("opens the create form and submits a valid ticket", async () => {
    render(<SupportPage />);

    fireEvent.click(screen.getByRole("button", { name: /New ticket/i }));

    fireEvent.change(screen.getByLabelText("Subject"), {
      target: { value: "Cannot export monthly report" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "The report export fails every time I try." },
    });
    fireEvent.change(screen.getAllByLabelText("Category")[0], {
      target: { value: "BILLING" },
    });
    fireEvent.change(screen.getAllByLabelText("Priority")[0], {
      target: { value: "URGENT" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));

    await waitFor(() => {
      expect(mocks.createTicket).toHaveBeenCalledWith({
        subject: "Cannot export monthly report",
        description: "The report export fails every time I try.",
        category: "BILLING",
        priority: "URGENT",
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your support ticket has been created.",
    );
  });

  it("sends a reply in the selected conversation", async () => {
    render(<SupportPage />);

    await screen.findByText(ticketDetails.description);

    fireEvent.change(screen.getByPlaceholderText("Write your message..."), {
      target: { value: "The issue is still happening." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    await waitFor(() => {
      expect(mocks.addMessage).toHaveBeenCalledWith({
        body: "The issue is still happening.",
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your reply has been added.",
    );
  });

  it("shows management controls only to OWNER and ADMIN", async () => {
    configurePage("ADMIN");
    const { rerender } = render(<SupportPage />);

    await screen.findByText(ticketDetails.description);

    expect(screen.getByLabelText("Update ticket status")).toBeTruthy();
    expect(screen.getByLabelText("Update ticket priority")).toBeTruthy();
    expect(screen.getByLabelText("Assign ticket")).toBeTruthy();
    expect(screen.getByRole("option", { name: /Support Admin/ })).toBeTruthy();

    configurePage("MEMBER");
    rerender(<SupportPage />);

    expect(screen.queryByLabelText("Update ticket status")).toBeNull();
    expect(screen.queryByLabelText("Update ticket priority")).toBeNull();
    expect(screen.queryByLabelText("Assign ticket")).toBeNull();
  });

  it("submits status, priority, and assignment changes for administrators", async () => {
    configurePage("OWNER");
    render(<SupportPage />);

    await screen.findByText(ticketDetails.description);

    fireEvent.change(screen.getByLabelText("Update ticket status"), {
      target: { value: "IN_PROGRESS" },
    });
    await waitFor(() => {
      expect(mocks.updateStatus).toHaveBeenCalledWith({
        status: "IN_PROGRESS",
      });
    });

    fireEvent.change(screen.getByLabelText("Update ticket priority"), {
      target: { value: "URGENT" },
    });
    await waitFor(() => {
      expect(mocks.updatePriority).toHaveBeenCalledWith({
        priority: "URGENT",
      });
    });

    fireEvent.change(screen.getByLabelText("Assign ticket"), {
      target: { value: "admin-1" },
    });
    await waitFor(() => {
      expect(mocks.assignTicket).toHaveBeenCalledWith({
        assigneeId: "admin-1",
      });
    });
  });

  it("disables replies for resolved tickets", async () => {
    mocks.useSupportTicket.mockReturnValue({
      data: {
        ...ticketDetails,
        status: "RESOLVED",
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });

    render(<SupportPage />);

    await screen.findByText(ticketDetails.description);

    expect(screen.queryByRole("button", { name: "Send reply" })).toBeNull();
    expect(
      screen.getByText("This ticket is resolved. Replies are disabled."),
    ).toBeTruthy();
  });

  it("shows the empty state when no tickets match", () => {
    mocks.useSupportTickets.mockReturnValue({
      data: {
        items: [],
        pagination: {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 0,
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });

    render(<SupportPage />);

    expect(screen.getByText("No support tickets found")).toBeTruthy();
    expect(
      screen.getByText("Create a ticket or adjust the filters to see other requests."),
    ).toBeTruthy();
  });
});
