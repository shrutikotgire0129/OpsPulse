import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiRequest } from "@/lib/api";

export type SupportTicketStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_ON_CUSTOMER"
  | "RESOLVED"
  | "CLOSED";

export type SupportTicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type SupportTicketCategory =
  | "TECHNICAL"
  | "BILLING"
  | "ACCOUNT_ACCESS"
  | "FEATURE_REQUEST"
  | "OTHER";

export type SupportTicketEventType =
  | "CREATED"
  | "ASSIGNED"
  | "STATUS_CHANGED"
  | "PRIORITY_CHANGED";

export interface SupportTicketUser {
  id: string;
  name: string;
  email: string;
}

export interface SupportTicketActor {
  id: string;
  name: string;
}

export interface SupportTicketMessage {
  id: string;
  authorId: string;
  body: string;
  isStaffReply: boolean;
  createdAt: string;
  author: SupportTicketActor;
}

export interface SupportTicketEvent {
  id: string;
  actorId: string;
  type: SupportTicketEventType;
  fromValue: string | null;
  toValue: string | null;
  note: string | null;
  createdAt: string;
  actor: SupportTicketActor;
}

export interface SupportTicketSummary {
  id: string;
  subject: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  requesterId: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  requester: SupportTicketUser;
  assignee: SupportTicketUser | null;
}

export interface SupportTicketDetails extends SupportTicketSummary {
  description: string;
  messages: SupportTicketMessage[];
  events: SupportTicketEvent[];
}

export interface SupportTicketListResponse {
  items: SupportTicketSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SupportTicketFilters {
  page?: number;
  limit?: number;
  status?: SupportTicketStatus;
  priority?: SupportTicketPriority;
  category?: SupportTicketCategory;
}

export interface CreateSupportTicketInput {
  subject: string;
  description: string;
  category?: SupportTicketCategory;
  priority?: SupportTicketPriority;
}

export interface CreateSupportTicketMessageInput {
  body: string;
}

export interface UpdateSupportTicketStatusInput {
  status: SupportTicketStatus;
  note?: string;
}

export interface UpdateSupportTicketPriorityInput {
  priority: SupportTicketPriority;
  note?: string;
}

export interface AssignSupportTicketInput {
  assigneeId: string | null;
  note?: string;
}

export interface SupportTicketUpdateResponse {
  ticket: SupportTicketDetails;
  changed: boolean;
}

export const supportQueryKeys = {
  all: ["support"] as const,
  organization: (organizationId: string, userId: string) =>
    [...supportQueryKeys.all, organizationId, userId] as const,
  lists: (organizationId: string, userId: string) =>
    [...supportQueryKeys.organization(organizationId, userId), "list"] as const,
  list: (
    organizationId: string,
    userId: string,
    filters: SupportTicketFilters,
  ) =>
    [...supportQueryKeys.lists(organizationId, userId), filters] as const,
  details: (organizationId: string, userId: string) =>
    [...supportQueryKeys.organization(organizationId, userId), "detail"] as const,
  detail: (organizationId: string, userId: string, ticketId: string) =>
    [...supportQueryKeys.details(organizationId, userId), ticketId] as const,
};

function buildTicketListUrl(filters: SupportTicketFilters): string {
  const params = new URLSearchParams();
  params.set("page", String(filters.page ?? 1));
  params.set("limit", String(filters.limit ?? 20));

  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.category) params.set("category", filters.category);

  return `/api/v1/support?${params.toString()}`;
}

function invalidateSupportQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  organizationId: string,
  userId: string,
  ticketId?: string,
) {
  void queryClient.invalidateQueries({
    queryKey: supportQueryKeys.organization(organizationId, userId),
  });

  if (ticketId) {
    void queryClient.invalidateQueries({
      queryKey: supportQueryKeys.detail(organizationId, userId, ticketId),
    });
  }
}

export function useSupportTickets(
  organizationId: string | null,
  userId: string | null,
  filters: SupportTicketFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: supportQueryKeys.list(
      organizationId ?? "",
      userId ?? "",
      filters,
    ),
    queryFn: ({ signal }) =>
      apiRequest<SupportTicketListResponse>(buildTicketListUrl(filters), {
        organizationId: organizationId!,
        signal,
      }),
    enabled: enabled && Boolean(organizationId && userId),
    staleTime: 15_000,
    retry: false,
  });
}

export function useSupportTicket(
  organizationId: string | null,
  userId: string | null,
  ticketId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: supportQueryKeys.detail(
      organizationId ?? "",
      userId ?? "",
      ticketId ?? "",
    ),
    queryFn: ({ signal }) =>
      apiRequest<SupportTicketDetails>(
        `/api/v1/support/${encodeURIComponent(ticketId!)}`,
        {
          organizationId: organizationId!,
          signal,
        },
      ),
    enabled: enabled && Boolean(organizationId && userId && ticketId),
    staleTime: 10_000,
    retry: false,
  });
}

export function useCreateSupportTicket(
  organizationId: string,
  userId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSupportTicketInput) =>
      apiRequest<SupportTicketDetails>("/api/v1/support", {
        method: "POST",
        organizationId,
        body: input,
      }),
    onSuccess: () =>
      invalidateSupportQueries(queryClient, organizationId, userId),
  });
}

export function useAddSupportTicketMessage(
  organizationId: string,
  userId: string,
  ticketId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSupportTicketMessageInput) =>
      apiRequest<SupportTicketMessage>(
        `/api/v1/support/${encodeURIComponent(ticketId)}/messages`,
        {
          method: "POST",
          organizationId,
          body: input,
        },
      ),
    onSuccess: () =>
      invalidateSupportQueries(queryClient, organizationId, userId, ticketId),
  });
}

export function useUpdateSupportTicketStatus(
  organizationId: string,
  userId: string,
  ticketId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateSupportTicketStatusInput) =>
      apiRequest<SupportTicketUpdateResponse>(
        `/api/v1/support/${encodeURIComponent(ticketId)}/status`,
        {
          method: "PATCH",
          organizationId,
          body: input,
        },
      ),
    onSuccess: () =>
      invalidateSupportQueries(queryClient, organizationId, userId, ticketId),
  });
}

export function useUpdateSupportTicketPriority(
  organizationId: string,
  userId: string,
  ticketId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateSupportTicketPriorityInput) =>
      apiRequest<SupportTicketUpdateResponse>(
        `/api/v1/support/${encodeURIComponent(ticketId)}/priority`,
        {
          method: "PATCH",
          organizationId,
          body: input,
        },
      ),
    onSuccess: () =>
      invalidateSupportQueries(queryClient, organizationId, userId, ticketId),
  });
}

export function useAssignSupportTicket(
  organizationId: string,
  userId: string,
  ticketId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AssignSupportTicketInput) =>
      apiRequest<SupportTicketUpdateResponse>(
        `/api/v1/support/${encodeURIComponent(ticketId)}/assignee`,
        {
          method: "PATCH",
          organizationId,
          body: input,
        },
      ),
    onSuccess: () =>
      invalidateSupportQueries(queryClient, organizationId, userId, ticketId),
  });
}
