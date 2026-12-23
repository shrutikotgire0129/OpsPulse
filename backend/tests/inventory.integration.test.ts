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
  const userIds: string[] = [];

  let context: InventoryContext;
  let otherContext: InventoryContext;
  let productId = "";
  let otherProductId = "";

  try {
    const user = await prisma.user.create({
      data: {
        name: "Inventory Test Actor",
        email: `inventory-actor-${uniqueId}@example.com`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    const otherUser = await prisma.user.create({
      data: {
        name: "Inventory Other Actor",
        email: `inventory-other-actor-${uniqueId}@example.com`,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    userIds.push(user.id, otherUser.id);
    const organization = await prisma.organization.create({
      data: {
        name: `Inventory Test Organization ${uniqueId}`,
        slug: `inventory-test-${uniqueId}`,
        currencyCode: "INR",
      },
    });

    organizationIds.push(organization.id);
    context = {
      organizationId: organization.id,
      userId: user.id,
    };

    const otherOrganization = await prisma.organization.create({
      data: {
        name: `Inventory Other Organization ${uniqueId}`,
        slug: `inventory-other-${uniqueId}`,
        currencyCode: "INR",
      },
    });

    organizationIds.push(otherOrganization.id);
    otherContext = {
      organizationId: otherOrganization.id,
      userId: otherUser.id,
    };

    await prisma.membership.createMany({
      data: [
        {
          userId: user.id,
          organizationId: organization.id,
          role: "OWNER",
        },
        {
          userId: otherUser.id,
          organizationId: otherOrganization.id,
          role: "OWNER",
        },
      ],
    });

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
        const result = await createStockAdjustment(
          context,
          {
            productId,
            type: "IN",
            quantity: "10.5000",
            reason: "Initial stock receipt",
          },
          `${uniqueId}-stock-in`,
        );

        assert.equal(result.inventory.onHand.toString(), "10.5");
        assert.equal(result.inventory.available.toString(), "10.5");
        assert.equal(result.movement.type, "IN");
        assert.equal(result.movement.quantity.toString(), "10.5");
        assert.equal(result.replayed, false);
      },
    );

    await t.test("stores stock OUT as a negative ledger movement", async () => {
      const result = await createStockAdjustment(
        context,
        {
          productId,
          type: "OUT",
          quantity: "2.2500",
          reason: "Damaged stock",
        },
        `${uniqueId}-stock-out`,
      );

      assert.equal(result.inventory.onHand.toString(), "8.25");
      assert.equal(result.movement.type, "OUT");
      assert.equal(result.movement.quantity.toString(), "-2.25");
      assert.equal(result.replayed, false);
    });

    await t.test("supports signed stock adjustments", async () => {
      const result = await createStockAdjustment(
        context,
        {
          productId,
          type: "ADJUSTMENT",
          quantity: "-0.2500",
          reason: "Physical stock correction",
        },
        `${uniqueId}-signed-adjustment`,
      );

      assert.equal(result.inventory.onHand.toString(), "8");
      assert.equal(result.movement.quantity.toString(), "-0.25");
      assert.equal(result.replayed, false);
    });

    await t.test(
      "rejects stock OUT that would make stock negative",
      async () => {
        await assert.rejects(
          () =>
            createStockAdjustment(
              context,
              {
                productId,
                type: "OUT",
                quantity: "9",
                reason: "Excessive stock removal",
              },
              `${uniqueId}-excessive-out`,
            ),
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
            createStockAdjustment(
              context,
              {
                productId: otherProductId,
                type: "IN",
                quantity: "5",
                reason: "Cross organization attempt",
              },
              `${uniqueId}-cross-organization`,
            ),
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
        const results = await Promise.allSettled([
          createStockAdjustment(
            context,
            {
              productId,
              type: "OUT",
              quantity: "7",
              reason: "Concurrent stock removal A",
            },
            `${uniqueId}-concurrent-out-a`,
          ),
          createStockAdjustment(
            context,
            {
              productId,
              type: "OUT",
              quantity: "7",
              reason: "Concurrent stock removal B",
            },
            `${uniqueId}-concurrent-out-b`,
          ),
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

    await t.test(
      "replays the original movement for the same key and payload",
      async () => {
        const key = `${uniqueId}-replay`;
        const input = {
          productId,
          type: "IN" as const,
          quantity: "3",
          reason: "Idempotency replay test",
        };

        const first = await createStockAdjustment(context, input, key);
        const second = await createStockAdjustment(context, input, key);

        assert.equal(first.replayed, false);
        assert.equal(second.replayed, true);
        assert.equal(second.movement.id, first.movement.id);
        assert.equal(second.inventory.onHand.toString(), "4");
        assert.equal(second.inventory.available.toString(), "4");

        const movementCount = await prisma.stockMovement.count({
          where: {
            organizationId: context.organizationId,
            idempotencyKey: key,
          },
        });

        assert.equal(movementCount, 1);

        const detail = await getInventoryDetail(context, productId);
        assert.equal(detail.inventory.onHand, "4");
      },
    );

    await t.test(
      "rejects reuse of an idempotency key with a different payload",
      async () => {
        const key = `${uniqueId}-payload-mismatch`;

        await createStockAdjustment(
          context,
          {
            productId,
            type: "IN",
            quantity: "2",
            reason: "Original payload",
          },
          key,
        );

        await assert.rejects(
          () =>
            createStockAdjustment(
              context,
              {
                productId,
                type: "IN",
                quantity: "3",
                reason: "Changed payload",
              },
              key,
            ),
          (error: unknown) =>
            error instanceof ApiError &&
            error.code === "IDEMPOTENCY_KEY_REUSED" &&
            error.statusCode === 409,
        );

        const movementCount = await prisma.stockMovement.count({
          where: {
            organizationId: context.organizationId,
            idempotencyKey: key,
          },
        });

        assert.equal(movementCount, 1);
      },
    );

    await t.test(
      "allows a failed adjustment key to be reused after stock is replenished",
      async () => {
        const key = `${uniqueId}-failed-retry`;

        const input = {
          productId,
          type: "OUT" as const,
          quantity: "7",
          reason: "Retry after insufficient stock",
        };

        await assert.rejects(
          () => createStockAdjustment(context, input, key),
          (error: unknown) =>
            error instanceof ApiError &&
            error.code === "INSUFFICIENT_STOCK" &&
            error.statusCode === 409,
        );

        const failedMovementCount = await prisma.stockMovement.count({
          where: {
            organizationId: context.organizationId,
            idempotencyKey: key,
          },
        });

        assert.equal(failedMovementCount, 0);

        await createStockAdjustment(
          context,
          {
            productId,
            type: "IN",
            quantity: "7",
            reason: "Replenishment for retry test",
          },
          `${uniqueId}-retry-replenishment`,
        );

        const retry = await createStockAdjustment(context, input, key);

        assert.equal(retry.replayed, false);
        assert.equal(retry.movement.quantity.toString(), "-7");

        const detail = await getInventoryDetail(context, productId);
        assert.equal(detail.inventory.onHand, "6");
      },
    );

    await t.test(
      "allows the same idempotency key in different organizations",
      async () => {
        const key = `${uniqueId}-organization-scope`;

        const first = await createStockAdjustment(
          context,
          {
            productId,
            type: "IN",
            quantity: "1",
            reason: "First organization",
          },
          key,
        );

        const second = await createStockAdjustment(
          otherContext,
          {
            productId: otherProductId,
            type: "IN",
            quantity: "2",
            reason: "Second organization",
          },
          key,
        );

        assert.equal(first.replayed, false);
        assert.equal(second.replayed, false);
        assert.notEqual(first.movement.id, second.movement.id);

        const movementCount = await prisma.stockMovement.count({
          where: {
            idempotencyKey: key,
          },
        });

        assert.equal(movementCount, 2);
      },
    );

    await t.test(
      "creates only one movement for concurrent duplicate requests",
      async () => {
        const key = `${uniqueId}-concurrent-duplicate`;
        const input = {
          productId,
          type: "IN" as const,
          quantity: "4",
          reason: "Concurrent duplicate request",
        };

        const results = await Promise.all([
          createStockAdjustment(context, input, key),
          createStockAdjustment(context, input, key),
        ]);

        assert.equal(
          results.filter((result) => result.replayed === false).length,
          1,
        );

        assert.equal(
          results.filter((result) => result.replayed === true).length,
          1,
        );

        assert.equal(results[0].movement.id, results[1].movement.id);

        const movementCount = await prisma.stockMovement.count({
          where: {
            organizationId: context.organizationId,
            idempotencyKey: key,
          },
        });

        assert.equal(movementCount, 1);

        const detail = await getInventoryDetail(context, productId);
        assert.equal(detail.inventory.onHand, "11");
      },
    );

    await t.test(
      "rejects concurrent reuse of one key across different products in the same organization",
      async () => {
        const competingProduct = await prisma.product.create({
          data: {
            organizationId: context.organizationId,
            name: "Inventory Competing Product",
            slug: `inventory-competing-product-${uniqueId}`,
            sku: `INV-COMPETING-${uniqueId}`,
            price: "75.0000",
            currencyCode: "INR",
            status: "ACTIVE",
          },
        });

        productIds.push(competingProduct.id);

        const key = `${uniqueId}-concurrent-cross-product`;
        const results = await Promise.allSettled([
          createStockAdjustment(
            context,
            {
              productId,
              type: "IN",
              quantity: "1",
              reason: "Concurrent cross-product request",
            },
            key,
          ),
          createStockAdjustment(
            context,
            {
              productId: competingProduct.id,
              type: "IN",
              quantity: "1",
              reason: "Concurrent cross-product request",
            },
            key,
          ),
        ]);

        const fulfilled = results.filter(
          (result) => result.status === "fulfilled",
        );
        const rejected = results.filter(
          (result) => result.status === "rejected",
        );

        assert.equal(fulfilled.length, 1);
        assert.equal(rejected.length, 1);

        const rejection = rejected[0];
        assert.ok(rejection);
        assert.equal(rejection.status, "rejected");
        assert.ok(rejection.reason instanceof ApiError);
        assert.equal(rejection.reason.code, "IDEMPOTENCY_KEY_REUSED");

        const winner = fulfilled[0];
        assert.ok(winner);
        assert.equal(winner.status, "fulfilled");

        const movementCount = await prisma.stockMovement.count({
          where: {
            organizationId: context.organizationId,
            idempotencyKey: key,
          },
        });

        assert.equal(movementCount, 1);

        const firstProductDetail = await getInventoryDetail(context, productId);
        const competingProductDetail = await getInventoryDetail(
          context,
          competingProduct.id,
        );

        const winningProductId = winner.value.product.id;

        assert.equal(
          firstProductDetail.inventory.onHand,
          winningProductId === productId ? "12" : "11",
        );
        assert.equal(
          competingProductDetail.inventory.onHand,
          winningProductId === competingProduct.id ? "1" : "0",
        );
      },
    );
    assert.ok(otherContext.organizationId !== context.organizationId);
  } finally {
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

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: {
          id: { in: userIds },
        },
      });
    }

    await prisma.$disconnect();
  }
});
