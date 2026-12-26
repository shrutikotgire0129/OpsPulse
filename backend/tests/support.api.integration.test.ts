import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Express } from "express";
import express from "express";
import test from "node:test";

import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import { authenticateSession } from "../src/middleware/authenticate.js";
import {
  errorHandler,
  notFoundHandler,
} from "../src/middleware/error-handler.js";
import { resolveOrganizationContext } from "../src/middleware/organization-context.js";
import { validateRequestOrigin } from "../src/middleware/validate-origin.js";
import { supportRouter } from "../src/modules/support/support.routes.js";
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

function createSupportTestApp(): Express {
  const testApp = express();

  testApp.use(express.json());

  testApp.use((_req, res, next) => {
    res.locals.requestId = "support-api-integration-test";
    next();
  });

  testApp.use(
    "/api/v1/support",
    validateRequestOrigin,
    authenticateSession,
    resolveOrganizationContext,
    supportRouter,
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  return testApp;
}

test("Support API PostgreSQL integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Support API tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");
  const frontendOrigin = new URL(env.FRONTEND_URL).origin;

  const userIds: string[] = [];
  const organizationIds: string[] = [];

  const testApp = createSupportTestApp();

  try {
    async function createUser(name: string, emailPrefix: string) {
      const user = await prisma.user.create({
        data: {
          name,
          email: `${emailPrefix}-${uniqueId}@example.com`,
          status: "ACTIVE",
        },
        select: { id: true },
      });

      userIds.push(user.id);
      return user;
    }

    async function createSession(userId: string): Promise<string> {
      const sessionToken = generateSessionToken();

      await prisma.session.create({
        data: {
          userId,
          tokenHash: hashSessionToken(sessionToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });

      return `${SESSION_COOKIE_NAME}=${sessionToken}`;
    }

    const requester = await createUser(
      "Support Requester",
      "support-requester",
    );

    const otherMember = await createUser(
      "Support Other Member",
      "support-other-member",
    );

    const owner = await createUser("Support Owner", "support-owner");
    const admin = await createUser("Support Admin", "support-admin");
    const manager = await createUser("Support Manager", "support-manager");
    const analyst = await createUser("Support Analyst", "support-analyst");

    const organizationA = await prisma.organization.create({
      data: {
        name: `Support Organization A ${uniqueId}`,
        slug: `support-a-${uniqueId}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(organizationA.id);

    const organizationB = await prisma.organization.create({
      data: {
        name: `Support Organization B ${uniqueId}`,
        slug: `support-b-${uniqueId}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(organizationB.id);

    await prisma.membership.createMany({
      data: [
        {
          userId: requester.id,
          organizationId: organizationA.id,
          role: "MEMBER",
        },
        {
          userId: requester.id,
          organizationId: organizationB.id,
          role: "MEMBER",
        },
        {
          userId: otherMember.id,
          organizationId: organizationA.id,
          role: "MEMBER",
        },
        {
          userId: owner.id,
          organizationId: organizationA.id,
          role: "OWNER",
        },
        {
          userId: admin.id,
          organizationId: organizationA.id,
          role: "ADMIN",
        },
        {
          userId: manager.id,
          organizationId: organizationA.id,
          role: "MANAGER",
        },
        {
          userId: analyst.id,
          organizationId: organizationA.id,
          role: "ANALYST",
        },
      ],
    });

    const cookies = {
      requester: await createSession(requester.id),
      otherMember: await createSession(otherMember.id),
      owner: await createSession(owner.id),
      admin: await createSession(admin.id),
      manager: await createSession(manager.id),
      analyst: await createSession(analyst.id),
    };

    await withServer(testApp, async (baseUrl) => {
      const endpoint = `${baseUrl}/api/v1/support`;

      function headers(cookie: string, organizationId = organizationA.id) {
        return {
          Cookie: cookie,
          "X-Organization-Id": organizationId,
        };
      }

      function stateChangingHeaders(
        cookie: string,
        organizationId = organizationA.id,
      ) {
        return {
          ...headers(cookie, organizationId),
          Origin: frontendOrigin,
          "Content-Type": "application/json",
        };
      }

      async function createTicket(
        cookie: string,
        subject: string,
        organizationId = organizationA.id,
      ) {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: stateChangingHeaders(cookie, organizationId),
          body: JSON.stringify({
            subject,
            description: `Integration test description for ${subject}.`,
            category: "TECHNICAL",
            priority: "NORMAL",
          }),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);

        return payload.data;
      }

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

      await t.test(
        "rejects ticket creation without an allowed origin",
        async () => {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              ...headers(cookies.requester),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              subject: "Origin validation test",
              description: "This request must be rejected.",
            }),
          });

          const payload = await response.json();

          assert.equal(response.status, 403);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
        },
      );

      const requesterTicket = await createTicket(
        cookies.requester,
        `Requester ticket ${uniqueId}`,
      );

      const otherMemberTicket = await createTicket(
        cookies.otherMember,
        `Other member ticket ${uniqueId}`,
      );

      const managerTicket = await createTicket(
        cookies.manager,
        `Manager ticket ${uniqueId}`,
      );

      const analystTicket = await createTicket(
        cookies.analyst,
        `Analyst ticket ${uniqueId}`,
      );

      const organizationBTicket = await createTicket(
        cookies.requester,
        `Organization B ticket ${uniqueId}`,
        organizationB.id,
      );

      await t.test(
        "creates a ticket with its initial message and CREATED event",
        async () => {
          assert.ok(requesterTicket.id);
          assert.equal(requesterTicket.subject, `Requester ticket ${uniqueId}`);
          assert.equal(requesterTicket.status, "OPEN");
          assert.equal(requesterTicket.priority, "NORMAL");
          assert.equal(requesterTicket.requesterId, requester.id);

          assert.equal(requesterTicket.messages.length, 1);
          assert.equal(
            requesterTicket.messages[0].body,
            requesterTicket.description,
          );
          assert.equal(requesterTicket.messages[0].authorId, requester.id);
          assert.equal(requesterTicket.messages[0].isStaffReply, false);

          assert.equal(requesterTicket.events.length, 1);
          assert.equal(requesterTicket.events[0].type, "CREATED");
          assert.equal(requesterTicket.events[0].toValue, "OPEN");
        },
      );

      await t.test(
        "lists only the requester's tickets for MEMBER",
        async () => {
          const response = await fetch(endpoint, {
            headers: headers(cookies.requester),
          });

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.items.length, 1);
          assert.equal(payload.data.pagination.total, 1);
          assert.equal(payload.data.pagination.page, 1);
          assert.equal(payload.data.pagination.limit, 20);
          assert.equal(payload.data.items[0].id, requesterTicket.id);
        },
      );

      await t.test(
        "allows OWNER to list all organization tickets",
        async () => {
          const response = await fetch(endpoint, {
            headers: headers(cookies.owner),
          });

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.pagination.total, 4);

          const returnedIds = payload.data.items.map(
            (item: { id: string }) => item.id,
          );

          assert.ok(returnedIds.includes(requesterTicket.id));
          assert.ok(returnedIds.includes(otherMemberTicket.id));
          assert.ok(returnedIds.includes(managerTicket.id));
          assert.ok(returnedIds.includes(analystTicket.id));
          assert.ok(!returnedIds.includes(organizationBTicket.id));
        },
      );

      await t.test(
        "limits MANAGER and ANALYST to their own tickets",
        async () => {
          const managerResponse = await fetch(endpoint, {
            headers: headers(cookies.manager),
          });

          const managerPayload = await managerResponse.json();

          assert.equal(managerResponse.status, 200);
          assert.equal(managerPayload.data.pagination.total, 1);
          assert.equal(managerPayload.data.items[0].id, managerTicket.id);

          const analystResponse = await fetch(endpoint, {
            headers: headers(cookies.analyst),
          });

          const analystPayload = await analystResponse.json();

          assert.equal(analystResponse.status, 200);
          assert.equal(analystPayload.data.pagination.total, 1);
          assert.equal(analystPayload.data.items[0].id, analystTicket.id);
        },
      );

      await t.test("does not expose another member's ticket", async () => {
        const response = await fetch(`${endpoint}/${requesterTicket.id}`, {
          headers: headers(cookies.otherMember),
        });

        const payload = await response.json();

        assert.equal(response.status, 404);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "SUPPORT_TICKET_NOT_FOUND");
      });

      await t.test(
        "does not expose tickets from another organization",
        async () => {
          const response = await fetch(
            `${endpoint}/${organizationBTicket.id}`,
            {
              headers: headers(cookies.owner),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 404);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "SUPPORT_TICKET_NOT_FOUND");
        },
      );

      await t.test(
        "organization selection returns only tickets in that organization",
        async () => {
          const response = await fetch(endpoint, {
            headers: headers(cookies.requester, organizationB.id),
          });

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.pagination.total, 1);
          assert.equal(payload.data.items[0].id, organizationBTicket.id);
        },
      );

      await t.test("rejects invalid pagination and filters", async () => {
        const response = await fetch(`${endpoint}?page=0`, {
          headers: headers(cookies.requester),
        });

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "VALIDATION_ERROR");
      });

      await t.test(
        "allows MEMBER to read their own ticket detail",
        async () => {
          const response = await fetch(`${endpoint}/${requesterTicket.id}`, {
            headers: headers(cookies.requester),
          });

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.id, requesterTicket.id);
          assert.equal(payload.data.messages.length, 1);
          assert.equal(payload.data.events.length, 1);
        },
      );

      await t.test(
        "prevents MEMBER and MANAGER from changing ticket status",
        async () => {
          for (const cookie of [cookies.requester, cookies.manager]) {
            const response = await fetch(
              `${endpoint}/${requesterTicket.id}/status`,
              {
                method: "PATCH",
                headers: stateChangingHeaders(cookie),
                body: JSON.stringify({
                  status: "IN_PROGRESS",
                }),
              },
            );

            const payload = await response.json();

            assert.equal(response.status, 403);
            assert.equal(payload.success, false);
            assert.equal(payload.error.code, "FORBIDDEN");
          }
        },
      );

      await t.test(
        "rejects assignment to a user outside the organization",
        async () => {
          const response = await fetch(
            `${endpoint}/${requesterTicket.id}/assignee`,
            {
              method: "PATCH",
              headers: stateChangingHeaders(cookies.owner),
              body: JSON.stringify({
                assigneeId: "non-member-user-id",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 400);
          assert.equal(payload.success, false);
          assert.equal(
            payload.error.code,
            "SUPPORT_USER_NOT_ORGANIZATION_MEMBER",
          );
        },
      );

      await t.test(
        "allows ADMIN to change priority and records the audit event",
        async () => {
          const response = await fetch(
            `${endpoint}/${requesterTicket.id}/priority`,
            {
              method: "PATCH",
              headers: stateChangingHeaders(cookies.admin),
              body: JSON.stringify({
                priority: "HIGH",
                note: "Raised priority during integration testing.",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.changed, true);
          assert.equal(payload.data.ticket.priority, "HIGH");

          const event = payload.data.ticket.events.find(
            (item: { type: string }) => item.type === "PRIORITY_CHANGED",
          );

          assert.ok(event);
          assert.equal(event.fromValue, "NORMAL");
          assert.equal(event.toValue, "HIGH");
        },
      );

      await t.test(
        "allows OWNER to assign a ticket and records the assignment event",
        async () => {
          const response = await fetch(
            `${endpoint}/${requesterTicket.id}/assignee`,
            {
              method: "PATCH",
              headers: stateChangingHeaders(cookies.owner),
              body: JSON.stringify({
                assigneeId: otherMember.id,
                note: "Assigned during integration testing.",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.changed, true);
          assert.equal(payload.data.ticket.assigneeId, otherMember.id);

          const event = payload.data.ticket.events.find(
            (item: { type: string }) => item.type === "ASSIGNED",
          );

          assert.ok(event);
          assert.equal(event.fromValue, null);
          assert.equal(event.toValue, otherMember.id);
        },
      );

      await t.test(
        "reopens WAITING_ON_CUSTOMER when the requester replies",
        async () => {
          const statusResponse = await fetch(
            `${endpoint}/${requesterTicket.id}/status`,
            {
              method: "PATCH",
              headers: stateChangingHeaders(cookies.owner),
              body: JSON.stringify({
                status: "WAITING_ON_CUSTOMER",
                note: "Waiting for requester information.",
              }),
            },
          );

          const statusPayload = await statusResponse.json();

          assert.equal(statusResponse.status, 200);
          assert.equal(statusPayload.success, true);
          assert.equal(statusPayload.data.ticket.status, "WAITING_ON_CUSTOMER");

          const messageResponse = await fetch(
            `${endpoint}/${requesterTicket.id}/messages`,
            {
              method: "POST",
              headers: stateChangingHeaders(cookies.requester),
              body: JSON.stringify({
                body: "Here is the additional information requested.",
              }),
            },
          );

          const messagePayload = await messageResponse.json();

          assert.equal(messageResponse.status, 200);
          assert.equal(messagePayload.success, true);
          assert.equal(
            messagePayload.data.body,
            "Here is the additional information requested.",
          );
          assert.equal(messagePayload.data.isStaffReply, false);

          const detailResponse = await fetch(
            `${endpoint}/${requesterTicket.id}`,
            {
              headers: headers(cookies.owner),
            },
          );

          const detailPayload = await detailResponse.json();

          assert.equal(detailResponse.status, 200);
          assert.equal(detailPayload.data.status, "IN_PROGRESS");

          const reopenEvent = detailPayload.data.events.find(
            (item: { note: string | null }) =>
              item.note === "Ticket reopened by requester reply.",
          );

          assert.ok(reopenEvent);
          assert.equal(reopenEvent.fromValue, "WAITING_ON_CUSTOMER");
          assert.equal(reopenEvent.toValue, "IN_PROGRESS");
        },
      );

      await t.test(
        "marks staff replies and preserves them in ticket detail",
        async () => {
          const response = await fetch(
            `${endpoint}/${requesterTicket.id}/messages`,
            {
              method: "POST",
              headers: stateChangingHeaders(cookies.owner),
              body: JSON.stringify({
                body: "This is an official support response.",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.equal(payload.data.isStaffReply, true);
          assert.equal(payload.data.authorId, owner.id);

          const detailResponse = await fetch(
            `${endpoint}/${requesterTicket.id}`,
            {
              headers: headers(cookies.requester),
            },
          );

          const detailPayload = await detailResponse.json();

          assert.equal(detailResponse.status, 200);
          assert.ok(
            detailPayload.data.messages.some(
              (message: { isStaffReply: boolean }) => message.isStaffReply,
            ),
          );
        },
      );

      await t.test(
        "rejects messages on closed tickets without persisting them",
        async () => {
          const closeResponse = await fetch(
            `${endpoint}/${requesterTicket.id}/status`,
            {
              method: "PATCH",
              headers: stateChangingHeaders(cookies.owner),
              body: JSON.stringify({
                status: "CLOSED",
                note: "Closing integration test ticket.",
              }),
            },
          );

          const closePayload = await closeResponse.json();

          assert.equal(closeResponse.status, 200);
          assert.equal(closePayload.success, true);
          assert.equal(closePayload.data.ticket.status, "CLOSED");

          const messageCountBefore = await prisma.supportTicketMessage.count({
            where: {
              ticketId: requesterTicket.id,
              organizationId: organizationA.id,
            },
          });

          const response = await fetch(
            `${endpoint}/${requesterTicket.id}/messages`,
            {
              method: "POST",
              headers: stateChangingHeaders(cookies.requester),
              body: JSON.stringify({
                body: "This message must not be saved.",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 409);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "SUPPORT_TICKET_CLOSED");

          const messageCountAfter = await prisma.supportTicketMessage.count({
            where: {
              ticketId: requesterTicket.id,
              organizationId: organizationA.id,
            },
          });

          assert.equal(messageCountAfter, messageCountBefore);
        },
      );

      await t.test("retains the complete ticket audit history", async () => {
        const response = await fetch(`${endpoint}/${requesterTicket.id}`, {
          headers: headers(cookies.owner),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);

        const eventTypes = payload.data.events.map(
          (event: { type: string }) => event.type,
        );

        assert.ok(eventTypes.includes("CREATED"));
        assert.ok(eventTypes.includes("ASSIGNED"));
        assert.ok(eventTypes.includes("PRIORITY_CHANGED"));

        const statusEvents = payload.data.events.filter(
          (event: { type: string }) => event.type === "STATUS_CHANGED",
        );

        assert.ok(statusEvents.length >= 3);
        assert.equal(payload.data.status, "CLOSED");
      });
    });
  } finally {
    if (organizationIds.length > 0) {
      await prisma.supportTicket.deleteMany({
        where: {
          organizationId: {
            in: organizationIds,
          },
        },
      });
    }

    if (userIds.length > 0) {
      await prisma.session.deleteMany({
        where: {
          userId: {
            in: userIds,
          },
        },
      });

      await prisma.membership.deleteMany({
        where: {
          userId: {
            in: userIds,
          },
        },
      });
    }

    if (organizationIds.length > 0) {
      await prisma.organization.deleteMany({
        where: {
          id: {
            in: organizationIds,
          },
        },
      });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: {
          id: {
            in: userIds,
          },
        },
      });
    }
  }
});
