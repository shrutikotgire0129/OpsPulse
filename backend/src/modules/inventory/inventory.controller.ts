import type { RequestHandler } from "express";

import type { AuthenticatedUser } from "../../middleware/authenticate.js";
import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";
import { publishOrganizationEvent } from "../../sockets/index.js";

import {
  createStockAdjustment,
  getInventoryDetail,
  listInventory,
  listStockMovements,
} from "./inventory.service.js";

import type {
  CreateStockAdjustmentInput,
  InventoryContext,
  ListInventoryQuery,
  ListMovementsQuery,
} from "./inventory.types.js";

type ValidatedRequest = {
  query?: unknown;
  params?: unknown;
};

function getInventoryContext(
  res: Parameters<RequestHandler>[1],
): InventoryContext {
  const organizationId: unknown = res.locals.organizationId;
  const authenticatedUser: unknown = res.locals.authenticatedUser;

  if (
    typeof organizationId !== "string" ||
    organizationId.trim().length === 0
  ) {
    throw new ApiError(
      401,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "An authenticated organization context is required.",
    );
  }

  if (
    typeof authenticatedUser !== "object" ||
    authenticatedUser === null ||
    !("id" in authenticatedUser) ||
    typeof authenticatedUser.id !== "string" ||
    authenticatedUser.id.trim().length === 0
  ) {
    throw new ApiError(
      401,
      "AUTHENTICATED_USER_REQUIRED",
      "An authenticated user context is required.",
    );
  }

  const user = authenticatedUser as AuthenticatedUser;

  return {
    organizationId,
    userId: user.id,
  };
}

function getValidatedValue<T>(
  res: Parameters<RequestHandler>[1],
  key: "query" | "params",
): T {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const value = validatedRequest?.[key];

  if (value === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated request data is unavailable.",
    );
  }

  return value as T;
}

export const listInventoryController: RequestHandler = async (_req, res) => {
  const context = getInventoryContext(res);
  const query = getValidatedValue<ListInventoryQuery>(res, "query");

  const result = await listInventory(context, query);

  return sendSuccess(res, result);
};

export const getInventoryDetailController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getInventoryContext(res);

  const { productId } = getValidatedValue<{
    productId: string;
  }>(res, "params");

  const result = await getInventoryDetail(context, productId);

  return sendSuccess(res, result);
};

export const listStockMovementsController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getInventoryContext(res);

  const { productId } = getValidatedValue<{
    productId: string;
  }>(res, "params");

  const query = getValidatedValue<ListMovementsQuery>(res, "query");

  const result = await listStockMovements(context, productId, query);

  return sendSuccess(res, result);
};

export const createStockAdjustmentController: RequestHandler = async (
  req,
  res,
) => {
  const context = getInventoryContext(res);
  const input = req.body as CreateStockAdjustmentInput;

  const result = await createStockAdjustment(context, input);

  publishOrganizationEvent(context.organizationId, "inventory:adjusted", {
    productId: result.product.id,
    productName: result.product.name,
    sku: result.product.sku,
    movementId: result.movement.id,
    type: result.movement.type,
    quantity: result.movement.quantity.toString(),
    onHand: result.inventory.onHand.toString(),
    available: result.inventory.available.toString(),
    updatedAt: result.inventory.updatedAt.toISOString(),
  });

  return sendSuccess(res, result, 201);
};
