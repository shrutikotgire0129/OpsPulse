import { Router, type Router as ExpressRouter } from "express";

import { authorize } from "../../middleware/authorization.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate-request.js";

import {
  createStockAdjustmentSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  productIdParamsSchema,
} from "./inventory.schema.js";

import {
  createStockAdjustmentController,
  getInventoryDetailController,
  listInventoryController,
  listStockMovementsController,
} from "./inventory.controller.js";

const inventoryRouter: ExpressRouter = Router();

inventoryRouter.get(
  "/",
  authorize("inventory:read"),
  validateQuery(listInventoryQuerySchema),
  listInventoryController,
);

inventoryRouter.get(
  "/:productId/movements",
  authorize("inventory:read"),
  validateParams(productIdParamsSchema),
  validateQuery(listMovementsQuerySchema),
  listStockMovementsController,
);

inventoryRouter.get(
  "/:productId",
  authorize("inventory:read"),
  validateParams(productIdParamsSchema),
  getInventoryDetailController,
);

inventoryRouter.post(
  "/adjustments",
  authorize("inventory:write"),
  validateBody(createStockAdjustmentSchema),
  createStockAdjustmentController,
);

export { inventoryRouter };
