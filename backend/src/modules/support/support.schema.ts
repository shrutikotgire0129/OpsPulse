import { z } from "zod";

const ticketId = z.string().trim().min(1).max(30);

export const createSupportTicketSchema = z
  .object({
    subject: z.string().trim().min(5).max(200),
    description: z.string().trim().min(10).max(10000),
    category: z
      .enum([
        "TECHNICAL",
        "BILLING",
        "ACCOUNT_ACCESS",
        "FEATURE_REQUEST",
        "OTHER",
      ])
      .default("OTHER"),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  })
  .strict();

export const listSupportTicketsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z
      .enum([
        "OPEN",
        "IN_PROGRESS",
        "WAITING_ON_CUSTOMER",
        "RESOLVED",
        "CLOSED",
      ])
      .optional(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
    category: z
      .enum([
        "TECHNICAL",
        "BILLING",
        "ACCOUNT_ACCESS",
        "FEATURE_REQUEST",
        "OTHER",
      ])
      .optional(),
  })
  .strict();

export const supportTicketIdParamsSchema = z
  .object({
    ticketId,
  })
  .strict();

export const createSupportTicketMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(10000),
  })
  .strict();

export const updateSupportTicketStatusSchema = z
  .object({
    status: z.enum([
      "OPEN",
      "IN_PROGRESS",
      "WAITING_ON_CUSTOMER",
      "RESOLVED",
      "CLOSED",
    ]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const updateSupportTicketPrioritySchema = z
  .object({
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const assignSupportTicketSchema = z
  .object({
    assigneeId: z.string().trim().min(1).max(30).nullable(),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export type CreateSupportTicketInput = z.infer<
  typeof createSupportTicketSchema
>;
export type ListSupportTicketsQuery = z.infer<
  typeof listSupportTicketsQuerySchema
>;
export type CreateSupportTicketMessageInput = z.infer<
  typeof createSupportTicketMessageSchema
>;
export type UpdateSupportTicketStatusInput = z.infer<
  typeof updateSupportTicketStatusSchema
>;
export type UpdateSupportTicketPriorityInput = z.infer<
  typeof updateSupportTicketPrioritySchema
>;
export type AssignSupportTicketInput = z.infer<
  typeof assignSupportTicketSchema
>;
