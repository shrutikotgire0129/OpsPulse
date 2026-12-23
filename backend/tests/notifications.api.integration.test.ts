import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Express } from "express";
import express from "express";
import test from "node:test";

import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import { authenticateSession } from "../src/middleware/authenticate.js";
import { errorHandler, notFoundHandler } from "../src/middleware/error-handler.js";
import { resolveOrganizationContext } from "../src/middleware/organization-context.js";
import { validateRequestOrigin } from "../src/middleware/validate-origin.js";
import { notificationRouter } from "../src/modules/notifications/notification.routes.js";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../src/modules/auth/session.js";

async function withServer(
  application: Express,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = application.listen(0);

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Unable to determine test server address.");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await callback(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}

function createNotificationTestApp(): Express {
  const testApp = express();

  testApp.use(express.json());

  testApp.use((_req, res, next) => {
    res.locals.requestId = "notification-api-integration-test";
    next();
  });

  testApp.use(
    "/api/v1/notifications",
    validateRequestOrigin,
    authenticateSession,
    resolveOrganizationContext,
    notificationRouter,
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  return testApp;
}

test("Notifications API PostgreSQL integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Notification API tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");
  const frontendOrigin = new URL(env.FRONTEND_URL).origin;

  const userIds: string[] = [];
  const organizationIds: string[] = [];
  const notificationIds: string[] = [];

  const testApp = createNotificationTestApp();

  try {
    const recipient = await prisma.user.create({
      data: {
        name: "Notification Recipient",
        email: `notification-recipient-${uniqueId}@example.com`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    userIds.push(recipient.id);

    const otherUser = await prisma.user.create({
      data: {
        name: "Other Notification User",
        email: `notification-other-${uniqueId}@example.com`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    userIds.push(otherUser.id);

    const organizationA = await prisma.organization.create({
      data: {
        name: `Notification Organization A ${uniqueId}`,
        slug: `notification-a-${uniqueId}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(organizationA.id);

    const organizationB = await prisma.organization.create({
      data: {
        name: `Notification Organization B ${uniqueId}`,
        slug: `notification-b-${uniqueId}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(organizationB.id);

    await prisma.membership.createMany({
      data: [
        {
          userId: recipient.id,
          organizationId: organizationA.id,
          role: "MEMBER",
        },
        {
          userId: recipient.id,
          organizationId: organizationB.id,
          role: "MEMBER",
        },
        {
          userId: otherUser.id,
          organizationId: organizationA.id,
          role: "MEMBER",
        },
      ],
    });

    const sessionToken = generateSessionToken();

    await prisma.session.create({
      data: {
        userId: recipient.id,
        tokenHash: hashSessionToken(sessionToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const cookie = `${SESSION_COOKIE_NAME}=${sessionToken}`;

    const ownUnread = await prisma.notification.create({
      data: {
        organizationId: organizationA.id,
        recipientId: recipient.id,
        type: "ORDER_CREATED",
        title: "Own unread notification",
        message: "Unread notification belonging to the recipient.",
      },
      select: { id: true },
    });

    notificationIds.push(ownUnread.id);

    const ownRead = await prisma.notification.create({
      data: {
        organizationId: organizationA.id,
        recipientId: recipient.id,
        type: "ORDER_STATUS_CHANGED",
        title: "Own read notification",
        message: "Previously read notification belonging to the recipient.",
        readAt: new Date(Date.now() - 60_000),
      },
      select: { id: true },
    });

    notificationIds.push(ownRead.id);

    const ownSecondUnread = await prisma.notification.create({
      data: {
        organizationId: organizationA.id,
        recipientId: recipient.id,
        type: "INVENTORY_ADJUSTED",
        title: "Second own unread notification",
        message: "Another unread notification belonging to the recipient.",
      },
      select: { id: true },
    });

    notificationIds.push(ownSecondUnread.id);

    const otherUsersNotification = await prisma.notification.create({
      data: {
        organizationId: organizationA.id,
        recipientId: otherUser.id,
        type: "ORDER_CREATED",
        title: "Other user's notification",
        message: "This notification must remain private.",
      },
      select: { id: true },
    });

    notificationIds.push(otherUsersNotification.id);

    const otherOrganizationNotification = await prisma.notification.create({
      data: {
        organizationId: organizationB.id,
        recipientId: recipient.id,
        type: "ORDER_CREATED",
        title: "Other organization's notification",
        message: "This notification belongs to another organization.",
      },
      select: { id: true },
    });

    notificationIds.push(otherOrganizationNotification.id);

    const ownReadTimestamp = (
      await prisma.notification.findUniqueOrThrow({
        where: { id: ownRead.id },
        select: { readAt: true },
      })
    ).readAt;

    await withServer(testApp, async (baseUrl) => {
      const endpoint = `${baseUrl}/api/v1/notifications`;

      const authenticatedHeaders = {
        Cookie: cookie,
        "X-Organization-Id": organizationA.id,
      };

      const stateChangingHeaders = {
        ...authenticatedHeaders,
        Origin: frontendOrigin,
      };

      await t.test("rejects requests without authentication", async () => {
        const response = await fetch(endpoint, {
          headers: {
            "X-Organization-Id": organizationA.id,
          },
        });

        const payload = await response.json();

        assert.equal(response.status, 401);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "UNAUTHENTICATED");
      });

      await t.test("rejects state-changing requests without an allowed origin", async () => {
        const response = await fetch(
          `${endpoint}/${ownUnread.id}/read`,
          {
            method: "PATCH",
            headers: authenticatedHeaders,
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 403);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
      });

      await t.test("lists only the authenticated recipient's notifications in the selected organization", async () => {
        const response = await fetch(endpoint, {
          headers: authenticatedHeaders,
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);

        assert.equal(payload.data.items.length, 3);
        assert.equal(payload.data.unreadCount, 2);
        assert.equal(payload.data.pagination.page, 1);
        assert.equal(payload.data.pagination.limit, 20);
        assert.equal(payload.data.pagination.total, 3);
        assert.equal(payload.data.pagination.totalPages, 1);

        const returnedIds = payload.data.items.map(
          (item: { id: string }) => item.id,
        );

        assert.ok(returnedIds.includes(ownUnread.id));
        assert.ok(returnedIds.includes(ownRead.id));
        assert.ok(returnedIds.includes(ownSecondUnread.id));

        assert.ok(!returnedIds.includes(otherUsersNotification.id));
        assert.ok(!returnedIds.includes(otherOrganizationNotification.id));
      });

      await t.test("reports total unread count independently of pagination", async () => {
        const response = await fetch(`${endpoint}?page=1&limit=1`, {
          headers: authenticatedHeaders,
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.data.items.length, 1);
        assert.equal(payload.data.unreadCount, 2);
        assert.equal(payload.data.pagination.total, 3);
        assert.equal(payload.data.pagination.totalPages, 3);
      });

      await t.test("rejects invalid pagination parameters", async () => {
        const response = await fetch(`${endpoint}?page=0`, {
          headers: authenticatedHeaders,
        });

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "VALIDATION_ERROR");
      });

      await t.test("does not expose another user's notification when marking it read", async () => {
        const response = await fetch(
          `${endpoint}/${otherUsersNotification.id}/read`,
          {
            method: "PATCH",
            headers: stateChangingHeaders,
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 404);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "NOTIFICATION_NOT_FOUND");

        const storedNotification =
          await prisma.notification.findUniqueOrThrow({
            where: { id: otherUsersNotification.id },
            select: { readAt: true },
          });

        assert.equal(storedNotification.readAt, null);
      });

      await t.test("does not expose another organization's notification", async () => {
        const response = await fetch(
          `${endpoint}/${otherOrganizationNotification.id}/read`,
          {
            method: "PATCH",
            headers: stateChangingHeaders,
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 404);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "NOTIFICATION_NOT_FOUND");
      });

      await t.test("marks an owned notification read", async () => {
        const response = await fetch(
          `${endpoint}/${ownUnread.id}/read`,
          {
            method: "PATCH",
            headers: stateChangingHeaders,
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.changed, true);
        assert.equal(payload.data.notification.id, ownUnread.id);
        assert.ok(payload.data.notification.readAt);
      });

      await t.test("repeated mark-read requests are idempotent", async () => {
        const firstRead = await prisma.notification.findUniqueOrThrow({
          where: { id: ownUnread.id },
          select: { readAt: true },
        });

        const response = await fetch(
          `${endpoint}/${ownUnread.id}/read`,
          {
            method: "PATCH",
            headers: stateChangingHeaders,
          },
        );

        const payload = await response.json();

        const secondRead = await prisma.notification.findUniqueOrThrow({
          where: { id: ownUnread.id },
          select: { readAt: true },
        });

        assert.equal(response.status, 200);
        assert.equal(payload.data.changed, false);
        assert.equal(
          secondRead.readAt?.getTime(),
          firstRead.readAt?.getTime(),
        );
      });

      await t.test("marks all and only the selected recipient's unread notifications read", async () => {
        const response = await fetch(`${endpoint}/read-all`, {
          method: "POST",
          headers: stateChangingHeaders,
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.updatedCount, 1);
        assert.ok(payload.data.readAt);

        const ownNotifications = await prisma.notification.findMany({
          where: {
            organizationId: organizationA.id,
            recipientId: recipient.id,
          },
          select: { readAt: true },
        });

        assert.ok(ownNotifications.every((item) => item.readAt !== null));

        const otherUserStoredNotification =
          await prisma.notification.findUniqueOrThrow({
            where: { id: otherUsersNotification.id },
            select: { readAt: true },
          });

        assert.equal(otherUserStoredNotification.readAt, null);

        const otherOrganizationStoredNotification =
          await prisma.notification.findUniqueOrThrow({
            where: { id: otherOrganizationNotification.id },
            select: { readAt: true },
          });

        assert.equal(otherOrganizationStoredNotification.readAt, null);
      });

      await t.test("returns zero when all owned notifications are already read", async () => {
        const response = await fetch(`${endpoint}/read-all`, {
          method: "POST",
          headers: stateChangingHeaders,
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.updatedCount, 0);
        assert.equal(payload.data.readAt, null);
      });

      await t.test("organization selection scopes the same user's notifications", async () => {
        const response = await fetch(endpoint, {
          headers: {
            Cookie: cookie,
            "X-Organization-Id": organizationB.id,
          },
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.items.length, 1);
        assert.equal(payload.data.pagination.total, 1);
        assert.equal(
          payload.data.items[0].id,
          otherOrganizationNotification.id,
        );
      });

      await t.test("rejects organization selection without membership", async () => {
        const outsiderOrganization = await prisma.organization.create({
          data: {
            name: `Notification Outsider ${uniqueId}`,
            slug: `notification-outsider-${uniqueId}`,
            status: "ACTIVE",
          },
          select: { id: true },
        });

        organizationIds.push(outsiderOrganization.id);

        const response = await fetch(endpoint, {
          headers: {
            Cookie: cookie,
            "X-Organization-Id": outsiderOrganization.id,
          },
        });

        const payload = await response.json();

        assert.equal(response.status, 403);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "ORGANIZATION_ACCESS_DENIED");
      });

      await t.test("preserves previously read timestamps", async () => {
        const storedNotification =
          await prisma.notification.findUniqueOrThrow({
            where: { id: ownRead.id },
            select: { readAt: true },
          });

        assert.equal(
          storedNotification.readAt?.getTime(),
          ownReadTimestamp?.getTime(),
        );
      });
    });
  } finally {
    if (notificationIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: notificationIds } },
      });
    }

    if (userIds.length > 0) {
      await prisma.session.deleteMany({
        where: { userId: { in: userIds } },
      });

      await prisma.membership.deleteMany({
        where: { userId: { in: userIds } },
      });
    }

    if (organizationIds.length > 0) {
      await prisma.organization.deleteMany({
        where: { id: { in: organizationIds } },
      });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
  }
});
