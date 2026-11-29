import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { env } from "../src/config/env.js";
import { ApiError } from "../src/lib/http/api-error.js";
import { prisma } from "../src/lib/prisma.js";

import {
  createStockAdjustment,
  getInventoryDetail,
  listInventory,
  listStockMovements,
} from "../src/modules/inventory/inventory.service.js";

import type { InventoryContext } from "../src/modules/inventory/inventory.types.js";

test("Inventory service PostgreSQL integration", async (t) => {
  // Never run destructive integration tests against another database.
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Inventory integration tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");
  const organizationIds: string[] = [];
  const productIds: string[] = [];

  let context: InventoryContext;
  let otherContext: InventoryContext;
  let productId = "";
  let otherProductId = "";

  try {
    const organization = await prisma.organization.create({
      data: {
        name: `Inventory Test Organization ${uniqueId}`,
        slug: `inventory-test-${uniqueId}`,
        currencyCode: "INR",
      },
    });

    organizationIds.push(organization.id);
    context = { organizationId: organization.id };

    const otherOrganization = await prisma.organization.create({
      data: {
        name: `Inventory Other Organization ${uniqueId}`,
        slug: `inventory-other-${uniqueId}`,
        currencyCode: "INR",
      },
    });

    organizationIds.push(otherOrganization.id);
    otherContext = { organizationId: otherOrganization.id };

    const product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        name: "Inventory Test Product",
        slug: `inventory-product-${uniqueId}`,
        sku: `INV-${uniqueId}`,
        price: "100.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
    });

    productId = product.id;
    productIds.push(product.id);

    const otherProduct = await prisma.product.create({
      data: {
        organizationId: otherOrganization.id,
        name: "Other Organization Product",
        slug: `inventory-other-product-${uniqueId}`,
        price: "50.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
    });

    otherProductId = otherProduct.id;
    productIds.push(otherProduct.id);

    await t.test(
      "returns zero stock for a product without inventory",
      async () => {
        const detail = await getInventoryDetail(context, productId);

        assert.equal(detail.product.id, productId);
        assert.equal(detail.inventory.onHand, "0");
        assert.equal(detail.inventory.reserved, "0");
        assert.equal(detail.inventory.available, "0");
        assert.equal(detail.inventory.reorderLevel, "0");
        assert.equal(detail.inventory.movementCount, 0);
      },
    );

    await t.test(
      "creates stock IN and records a positive movement",
      async () => {
        const result = await createStockAdjustment(context, {
          productId,
          type: "IN",
          quantity: "10.5000",
          reason: "Initial stock receipt",
        });

        assert.equal(result.inventory.onHand.toString(), "10.5");
        assert.equal(result.inventory.available.toString(), "10.5");
        assert.equal(result.movement.type, "IN");
        assert.equal(result.movement.quantity.toString(), "10.5");
      },
    );

    await t.test("stores stock OUT as a negative ledger movement", async () => {
      const result = await createStockAdjustment(context, {
        productId,
        type: "OUT",
        quantity: "2.2500",
        reason: "Damaged stock",
      });

      assert.equal(result.inventory.onHand.toString(), "8.25");
      assert.equal(result.movement.type, "OUT");
      assert.equal(result.movement.quantity.toString(), "-2.25");
    });

    await t.test("supports signed stock adjustments", async () => {
      const result = await createStockAdjustment(context, {
        productId,
        type: "ADJUSTMENT",
        quantity: "-0.2500",
        reason: "Physical stock correction",
      });

      assert.equal(result.inventory.onHand.toString(), "8");
      assert.equal(result.movement.quantity.toString(), "-0.25");
    });

    await t.test(
      "rejects stock OUT that would make stock negative",
      async () => {
        await assert.rejects(
          () =>
            createStockAdjustment(context, {
              productId,
              type: "OUT",
              quantity: "9",
              reason: "Excessive stock removal",
            }),
          (error: unknown) =>
            error instanceof ApiError &&
            error.code === "INSUFFICIENT_STOCK" &&
            error.statusCode === 409,
        );

        const detail = await getInventoryDetail(context, productId);
        assert.equal(detail.inventory.onHand, "8");
      },
    );

    await t.test(
      "rejects product IDs belonging to another organization",
      async () => {
        await assert.rejects(
          () =>
            createStockAdjustment(context, {
              productId: otherProductId,
              type: "IN",
              quantity: "5",
              reason: "Cross organization attempt",
            }),
          (error: unknown) =>
            error instanceof ApiError &&
            error.code === "PRODUCT_NOT_FOUND" &&
            error.statusCode === 404,
        );

        await assert.rejects(
          () => getInventoryDetail(context, otherProductId),
          (error: unknown) =>
            error instanceof ApiError && error.code === "PRODUCT_NOT_FOUND",
        );
      },
    );

    await t.test(
      "lists inventory with derived stock status and search",
      async () => {
        const all = await listInventory(context, {
          page: 1,
          limit: 20,
          sortBy: "name",
          sortOrder: "asc",
        });

        assert.equal(all.pagination.total, 1);
        assert.equal(all.items[0]?.id, productId);
        assert.equal(all.items[0]?.onHand, "8.0000");
        assert.equal(all.items[0]?.available, "8.0000");
        assert.equal(all.items[0]?.stockStatus, "IN_STOCK");

        const searched = await listInventory(context, {
          page: 1,
          limit: 20,
          search: `INV-${uniqueId}`,
          sortBy: "name",
          sortOrder: "asc",
        });

        assert.equal(searched.pagination.total, 1);
        assert.equal(searched.items[0]?.id, productId);

        const noMatch = await listInventory(context, {
          page: 1,
          limit: 20,
          search: "definitely-not-a-product",
          sortBy: "name",
          sortOrder: "asc",
        });

        assert.equal(noMatch.pagination.total, 0);
        assert.equal(noMatch.items.length, 0);
      },
    );

    await t.test("filters products with no available stock", async () => {
      const emptyProduct = await prisma.product.create({
        data: {
          organizationId: organization.id,
          name: "Zero Stock Product",
          slug: `zero-stock-${uniqueId}`,
          price: "25.0000",
          currencyCode: "INR",
          status: "ACTIVE",
        },
      });

      productIds.push(emptyProduct.id);

      const result = await listInventory(context, {
        page: 1,
        limit: 20,
        stockStatus: "OUT_OF_STOCK",
        sortBy: "name",
        sortOrder: "asc",
      });

      assert.equal(result.pagination.total, 1);
      assert.equal(result.items[0]?.id, emptyProduct.id);
      assert.equal(result.items[0]?.stockStatus, "OUT_OF_STOCK");
    });

    await t.test("returns paginated movement history", async () => {
      const result = await listStockMovements(context, productId, {
        page: 1,
        limit: 2,
        sortOrder: "desc",
      });

      assert.equal(result.product.id, productId);
      assert.equal(result.movements.length, 2);
      assert.equal(result.pagination.total, 3);
      assert.equal(result.pagination.totalPages, 2);
    });

    await t.test(
      "rejects concurrent stock OUT without overselling",
      async () => {
        // Current balance is 8. Only one of these two 7-unit removals may succeed.
        const results = await Promise.allSettled([
          createStockAdjustment(context, {
            productId,
            type: "OUT",
            quantity: "7",
            reason: "Concurrent stock removal A",
          }),
          createStockAdjustment(context, {
            productId,
            type: "OUT",
            quantity: "7",
            reason: "Concurrent stock removal B",
          }),
        ]);

        const fulfilled = results.filter(
          (result) => result.status === "fulfilled",
        );
        const rejected = results.filter(
          (result) => result.status === "rejected",
        );

        assert.equal(fulfilled.length, 1);
        assert.equal(rejected.length, 1);

        const failure = rejected[0];

        assert.ok(failure?.status === "rejected");
        assert.ok(failure.reason instanceof ApiError);
        assert.equal(failure.reason.code, "INSUFFICIENT_STOCK");

        const detail = await getInventoryDetail(context, productId);
        assert.equal(detail.inventory.onHand, "1");

        const movements = await listStockMovements(context, productId, {
          page: 1,
          limit: 20,
          sortOrder: "desc",
        });

        assert.equal(movements.pagination.total, 4);
      },
    );

    await t.test(
      "returns an empty movement history for a product without stock activity",
      async () => {
        const productWithoutMovements = productIds[2];

        assert.ok(productWithoutMovements);

        const result = await listStockMovements(
          context,
          productWithoutMovements,
          {
            page: 1,
            limit: 20,
            sortOrder: "desc",
          },
        );

        assert.equal(result.product.id, productWithoutMovements);
        assert.equal(result.movements.length, 0);
        assert.equal(result.pagination.total, 0);
      },
    );

    // Ensure the second organization was actually isolated.
    assert.ok(otherContext.organizationId !== context.organizationId);
  } finally {
    // Restrict cleanup to organizations created by this test run.
    if (organizationIds.length > 0) {
      await prisma.stockMovement.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.inventoryItem.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.orderItem.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.payment.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.order.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.product.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.category.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.organization.deleteMany({
        where: {
          id: { in: organizationIds },
        },
      });
    }

    await prisma.$disconnect();
  }
});
