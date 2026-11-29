import type { z } from "zod";

import type {
  createStockAdjustmentSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
} from "./inventory.schema.js";

export type CreateStockAdjustmentInput = z.infer<
  typeof createStockAdjustmentSchema
>;

export type ListInventoryQuery = z.infer<typeof listInventoryQuerySchema>;

export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;

export interface InventoryContext {
  organizationId: string;
  userId?: string;
}
