import assert from "node:assert/strict";
import test from "node:test";

import {
  createStockAdjustmentSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  productIdParamsSchema,
} from "../src/modules/inventory/inventory.schema.js";

test("Inventory request schemas", async (t) => {
  await t.test("accepts a valid stock IN adjustment", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "25.0000",
      reason: "Supplier delivery",
    });

    assert.equal(result.success, true);
  });

  await t.test("accepts a valid stock OUT adjustment", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "OUT",
      quantity: "5",
      reason: "Damaged stock",
    });

    assert.equal(result.success, true);
  });

  await t.test("accepts positive and negative stock corrections", () => {
    for (const quantity of ["5.0000", "-3.5000"]) {
      const result = createStockAdjustmentSchema.safeParse({
        productId: "product-123",
        type: "ADJUSTMENT",
        quantity,
        reason: "Physical stock count correction",
      });

      assert.equal(result.success, true, `Expected ${quantity} to be valid`);
    }
  });

  await t.test("accepts optional movement metadata", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "10",
      reason: "Purchase received",
      referenceType: "PURCHASE_ORDER",
      referenceId: "PO-1001",
      notes: "Received in good condition",
    });

    assert.equal(result.success, true);
  });

  await t.test("rejects a missing product ID", () => {
    const result = createStockAdjustmentSchema.safeParse({
      type: "IN",
      quantity: "10",
      reason: "Stock received",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects an empty product ID", () => {
    const result = productIdParamsSchema.safeParse({
      productId: " ",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects zero quantities", () => {
    for (const type of ["IN", "OUT", "ADJUSTMENT"] as const) {
      const result = createStockAdjustmentSchema.safeParse({
        productId: "product-123",
        type,
        quantity: "0",
        reason: "Invalid zero movement",
      });

      assert.equal(result.success, false, `Expected zero ${type} to fail`);
    }
  });

  await t.test("rejects negative quantities for IN and OUT", () => {
    for (const type of ["IN", "OUT"] as const) {
      const result = createStockAdjustmentSchema.safeParse({
        productId: "product-123",
        type,
        quantity: "-5",
        reason: "Invalid signed movement",
      });

      assert.equal(result.success, false);
    }
  });

  await t.test("rejects more than four decimal places", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "10.12345",
      reason: "Invalid precision",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects more than fifteen integer digits", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "1234567890123456",
      reason: "Invalid precision",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects non-decimal quantities", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "ten",
      reason: "Invalid quantity",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects unsupported movement types", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "TRANSFER",
      quantity: "10",
      reason: "Unsupported operation",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects a missing or too-short reason", () => {
    for (const reason of ["", "A"]) {
      const result = createStockAdjustmentSchema.safeParse({
        productId: "product-123",
        type: "IN",
        quantity: "10",
        reason,
      });

      assert.equal(result.success, false);
    }
  });

  await t.test("rejects a reason longer than 150 characters", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "10",
      reason: "A".repeat(151),
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects unknown adjustment fields", () => {
    const result = createStockAdjustmentSchema.safeParse({
      productId: "product-123",
      type: "IN",
      quantity: "10",
      reason: "Stock received",
      organizationId: "untrusted-organization",
    });

    assert.equal(result.success, false);
  });

  await t.test("applies default inventory list query values", () => {
    const result = listInventoryQuerySchema.safeParse({});

    assert.equal(result.success, true);

    if (result.success) {
      assert.deepEqual(result.data, {
        page: 1,
        limit: 20,
        sortBy: "updatedAt",
        sortOrder: "desc",
      });
    }
  });

  await t.test("accepts inventory search, filters and sorting", () => {
    const result = listInventoryQuerySchema.safeParse({
      page: "2",
      limit: "50",
      search: "keyboard",
      stockStatus: "LOW_STOCK",
      sortBy: "available",
      sortOrder: "asc",
    });

    assert.equal(result.success, true);
  });

  await t.test("rejects unsupported inventory stock status", () => {
    const result = listInventoryQuerySchema.safeParse({
      stockStatus: "RESERVED",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects unsupported inventory sort fields", () => {
    const result = listInventoryQuerySchema.safeParse({
      sortBy: "quantity",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects inventory page numbers below one", () => {
    const result = listInventoryQuerySchema.safeParse({
      page: "0",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects inventory page sizes above 100", () => {
    const result = listInventoryQuerySchema.safeParse({
      limit: "101",
    });

    assert.equal(result.success, false);
  });

  await t.test("applies default movement history query values", () => {
    const result = listMovementsQuerySchema.safeParse({});

    assert.equal(result.success, true);

    if (result.success) {
      assert.deepEqual(result.data, {
        page: 1,
        limit: 20,
        sortOrder: "desc",
      });
    }
  });

  await t.test("accepts movement type filters", () => {
    const result = listMovementsQuerySchema.safeParse({
      page: "2",
      limit: "25",
      type: "OUT",
      sortOrder: "asc",
    });

    assert.equal(result.success, true);
  });

  await t.test("rejects unsupported movement history filters", () => {
    const result = listMovementsQuerySchema.safeParse({
      type: "TRANSFER",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects unknown inventory query fields", () => {
    const result = listInventoryQuerySchema.safeParse({
      organizationId: "untrusted-organization",
    });

    assert.equal(result.success, false);
  });
});
