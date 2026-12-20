import { Router, type Router as ExpressRouter } from "express";
import express from "express";

import { env } from "../../config/env.js";
import { ApiError } from "../../lib/http/api-error.js";
import {
  parseRazorpayWebhookPayload,
  verifyRazorpayWebhookSignature,
} from "./razorpay.webhook.js";
import { processVerifiedRazorpayWebhook } from "./razorpay-webhook.service.js";

type WebhookProcessor = typeof processVerifiedRazorpayWebhook;

export function createRazorpayWebhookRouter(
  webhookSecret: string | undefined,
  processor: WebhookProcessor = processVerifiedRazorpayWebhook,
): ExpressRouter {
  const router: ExpressRouter = Router();

  router.post(
    "/",
    express.raw({
      type: "application/json",
      limit: "1mb",
    }),
    async (req, res) => {
      const rawBody = req.body;
      const signature = req.header("x-razorpay-signature");
      const eventId = req.header("x-razorpay-event-id");

      if (!Buffer.isBuffer(rawBody)) {
        throw new ApiError(
          400,
          "INVALID_WEBHOOK_BODY",
          "A valid JSON webhook body is required.",
        );
      }

      if (!webhookSecret) {
        throw new ApiError(
          503,
          "WEBHOOK_NOT_CONFIGURED",
          "Razorpay webhook verification is not configured.",
        );
      }

      if (!signature || !eventId) {
        throw new ApiError(
          400,
          "WEBHOOK_HEADERS_MISSING",
          "Required Razorpay webhook headers are missing.",
        );
      }

      const normalizedEventId = eventId.trim();

      if (normalizedEventId.length === 0 || normalizedEventId.length > 255) {
        throw new ApiError(
          400,
          "INVALID_WEBHOOK_EVENT_ID",
          "The Razorpay webhook event ID is invalid.",
        );
      }

      if (
        !verifyRazorpayWebhookSignature(
          rawBody,
          signature,
          webhookSecret,
        )
      ) {
        throw new ApiError(
          401,
          "INVALID_WEBHOOK_SIGNATURE",
          "Razorpay webhook signature verification failed.",
        );
      }

      try {
        parseRazorpayWebhookPayload(rawBody);
      } catch {
        throw new ApiError(
          400,
          "INVALID_WEBHOOK_PAYLOAD",
          "Razorpay webhook payload is invalid.",
        );
      }

      const result = await processor({
        eventId: normalizedEventId,
        rawBody,
      });

      res.status(200).json({
        received: true,
        status: result.status,
      });
    },
  );

  return router;
}

export const razorpayWebhookRouter: ExpressRouter =
  createRazorpayWebhookRouter(env.RAZORPAY_WEBHOOK_SECRET);
