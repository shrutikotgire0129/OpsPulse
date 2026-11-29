import { z } from "zod";

const productIdSchema = z.string().trim().min(1).max(30);

const quantitySchema = z
  .string()
  .trim()
  .regex(
    /^\d{1,15}(\.\d{1,4})?$/,
    "Quantity must be a positive decimal with at most 4 decimal places.",
  )
  .refine((value) => Number(value) > 0, "Quantity must be greater than zero.");

const adjustmentDeltaSchema = z
  .string()
  .trim()
  .regex(
    /^-?\d{1,15}(\.\d{1,4})?$/,
    "Adjustment must be a non-zero decimal with at most 4 decimal places.",
  )
  .refine((value) => Number(value) !== 0, "Adjustment cannot be zero.");

const listInventoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().min(1).max(160).optional(),
    stockStatus: z.enum(["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]).optional(),
    sortBy: z
      .enum(["name", "sku", "onHand", "available", "reorderLevel", "updatedAt"])
      .default("updatedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

const productIdParamsSchema = z
  .object({
    productId: productIdSchema,
  })
  .strict();

const listMovementsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.enum(["IN", "OUT", "ADJUSTMENT"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

const createStockAdjustmentSchema = z
  .object({
    productId: productIdSchema,
    type: z.enum(["IN", "OUT", "ADJUSTMENT"]),
    quantity: z.string().trim(),
    reason: z.string().trim().min(2).max(150),
    referenceType: z.string().trim().min(1).max(50).optional(),
    referenceId: z.string().trim().min(1).max(100).optional(),
    notes: z.string().trim().min(1).max(5000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const result =
      data.type === "ADJUSTMENT"
        ? adjustmentDeltaSchema.safeParse(data.quantity)
        : quantitySchema.safeParse(data.quantity);

    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          ...issue,
          path: ["quantity", ...issue.path],
        });
      }
    }
  });

export {
  createStockAdjustmentSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  productIdParamsSchema,
};
