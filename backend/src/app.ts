import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";

import { env } from "./config/env.js";

import { authenticateSession } from "./middleware/authenticate.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { resolveOrganizationContext } from "./middleware/organization-context.js";
import {
  requestIdMiddleware,
  requestLogger,
} from "./middleware/request-context.js";
import { validateRequestOrigin } from "./middleware/validate-origin.js";

import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { categoryRouter } from "./modules/categories/category.routes.js";
import { customerRouter } from "./modules/customers/customer.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { inventoryRouter } from "./modules/inventory/inventory.routes.js";
import { orderRouter } from "./modules/orders/order.routes.js";
import { notificationRouter } from "./modules/notifications/notification.routes.js";
import { organizationsRouter } from "./modules/organizations/organizations.routes.js";
import { paymentRouter } from "./modules/payments/payment.routes.js";
import { razorpayWebhookRouter } from "./modules/payments/razorpay-webhook.routes.js";
import { productRouter } from "./modules/products/product.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { supportRouter } from "./modules/support/support.routes.js";

const app: Express = express();

app.disable("x-powered-by");

// Request context and logging
app.use(requestIdMiddleware);
app.use(requestLogger);

// Security middleware
app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
);

// Public Razorpay webhook: preserve the original raw request body.
app.use("/api/v1/webhooks/razorpay", razorpayWebhookRouter);

// Request parsing
app.use(express.json({ limit: "1mb" }));

// Public API routes
app.use("/api/v1/health", healthRouter);

app.use("/api/v1/auth", validateRequestOrigin, authRouter);

// Protected business API routes
// Middleware order: Origin validation -> session authentication
// -> organization membership -> router-level permissions.
const businessApiMiddleware = [
  validateRequestOrigin,
  authenticateSession,
  resolveOrganizationContext,
];

app.use("/api/v1/categories", ...businessApiMiddleware, categoryRouter);
app.use("/api/v1/products", ...businessApiMiddleware, productRouter);
app.use("/api/v1/customers", ...businessApiMiddleware, customerRouter);
app.use("/api/v1/orders", ...businessApiMiddleware, orderRouter);
app.use("/api/v1/payments", ...businessApiMiddleware, paymentRouter);
app.use("/api/v1/analytics", ...businessApiMiddleware, analyticsRouter);
app.use("/api/v1/inventory", ...businessApiMiddleware, inventoryRouter);
app.use("/api/v1/notifications", ...businessApiMiddleware, notificationRouter);
app.use("/api/v1/reports", ...businessApiMiddleware, reportsRouter);
app.use(
  "/api/v1/organizations",
  ...businessApiMiddleware,
  organizationsRouter,
);
app.use("/api/v1/support", ...businessApiMiddleware, supportRouter);

// 404 and centralized error handling must remain last
app.use(notFoundHandler);
app.use(errorHandler);

export { app };
