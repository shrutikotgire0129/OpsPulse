import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { io as createSocketClient, type Socket } from "socket.io-client";

import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../src/modules/auth/session.js";
import {
  closeSocketServer,
  initializeSocketServer,
  publishOrganizationEvent,
  publishUserNotificationEvent,
} from "../src/sockets/index.js";

const CONNECTION_TIMEOUT_MS = 5_000;

function withTimeout<T>(
  promise: Promise<T>,
  message: string,
  timeoutMs = CONNECTION_TIMEOUT_MS,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function connectSocket(
  baseUrl: string,
  token: string,
  organizationId: string,
): Promise<Socket> {
  const socket = createSocketClient(baseUrl, {
    autoConnect: false,
    forceNew: true,
    transports: ["websocket"],
    withCredentials: true,
    extraHeaders: {
      origin: new URL(env.FRONTEND_URL).origin,
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    auth: { organizationId },
  });

  return withTimeout(
    new Promise<Socket>((resolve, reject) => {
      socket.once("connect", () => resolve(socket));

      socket.once("connect_error", (error) => {
        socket.disconnect();
        reject(error);
      });

      socket.connect();
    }),
    "Socket connection timed out.",
  ).catch((error: unknown) => {
    socket.disconnect();
    throw error;
  });
}

function waitForDisconnect(socket: Socket): Promise<string> {
  return withTimeout(
    new Promise<string>((resolve) => {
      socket.once("disconnect", (reason) => resolve(reason));
    }),
    "Socket did not disconnect after session logout.",
  );
}

test("Real-time Socket.IO integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Real-time integration tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");
  const token = generateSessionToken();

  let userId: string | null = null;
  const organizationIds: string[] = [];
  let socketServerInitialized = false;

  const sockets: Socket[] = [];

  try {
    const user = await prisma.user.create({
      data: {
        name: "Realtime Integration User",
        email: `realtime-${uniqueId}@example.com`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    userId = user.id;

    const organizationA = await prisma.organization.create({
      data: {
        name: "Realtime Organization A",
        slug: `realtime-a-${uniqueId}`,
      },
      select: { id: true },
    });

    organizationIds.push(organizationA.id);

    const organizationB = await prisma.organization.create({
      data: {
        name: "Realtime Organization B",
        slug: `realtime-b-${uniqueId}`,
      },
      select: { id: true },
    });

    organizationIds.push(organizationB.id);

    await prisma.membership.createMany({
      data: [
        {
          userId,
          organizationId: organizationA.id,
          role: "OWNER",
        },
        {
          userId,
          organizationId: organizationB.id,
          role: "OWNER",
        },
      ],
    });

    const session = await prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
      select: { id: true },
    });

    const server = createServer(app);
    initializeSocketServer(server, {
      sessionRevalidationIntervalMs: 50,
    });
    socketServerInitialized = true;

    server.listen(0);
    await once(server, "listening");

    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Unable to determine test server address.");
    }

    const baseUrl = `http://127.0.0.1:${address.port}`;

    await t.test(
      "authenticates a session and verifies organization membership",
      async () => {
        sockets.push(await connectSocket(baseUrl, token, organizationA.id));

        sockets.push(await connectSocket(baseUrl, token, organizationB.id));

        const socketA = sockets[0];
        const socketB = sockets[1];

        assert.ok(socketA?.connected);
        assert.ok(socketB?.connected);
      },
    );

    await t.test(
      "allows reconnection while the session remains valid",
      async () => {
        const socket = sockets[0];

        assert.ok(socket?.connected);

        socket.disconnect();

        const reconnected = new Promise<void>((resolve, reject) => {
          socket.once("connect", () => resolve());
          socket.once("connect_error", reject);
        });

        socket.connect();

        await withTimeout(
          reconnected,
          "Socket did not reconnect with a valid session.",
        );

        assert.equal(socket.connected, true);
      },
    );

    await t.test(
      "rejects connections without organization membership",
      async () => {
        const unauthorizedOrganization = await prisma.organization.create({
          data: {
            name: "Unauthorized Realtime Organization",
            slug: `realtime-denied-${uniqueId}`,
          },
          select: { id: true },
        });

        organizationIds.push(unauthorizedOrganization.id);

        await assert.rejects(
          connectSocket(baseUrl, token, unauthorizedOrganization.id),
          /Authentication or organization access denied/,
        );
      },
    );

    await t.test(
      "delivers order creation events only to the intended organization",
      async () => {
        const socketA = sockets[0];
        const socketB = sockets[1];

        assert.ok(socketA?.connected);
        assert.ok(socketB?.connected);

        let organizationBEventCount = 0;

        socketB.on("order:created", () => {
          organizationBEventCount += 1;
        });

        const receivedEvent = withTimeout(
          new Promise<Record<string, unknown>>((resolve) => {
            socketA!.once("order:created", resolve);
          }),
          "Organization A did not receive its order event.",
        );

        publishOrganizationEvent(organizationA.id, "order:created", {
          orderId: "test-order-123",
          orderNumber: "ORD-REALTIME-001",
        });

        const payload = await receivedEvent;

        assert.deepEqual(payload, {
          orderId: "test-order-123",
          orderNumber: "ORD-REALTIME-001",
        });

        await new Promise((resolve) => setTimeout(resolve, 150));

        assert.equal(organizationBEventCount, 0);
      },
    );

    await t.test(
      "delivers order status updates only to the intended organization",
      async () => {
        const socketA = sockets[0];
        const socketB = sockets[1];

        assert.ok(socketA?.connected);
        assert.ok(socketB?.connected);

        let organizationBEventCount = 0;

        socketB.on("order:updated", () => {
          organizationBEventCount += 1;
        });

        const receivedEvent = withTimeout(
          new Promise<Record<string, unknown>>((resolve) => {
            socketA!.once("order:updated", resolve);
          }),
          "Organization A did not receive its order status update.",
        );

        publishOrganizationEvent(organizationA.id, "order:updated", {
          orderId: "test-order-123",
          orderNumber: "ORD-REALTIME-001",
          status: "PROCESSING",
          updatedAt: new Date().toISOString(),
        });

        const payload = await receivedEvent;

        assert.equal(payload.orderId, "test-order-123");
        assert.equal(payload.status, "PROCESSING");

        await new Promise((resolve) => setTimeout(resolve, 150));

        assert.equal(organizationBEventCount, 0);
      },
    );

    await t.test(
      "delivers inventory adjustment events only to the intended organization",
      async () => {
        const socketA = sockets[0];
        const socketB = sockets[1];

        assert.ok(socketA?.connected);
        assert.ok(socketB?.connected);

        let organizationBEventCount = 0;

        socketB.on("inventory:adjusted", () => {
          organizationBEventCount += 1;
        });

        const receivedEvent = withTimeout(
          new Promise<Record<string, unknown>>((resolve) => {
            socketA!.once("inventory:adjusted", resolve);
          }),
          "Organization A did not receive its inventory event.",
        );

        publishOrganizationEvent(organizationA.id, "inventory:adjusted", {
          productId: "test-product-123",
          movementId: "test-movement-123",
          type: "IN",
          quantity: "5",
          onHand: "15",
          available: "15",
        });

        const payload = await receivedEvent;

        assert.equal(payload.productId, "test-product-123");
        assert.equal(payload.type, "IN");

        await new Promise((resolve) => setTimeout(resolve, 150));

        assert.equal(organizationBEventCount, 0);
      },
    );

    await t.test(
      "delivers notification events only to the intended recipient",
      async () => {
        const recipientToken = generateSessionToken();
        let recipientUserId: string | null = null;
        let recipientSocket: Socket | null = null;

        try {
          const recipient = await prisma.user.create({
            data: {
              name: "Realtime Notification Recipient",
              email: `notification-recipient-${uniqueId}@example.com`,
              status: "ACTIVE",
            },
            select: { id: true },
          });

          recipientUserId = recipient.id;

          await prisma.membership.create({
            data: {
              userId: recipientUserId,
              organizationId: organizationA.id,
              role: "MEMBER",
            },
          });

          await prisma.session.create({
            data: {
              userId: recipientUserId,
              tokenHash: hashSessionToken(recipientToken),
              expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
          });

          recipientSocket = await connectSocket(
            baseUrl,
            recipientToken,
            organizationA.id,
          );
          sockets.push(recipientSocket);

          const socketA = sockets[0];
          const socketB = sockets[1];

          assert.ok(socketA?.connected);
          assert.ok(socketB?.connected);
          assert.ok(recipientSocket.connected);

          let originalUserEventCount = 0;
          let otherOrganizationEventCount = 0;

          socketA.on("notification:new", () => originalUserEventCount++);
          socketA.on("notification:read", () => originalUserEventCount++);
          socketB.on("notification:new", () => otherOrganizationEventCount++);
          socketB.on("notification:read", () => otherOrganizationEventCount++);

          for (const event of ["notification:new", "notification:read"] as const) {
            const received = new Promise<Record<string, unknown>>((resolve) => {
              recipientSocket!.once(event, resolve);
            });

            const published = await publishUserNotificationEvent(
              organizationA.id,
              recipientUserId,
              event,
              { notificationId: "test-notification-123" },
            );

            assert.equal(published, true);
            assert.deepEqual(
              await withTimeout(received, `Recipient did not receive ${event}.`),
              { notificationId: "test-notification-123" },
            );
          }

          await new Promise((resolve) => setTimeout(resolve, 150));

          assert.equal(originalUserEventCount, 0);
          assert.equal(otherOrganizationEventCount, 0);
        } finally {
          recipientSocket?.disconnect();

          if (recipientUserId) {
            await prisma.session.deleteMany({
              where: { userId: recipientUserId },
            });
            await prisma.membership.deleteMany({
              where: { userId: recipientUserId },
            });
            await prisma.user.deleteMany({
              where: { id: recipientUserId },
            });
          }
        }
      },
    );
    await t.test("disconnects a socket when its session expires", async () => {
      const expiryToken = generateSessionToken();

      await prisma.session.create({
        data: {
          userId: userId!,
          tokenHash: hashSessionToken(expiryToken),
          expiresAt: new Date(Date.now() + 1_000),
        },
      });

      const socket = await connectSocket(
        baseUrl,
        expiryToken,
        organizationA.id,
      );

      sockets.push(socket);

      const disconnected = waitForDisconnect(socket);

      await disconnected;

      assert.equal(socket.connected, false);
    });

    await t.test(
      "disconnects a socket when organization membership is deleted",
      async () => {
        const organization = await prisma.organization.create({
          data: {
            name: "Membership Revocation Organization",
            slug: `realtime-membership-${uniqueId}`,
          },
          select: { id: true },
        });

        organizationIds.push(organization.id);

        await prisma.membership.create({
          data: {
            userId: userId!,
            organizationId: organization.id,
            role: "OWNER",
          },
        });

        const socket = await connectSocket(baseUrl, token, organization.id);

        sockets.push(socket);

        const disconnected = waitForDisconnect(socket);

        await prisma.membership.delete({
          where: {
            userId_organizationId: {
              userId: userId!,
              organizationId: organization.id,
            },
          },
        });

        await disconnected;

        assert.equal(socket.connected, false);
      },
    );

    await t.test(
      "disconnects a socket when its organization is suspended",
      async () => {
        const organization = await prisma.organization.create({
          data: {
            name: "Suspended Realtime Organization",
            slug: `realtime-suspended-${uniqueId}`,
          },
          select: { id: true },
        });

        organizationIds.push(organization.id);

        await prisma.membership.create({
          data: {
            userId: userId!,
            organizationId: organization.id,
            role: "OWNER",
          },
        });

        const socket = await connectSocket(baseUrl, token, organization.id);

        sockets.push(socket);

        const disconnected = waitForDisconnect(socket);

        await prisma.organization.update({
          where: { id: organization.id },
          data: { status: "SUSPENDED" },
        });

        await disconnected;

        assert.equal(socket.connected, false);
      },
    );

    await t.test(
      "logout disconnects every socket belonging to the revoked session",
      async () => {
        const socketA = sockets[0];
        const socketB = sockets[1];

        assert.ok(socketA?.connected);
        assert.ok(socketB?.connected);

        const disconnectedA = waitForDisconnect(socketA);
        const disconnectedB = waitForDisconnect(socketB);

        const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
          method: "POST",
          headers: {
            Cookie: `${SESSION_COOKIE_NAME}=${token}`,
            Origin: new URL(env.FRONTEND_URL).origin,
          },
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.loggedOut, true);

        await Promise.all([disconnectedA, disconnectedB]);

        assert.equal(socketA.connected, false);
        assert.equal(socketB.connected, false);

        const revokedSession = await prisma.session.findUniqueOrThrow({
          where: { id: session.id },
          select: { revokedAt: true },
        });

        assert.ok(revokedSession.revokedAt);
      },
    );

    await t.test("rejects reconnection using a revoked session", async () => {
      await assert.rejects(
        connectSocket(baseUrl, token, organizationA.id),
        /Authentication or organization access denied/,
      );
    });
  } finally {
    for (const socket of sockets) {
      socket.disconnect();
    }

    if (socketServerInitialized) {
      await closeSocketServer();
    }

    if (organizationIds.length > 0) {
      await prisma.organization.deleteMany({
        where: {
          id: { in: organizationIds },
        },
      });
    }

    if (userId) {
      await prisma.session.deleteMany({
        where: { userId },
      });

      await prisma.user.deleteMany({
        where: { id: userId },
      });
    }
  }
});
