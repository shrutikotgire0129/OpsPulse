import type { Server as HttpServer } from "node:http";

import { Server } from "socket.io";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import {
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../modules/auth/session.js";
import { isAllowedRequestOrigin } from "./origin.js";

const SESSION_REVALIDATION_INTERVAL_MS = 60_000;

const allowedOrigin = new URL(env.FRONTEND_URL).origin;

interface SocketIdentity {
  userId: string;
  sessionId: string;
  organizationId: string;
  expiresAt: Date;
}

type OrganizationEvent =
  | "order:created"
  | "order:updated"
  | "inventory:adjusted";
type NotificationEvent = "notification:new" | "notification:read";

let io: Server | null = null;

function getSessionToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) {
    return null;
  }

  const matchingCookies = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => {
      const separatorIndex = cookie.indexOf("=");

      return (
        separatorIndex !== -1 &&
        cookie.slice(0, separatorIndex).trim() === SESSION_COOKIE_NAME
      );
    });

  if (matchingCookies.length !== 1) {
    return null;
  }

  const separatorIndex = matchingCookies[0]!.indexOf("=");
  const token = matchingCookies[0]!.slice(separatorIndex + 1).trim();

  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

function getOrganizationId(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > 128
  ) {
    return null;
  }

  return value.trim();
}

function organizationRoom(organizationId: string): string {
  return `organization:${organizationId}`;
}

function sessionRoom(sessionId: string): string {
  return `session:${sessionId}`;
}

function userRoom(organizationId: string, userId: string): string {
  return `organization:${organizationId}:user:${userId}`;
}

async function authenticateSocket(
  cookieHeader: string | undefined,
  organizationId: string,
): Promise<SocketIdentity | null> {
  const token = getSessionToken(cookieHeader);

  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: {
      tokenHash: hashSessionToken(token),
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          status: true,
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= Date.now() ||
    session.user.status !== "ACTIVE"
  ) {
    return null;
  }

  const membership = await prisma.membership.findUnique({
    where: {
      userId_organizationId: {
        userId: session.userId,
        organizationId,
      },
    },
    select: {
      organization: {
        select: {
          id: true,
          status: true,
        },
      },
    },
  });

  if (!membership || membership.organization.status !== "ACTIVE") {
    return null;
  }

  return {
    userId: session.userId,
    sessionId: session.id,
    organizationId: membership.organization.id,
    expiresAt: session.expiresAt,
  };
}

async function isSocketIdentityValid(
  identity: SocketIdentity,
): Promise<boolean> {
  if (identity.expiresAt.getTime() <= Date.now()) {
    return false;
  }

  const [session, membership] = await Promise.all([
    prisma.session.findFirst({
      where: {
        id: identity.sessionId,
        userId: identity.userId,
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
        user: {
          status: "ACTIVE",
        },
      },
      select: {
        id: true,
      },
    }),

    prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: identity.userId,
          organizationId: identity.organizationId,
        },
      },
      select: {
        organization: {
          select: {
            status: true,
          },
        },
      },
    }),
  ]);

  return Boolean(
    session && membership && membership.organization.status === "ACTIVE",
  );
}

export function initializeSocketServer(
  httpServer: HttpServer,
  options: { sessionRevalidationIntervalMs?: number } = {},
): Server {
  if (io) {
    throw new Error("Socket.IO server has already been initialized.");
  }

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },
    allowRequest: (request, callback) => {
      callback(null, isAllowedRequestOrigin(request.headers, allowedOrigin));
    },
  });

  io.use(async (socket, next) => {
    try {
      if (!isAllowedRequestOrigin(socket.handshake.headers, allowedOrigin)) {
        return next(new Error("Origin not allowed."));
      }

      const organizationId = getOrganizationId(
        socket.handshake.auth?.organizationId,
      );

      if (!organizationId) {
        return next(new Error("A valid organization is required."));
      }

      const identity = await authenticateSocket(
        socket.handshake.headers.cookie,
        organizationId,
      );

      if (!identity) {
        return next(new Error("Authentication or organization access denied."));
      }

      socket.data.identity = identity;

      return next();
    } catch {
      return next(new Error("Socket authentication failed."));
    }
  });

  io.on("connection", (socket) => {
    const identity = socket.data.identity as SocketIdentity;

    socket.join(organizationRoom(identity.organizationId));
    socket.join(sessionRoom(identity.sessionId));
    socket.join(userRoom(identity.organizationId, identity.userId));

    const revalidationTimer = setInterval(() => {
      void isSocketIdentityValid(identity)
        .then((isValid) => {
          if (!isValid) {
            socket.disconnect(true);
          }
        })
        .catch(() => {
          socket.disconnect(true);
        });
    }, options.sessionRevalidationIntervalMs ?? SESSION_REVALIDATION_INTERVAL_MS);

    revalidationTimer.unref();

    const expiryDelay = Math.max(0, identity.expiresAt.getTime() - Date.now());

    const expiryTimer = setTimeout(() => {
      socket.disconnect(true);
    }, expiryDelay);

    expiryTimer.unref();

    socket.on("disconnect", () => {
      clearInterval(revalidationTimer);
      clearTimeout(expiryTimer);
    });
  });

  return io;
}

export function publishOrganizationEvent(
  organizationId: string,
  event: OrganizationEvent,
  payload: Record<string, unknown>,
): void {
  io?.to(organizationRoom(organizationId)).emit(event, payload);
}

export async function publishUserNotificationEvent(
  organizationId: string,
  userId: string,
  event: NotificationEvent,
  payload: Record<string, unknown>,
): Promise<boolean> {
  if (!io) {
    return false;
  }

  const room = userRoom(organizationId, userId);
  const connectedSockets = await io.in(room).fetchSockets();

  if (connectedSockets.length === 0) {
    return false;
  }

  io.to(room).emit(event, payload);
  return true;
}

export function disconnectSessionSockets(sessionId: string): void {
  io?.in(sessionRoom(sessionId)).disconnectSockets(true);
}

export async function closeSocketServer(): Promise<void> {
  if (!io) {
    return;
  }

  const currentServer = io;
  io = null;

  await new Promise<void>((resolve) => {
    currentServer.close(() => resolve());
  });
}
