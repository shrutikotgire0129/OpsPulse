import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";

import type {
  AssignSupportTicketInput,
  CreateSupportTicketInput,
  CreateSupportTicketMessageInput,
  ListSupportTicketsQuery,
  SupportContext,
  UpdateSupportTicketPriorityInput,
  UpdateSupportTicketStatusInput,
} from "./support.types.js";

const ticketSummarySelect = {
  id: true,
  subject: true,
  category: true,
  priority: true,
  status: true,
  requesterId: true,
  assigneeId: true,
  createdAt: true,
  updatedAt: true,
  resolvedAt: true,
  requester: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  assignee: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

const ticketDetailSelect = {
  ...ticketSummarySelect,
  description: true,
  messages: {
    select: {
      id: true,
      authorId: true,
      body: true,
      isStaffReply: true,
      createdAt: true,
      author: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
  events: {
    select: {
      id: true,
      actorId: true,
      type: true,
      fromValue: true,
      toValue: true,
      note: true,
      createdAt: true,
      actor: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
} as const;

function canManageTickets(context: SupportContext): boolean {
  return context.role === "OWNER" || context.role === "ADMIN";
}

async function assertActiveOrganizationMember(
  organizationId: string,
  userId: string,
): Promise<void> {
  const membership = await prisma.membership.findFirst({
    where: {
      organizationId,
      userId,
      user: {
        status: "ACTIVE",
      },
      organization: {
        status: "ACTIVE",
      },
    },
    select: {
      id: true,
    },
  });

  if (!membership) {
    throw new ApiError(
      400,
      "SUPPORT_USER_NOT_ORGANIZATION_MEMBER",
      "The selected user is not an active member of this organization.",
    );
  }
}

async function getAccessibleTicket(context: SupportContext, ticketId: string) {
  const ticket = await prisma.supportTicket.findFirst({
    where: {
      id: ticketId,
      organizationId: context.organizationId,
      ...(canManageTickets(context) ? {} : { requesterId: context.userId }),
    },
    select: ticketDetailSelect,
  });

  if (!ticket) {
    throw new ApiError(
      404,
      "SUPPORT_TICKET_NOT_FOUND",
      "Support ticket not found.",
    );
  }

  return ticket;
}

export async function createSupportTicket(
  context: SupportContext,
  input: CreateSupportTicketInput,
) {
  await assertActiveOrganizationMember(context.organizationId, context.userId);

  return prisma.$transaction(async (transaction) => {
    const ticket = await transaction.supportTicket.create({
      data: {
        organizationId: context.organizationId,
        requesterId: context.userId,
        subject: input.subject,
        description: input.description,
        category: input.category,
        priority: input.priority,
        messages: {
          create: {
            authorId: context.userId,
            body: input.description,
            isStaffReply: false,
          },
        },
        events: {
          create: {
            actorId: context.userId,
            type: "CREATED",
            toValue: "OPEN",
          },
        },
      },
      select: ticketDetailSelect,
    });

    return ticket;
  });
}

export async function listSupportTickets(
  context: SupportContext,
  query: ListSupportTicketsQuery,
) {
  const where = {
    organizationId: context.organizationId,
    ...(canManageTickets(context) ? {} : { requesterId: context.userId }),
    ...(query.status ? { status: query.status } : {}),
    ...(query.priority ? { priority: query.priority } : {}),
    ...(query.category ? { category: query.category } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      select: ticketSummarySelect,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.supportTicket.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getSupportTicket(
  context: SupportContext,
  ticketId: string,
) {
  return getAccessibleTicket(context, ticketId);
}

export async function addSupportTicketMessage(
  context: SupportContext,
  ticketId: string,
  input: CreateSupportTicketMessageInput,
) {
  const ticket = await getAccessibleTicket(context, ticketId);

  if (ticket.status === "CLOSED") {
    throw new ApiError(
      409,
      "SUPPORT_TICKET_CLOSED",
      "A closed support ticket cannot receive new messages.",
    );
  }

  await assertActiveOrganizationMember(context.organizationId, context.userId);

  const isStaffReply = canManageTickets(context);

  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.supportTicket.updateMany({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
        status: ticket.status,
      },
      data: {
        status:
          !isStaffReply && ticket.status === "WAITING_ON_CUSTOMER"
            ? "IN_PROGRESS"
            : undefined,
        updatedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "SUPPORT_TICKET_CONCURRENT_UPDATE",
        "The ticket changed while your message was being submitted. Please retry.",
      );
    }

    const message = await transaction.supportTicketMessage.create({
      data: {
        ticketId,
        organizationId: context.organizationId,
        authorId: context.userId,
        body: input.body,
        isStaffReply,
      },
      select: {
        id: true,
        authorId: true,
        body: true,
        isStaffReply: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!isStaffReply && ticket.status === "WAITING_ON_CUSTOMER") {
      await transaction.supportTicketEvent.create({
        data: {
          ticketId,
          organizationId: context.organizationId,
          actorId: context.userId,
          type: "STATUS_CHANGED",
          fromValue: "WAITING_ON_CUSTOMER",
          toValue: "IN_PROGRESS",
          note: "Ticket reopened by requester reply.",
        },
      });
    }

    return message;
  });
}

export async function updateSupportTicketStatus(
  context: SupportContext,
  ticketId: string,
  input: UpdateSupportTicketStatusInput,
) {
  if (!canManageTickets(context)) {
    throw new ApiError(403, "FORBIDDEN", "You cannot manage support tickets.");
  }

  const ticket = await getAccessibleTicket(context, ticketId);

  if (ticket.status === input.status) {
    return {
      ticket,
      changed: false,
    };
  }

  const resolvedAt =
    input.status === "RESOLVED"
      ? new Date()
      : input.status === "CLOSED" || input.status === "OPEN"
        ? null
        : ticket.resolvedAt;

  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.supportTicket.updateMany({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
        status: ticket.status,
      },
      data: {
        status: input.status,
        resolvedAt,
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "SUPPORT_TICKET_CONCURRENT_UPDATE",
        "The ticket status changed before your update could be applied. Please retry.",
      );
    }

    await transaction.supportTicketEvent.create({
      data: {
        ticketId,
        organizationId: context.organizationId,
        actorId: context.userId,
        type: "STATUS_CHANGED",
        fromValue: ticket.status,
        toValue: input.status,
        note: input.note,
      },
    });

    const updatedTicket = await transaction.supportTicket.findFirstOrThrow({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
      },
      select: ticketDetailSelect,
    });

    return {
      ticket: updatedTicket,
      changed: true,
    };
  });
}

export async function updateSupportTicketPriority(
  context: SupportContext,
  ticketId: string,
  input: UpdateSupportTicketPriorityInput,
) {
  if (!canManageTickets(context)) {
    throw new ApiError(403, "FORBIDDEN", "You cannot manage support tickets.");
  }

  const ticket = await getAccessibleTicket(context, ticketId);

  if (ticket.priority === input.priority) {
    return {
      ticket,
      changed: false,
    };
  }

  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.supportTicket.updateMany({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
        priority: ticket.priority,
      },
      data: {
        priority: input.priority,
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "SUPPORT_TICKET_CONCURRENT_UPDATE",
        "The ticket priority changed before your update could be applied. Please retry.",
      );
    }

    await transaction.supportTicketEvent.create({
      data: {
        ticketId,
        organizationId: context.organizationId,
        actorId: context.userId,
        type: "PRIORITY_CHANGED",
        fromValue: ticket.priority,
        toValue: input.priority,
        note: input.note,
      },
    });

    const updatedTicket = await transaction.supportTicket.findFirstOrThrow({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
      },
      select: ticketDetailSelect,
    });

    return {
      ticket: updatedTicket,
      changed: true,
    };
  });
}

export async function assignSupportTicket(
  context: SupportContext,
  ticketId: string,
  input: AssignSupportTicketInput,
) {
  if (!canManageTickets(context)) {
    throw new ApiError(403, "FORBIDDEN", "You cannot manage support tickets.");
  }

  const ticket = await getAccessibleTicket(context, ticketId);

  if (ticket.assigneeId === input.assigneeId) {
    return {
      ticket,
      changed: false,
    };
  }

  if (input.assigneeId) {
    await assertActiveOrganizationMember(
      context.organizationId,
      input.assigneeId,
    );
  }

  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.supportTicket.updateMany({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
        assigneeId: ticket.assigneeId,
      },
      data: {
        assigneeId: input.assigneeId,
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "SUPPORT_TICKET_CONCURRENT_UPDATE",
        "The ticket assignment changed before your update could be applied. Please retry.",
      );
    }

    await transaction.supportTicketEvent.create({
      data: {
        ticketId,
        organizationId: context.organizationId,
        actorId: context.userId,
        type: "ASSIGNED",
        fromValue: ticket.assigneeId,
        toValue: input.assigneeId,
        note: input.note,
      },
    });

    const updatedTicket = await transaction.supportTicket.findFirstOrThrow({
      where: {
        id: ticketId,
        organizationId: context.organizationId,
      },
      select: ticketDetailSelect,
    });

    return {
      ticket: updatedTicket,
      changed: true,
    };
  });
}
