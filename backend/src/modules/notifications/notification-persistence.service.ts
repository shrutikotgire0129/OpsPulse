import type { NotificationType, Prisma } from "../../generated/prisma/client.js";

interface CreateNotificationsInput {
  organizationId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Prisma.InputJsonValue;
}

export async function createOrganizationNotifications(
  tx: Prisma.TransactionClient,
  input: CreateNotificationsInput,
): Promise<number> {
  const organization = await tx.organization.findUnique({
    where: { id: input.organizationId },
    select: { id: true, status: true },
  });

  if (!organization || organization.status !== "ACTIVE") {
    return 0;
  }

  const recipients = await tx.membership.findMany({
    where: {
      organizationId: input.organizationId,
      userId: { not: input.actorId },
      user: { status: "ACTIVE" },
    },
    select: { userId: true },
  });

  if (recipients.length === 0) {
    return 0;
  }

  const notifications = await tx.notification.createManyAndReturn({
    data: recipients.map(({ userId }) => ({
      organizationId: input.organizationId,
      recipientId: userId,
      type: input.type,
      title: input.title,
      message: input.message,
      ...(input.data ? { data: input.data } : {}),
    })),
    select: { id: true },
  });

  if (notifications.length > 0) {
    await tx.notificationOutbox.createMany({
      data: notifications.map(({ id }) => ({
        notificationId: id,
      })),
    });
  }

  return notifications.length;
}
