import type {
  AssignSupportTicketInput,
  CreateSupportTicketInput,
  CreateSupportTicketMessageInput,
  ListSupportTicketsQuery,
  UpdateSupportTicketPriorityInput,
  UpdateSupportTicketStatusInput,
} from "./support.schema.js";

export interface SupportContext {
  organizationId: string;
  userId: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "ANALYST" | "MEMBER";
}

export type {
  AssignSupportTicketInput,
  CreateSupportTicketInput,
  CreateSupportTicketMessageInput,
  ListSupportTicketsQuery,
  UpdateSupportTicketPriorityInput,
  UpdateSupportTicketStatusInput,
};
