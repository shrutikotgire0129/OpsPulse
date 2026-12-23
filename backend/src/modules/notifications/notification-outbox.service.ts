import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { publishUserNotificationEvent } from "../../sockets/index.js";
import { getDeliveryFailure } from "./notification-outbox.policy.js";

const POLL_INTERVAL_MS = 1_000;
const BATCH_SIZE = 50;
const LOCK_TIMEOUT_MS = 60_000;

interface ClaimedOutboxRow {
  id: string;
  notificationId: string;
  attempts: number;
  lockedAt: Date;
}

let pollTimer: ReturnType<typeof setInterval> | null = null;
let activeCycle: Promise<void> | null = null;
let stopping = false;

async function claimPendingNotifications(): Promise<ClaimedOutboxRow[]> {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - LOCK_TIMEOUT_MS);

  return prisma.$transaction(async (tx) => {
    return tx.$queryRaw<ClaimedOutboxRow[]>(Prisma.sql`
      WITH candidates AS (
        SELECT "id"
        FROM "NotificationOutbox"
        WHERE (
          "status" = 'PENDING'::"NotificationDeliveryStatus"
          AND "availableAt" <= ${now}
        ) OR (
          "status" = 'PROCESSING'::"NotificationDeliveryStatus"
          AND "lockedAt" IS NOT NULL
          AND "lockedAt" <= ${staleBefore}
        )
        ORDER BY "availableAt" ASC, "createdAt" ASC
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "NotificationOutbox" AS outbox
      SET
        "status" = 'PROCESSING'::"NotificationDeliveryStatus",
        "attempts" = outbox."attempts" + 1,
        "lockedAt" = ${now},
        "updatedAt" = ${now}
      FROM candidates
      WHERE outbox."id" = candidates."id"
      RETURNING
        outbox."id",
        outbox."notificationId",
        outbox."attempts",
        outbox."lockedAt"
    `);
  });
}

async function updateClaim(
  claim: ClaimedOutboxRow,
  data: {
    status: "PENDING" | "DELIVERED" | "FAILED";
    availableAt?: Date;
    deliveredAt?: Date;
    lastError: string | null;
  },
): Promise<boolean> {
  const result = await prisma.notificationOutbox.updateMany({
    where: {
      id: claim.id,
      status: "PROCESSING",
      lockedAt: claim.lockedAt,
    },
    data: {
      ...data,
      lockedAt: null,
    },
  });

  if (result.count === 0) {
    console.warn(
      `Notification outbox claim ${claim.id} was no longer owned by this worker.`,
    );
    return false;
  }

  return true;
}

async function retryNotification(
  claim: ClaimedOutboxRow,
  error: unknown,
): Promise<void> {
  const failure = getDeliveryFailure(claim.attempts, error);

  await updateClaim(claim, {
    status: failure.status,
    availableAt: failure.availableAt,
    lastError: failure.lastError,
  });
}

async function recordDeliveryFailure(
  claim: ClaimedOutboxRow,
  error: unknown,
): Promise<void> {
  try {
    await retryNotification(claim, error);
  } catch (retryError) {
    console.error(
      `Failed to reschedule notification outbox item ${claim.id}:`,
      retryError,
    );
  }

  console.error(
    `Notification delivery failed for outbox item ${claim.id}:`,
    error,
  );
}

async function acknowledgeDelivery(
  claim: ClaimedOutboxRow,
): Promise<void> {
  await updateClaim(claim, {
    status: "DELIVERED",
    deliveredAt: new Date(),
    lastError: null,
  });
}

async function deliverNotification(
  claim: ClaimedOutboxRow,
): Promise<void> {
  let notification;

  try {
    notification = await prisma.notification.findUnique({
      where: {
        id: claim.notificationId,
      },
      select: {
        id: true,
        organizationId: true,
        recipientId: true,
        type: true,
        title: true,
        message: true,
        data: true,
        readAt: true,
        createdAt: true,
      },
    });
  } catch (error) {
    await recordDeliveryFailure(claim, error);
    return;
  }

  if (!notification) {
    await acknowledgeDelivery(claim);
    return;
  }

  let delivered: boolean;

  try {
    delivered = await publishUserNotificationEvent(
      notification.organizationId,
      notification.recipientId,
      "notification:new",
      notification,
    );
  } catch (error) {
    await recordDeliveryFailure(claim, error);
    return;
  }

  if (!delivered) {
    await recordDeliveryFailure(
      claim,
      new Error("Recipient has no connected notification socket."),
    );
    return;
  }

  try {
    await acknowledgeDelivery(claim);
  } catch (error) {
    console.error(
      `Failed to acknowledge notification outbox item ${claim.id}:`,
      error,
    );
  }
}

async function processOutboxCycle(): Promise<void> {
  if (stopping) {
    return;
  }

  const claims = await claimPendingNotifications();

  for (const claim of claims) {
    if (stopping) {
      break;
    }

    await deliverNotification(claim);
  }
}

function runOutboxCycle(): Promise<void> {
  if (activeCycle) {
    return activeCycle;
  }

  activeCycle = processOutboxCycle()
    .catch((error: unknown) => {
      console.error("Notification outbox cycle failed:", error);
    })
    .finally(() => {
      activeCycle = null;
    });

  return activeCycle;
}

export function startNotificationOutboxDispatcher(): void {
  if (pollTimer) {
    throw new Error("Notification outbox dispatcher is already running.");
  }

  stopping = false;

  void runOutboxCycle();

  pollTimer = setInterval(() => {
    void runOutboxCycle();
  }, POLL_INTERVAL_MS);

  pollTimer.unref();
}

export async function stopNotificationOutboxDispatcher(): Promise<void> {
  stopping = true;

  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  if (activeCycle) {
    await activeCycle;
  }
}
