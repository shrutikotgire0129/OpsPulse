import { createServer } from "node:http";

import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { app } from "./app.js";
import { closeSocketServer, initializeSocketServer } from "./sockets/index.js";
import {
  startNotificationOutboxDispatcher,
  stopNotificationOutboxDispatcher,
} from "./modules/notifications/notification-outbox.service.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const server = createServer(app);

initializeSocketServer(server);
startNotificationOutboxDispatcher();

server.listen(env.API_PORT, () => {
  console.log(`OpsPulse API running at http://localhost:${env.API_PORT}`);
  console.log(
    `Health endpoint: http://localhost:${env.API_PORT}/api/v1/health`,
  );
  console.log(
    `Readiness endpoint: http://localhost:${env.API_PORT}/api/v1/health/ready`,
  );
  console.log("Socket.IO server initialized.");
});

let isShuttingDown = false;

function shutdown(signal: string): void {
  if (isShuttingDown) {
    console.error("Shutdown already in progress. Closing active connections.");
    server.closeAllConnections();
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down OpsPulse API...`);

  const forceCloseTimer = setTimeout(() => {
    console.error(
      `Shutdown exceeded ${SHUTDOWN_TIMEOUT_MS}ms. Force-closing active HTTP connections.`,
    );
    server.closeAllConnections();
  }, SHUTDOWN_TIMEOUT_MS);

  forceCloseTimer.unref();

  void (async () => {
    try {
      await stopNotificationOutboxDispatcher();
      console.log("Notification outbox dispatcher stopped successfully.");
    } catch (error) {
      console.error("Error stopping notification outbox dispatcher:", error);
      process.exitCode = 1;
    }

    try {
      await closeSocketServer();
      console.log("Socket.IO server closed successfully.");
    } catch (error) {
      console.error("Error closing Socket.IO server:", error);
      process.exitCode = 1;
    }

    clearTimeout(forceCloseTimer);

    try {
      await prisma.$disconnect();
      console.log("Prisma disconnected successfully.");
    } catch (error) {
      console.error("Error disconnecting Prisma:", error);
      process.exitCode = 1;
    }

    console.log("OpsPulse API shut down.");
  })();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
