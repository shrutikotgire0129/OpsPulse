import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Express } from "express";
import test from "node:test";

import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../src/modules/auth/session.js";

async function withServer(
  application: Express,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = application.listen(0);

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Unable to determine test server address.");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await callback(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}

test("Inventory production API authentication and authorization integration", async (t) => {
  // Safety guard: never run these tests against the development database.
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Inventory API tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");

  const userIds: string[] = [];
  const organizationIds: string[] = [];

  const tokens = {
    owner: generateSessionToken(),
    manager: generateSessionToken(),
    member: generateSessionToken(),
    analyst: generateSessionToken(),
    outsider: generateSessionToken(),
  };

  try {
    // Create test users for each authorization role.
    const [owner, manager, member, analyst, outsider] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Inventory API Owner",
          email: `inventory-api-owner-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Inventory API Manager",
          email: `inventory-api-manager-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Inventory API Member",
          email: `inventory-api-member-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Inventory API Analyst",
          email: `inventory-api-analyst-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Inventory API Outsider",
          email: `inventory-api-outsider-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
    ]);

    userIds.push(owner.id, manager.id, member.id, analyst.id, outsider.id);

    // Create the organization shared by OWNER, MANAGER, MEMBER and ANALYST.
    const organization = await prisma.organization.create({
      data: {
        name: "Inventory API Test Organization",
        slug: `inventory-api-test-${uniqueId}`,
        currencyCode: "INR",
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(organization.id);

    // Create a separate organization for the outsider.
    const outsiderOrganization = await prisma.organization.create({
      data: {
        name: "Inventory API Outsider Organization",
        slug: `inventory-api-outsider-${uniqueId}`,
        currencyCode: "INR",
        status: "ACTIVE",
      },
      select: { id: true },
    });

    organizationIds.push(outsiderOrganization.id);

    // Assign real database-backed organization memberships.
    await prisma.membership.createMany({
      data: [
        {
          userId: owner.id,
          organizationId: organization.id,
          role: "OWNER",
        },
        {
          userId: manager.id,
          organizationId: organization.id,
          role: "MANAGER",
        },
        {
          userId: member.id,
          organizationId: organization.id,
          role: "MEMBER",
        },
        {
          userId: analyst.id,
          organizationId: organization.id,
          role: "ANALYST",
        },
        {
          userId: outsider.id,
          organizationId: outsiderOrganization.id,
          role: "OWNER",
        },
      ],
    });

    // Store only hashed session tokens in the database.
    await prisma.session.createMany({
      data: [
        {
          userId: owner.id,
          tokenHash: hashSessionToken(tokens.owner),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: manager.id,
          tokenHash: hashSessionToken(tokens.manager),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: member.id,
          tokenHash: hashSessionToken(tokens.member),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: analyst.id,
          tokenHash: hashSessionToken(tokens.analyst),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: outsider.id,
          tokenHash: hashSessionToken(tokens.outsider),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ],
    });

    // Create products in both organizations.
    const product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        name: "Inventory API Test Product",
        slug: `inventory-api-product-${uniqueId}`,
        sku: `INV-${uniqueId}`,
        price: "100.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
      },
    });

    const outsiderProduct = await prisma.product.create({
      data: {
        organizationId: outsiderOrganization.id,
        name: "Outsider Inventory Product",
        slug: `inventory-api-outsider-product-${uniqueId}`,
        price: "50.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
      select: {
        id: true,
      },
    });

    const organizationHeader = {
      "X-Organization-Id": organization.id,
      Origin: new URL(env.FRONTEND_URL).origin,
    };

    const cookie = (token: string) => `${SESSION_COOKIE_NAME}=${token}`;

    const headersFor = (token: string) => ({
      Cookie: cookie(token),
      ...organizationHeader,
    });

    const adjustmentBody = {
      productId: product.id,
      type: "IN",
      quantity: "10.0000",
      reason: "Initial inventory receipt",
      referenceType: "PURCHASE_ORDER",
      referenceId: `PO-${uniqueId}`,
      notes: "Created by Inventory API integration test.",
    };

    await withServer(app, async (baseUrl) => {
      await t.test("rejects unauthenticated inventory requests", async () => {
        const response = await fetch(`${baseUrl}/api/v1/inventory`);

        const payload = await response.json();

        assert.equal(response.status, 401);
        assert.equal(payload.success, false);
      });

      await t.test(
        "rejects authenticated requests without organization selection",
        async () => {
          const response = await fetch(`${baseUrl}/api/v1/inventory`, {
            headers: {
              Cookie: cookie(tokens.owner),
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 401);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "ORGANIZATION_CONTEXT_REQUIRED");
        },
      );

      await t.test("OWNER can list inventory", async () => {
        const response = await fetch(`${baseUrl}/api/v1/inventory?limit=20`, {
          headers: headersFor(tokens.owner),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);

        assert.ok(
          payload.data.items.some(
            (item: { id: string }) => item.id === product.id,
          ),
        );
      });

      await t.test("OWNER can retrieve product inventory detail", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/${product.id}`,
          {
            headers: headersFor(tokens.owner),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.product.id, product.id);
        assert.equal(payload.data.inventory.onHand, "0");
        assert.equal(payload.data.inventory.available, "0");
        assert.equal(payload.data.inventory.movementCount, 0);
      });

      await t.test(
        "OWNER can retrieve empty stock movement history",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/${product.id}/movements`,
            {
              headers: headersFor(tokens.owner),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          assert.deepEqual(payload.data.movements, []);
          assert.equal(payload.data.pagination.total, 0);
        },
      );

      await t.test("OWNER can create a stock IN adjustment", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.owner),
              "Idempotency-Key": `${uniqueId}-owner-adjustment`,
            },
            body: JSON.stringify(adjustmentBody),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 201);
        assert.equal(payload.success, true);
        assert.equal(payload.data.product.id, product.id);
        assert.equal(payload.data.inventory.onHand, "10");
        assert.equal(payload.data.inventory.available, "10");
        assert.equal(payload.data.movement.quantity, "10");
        assert.equal(payload.data.movement.type, "IN");
        assert.equal(payload.data.movement.createdById, owner.id);
      });

      await t.test(
        "rejects stock adjustments without an idempotency key",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...headersFor(tokens.owner),
              },
              body: JSON.stringify(adjustmentBody),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 400);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "IDEMPOTENCY_KEY_REQUIRED");
        },
      );

      await t.test("rejects a blank idempotency key", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.owner),
              "Idempotency-Key": "   ",
            },
            body: JSON.stringify(adjustmentBody),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "INVALID_IDEMPOTENCY_KEY");
      });

      await t.test(
        "rejects an idempotency key longer than 255 characters",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...headersFor(tokens.owner),
                "Idempotency-Key": "k".repeat(256),
              },
              body: JSON.stringify(adjustmentBody),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 400);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "INVALID_IDEMPOTENCY_KEY");
        },
      );

      await t.test(
        "replays an OWNER adjustment with the same key and payload",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...headersFor(tokens.owner),
                "Idempotency-Key": `${uniqueId}-owner-adjustment`,
              },
              body: JSON.stringify(adjustmentBody),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 200);
          assert.equal(payload.success, true);
          const originalMovement = await prisma.stockMovement.findFirst({
            where: {
              idempotencyKey: `${uniqueId}-owner-adjustment`,
            },
          });

          assert.ok(originalMovement);
          assert.equal(payload.data.movement.id, originalMovement.id);
          assert.equal(payload.data.movement.quantity, "10");
        },
      );

      await t.test(
        "rejects an OWNER idempotency key reused with a different payload",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...headersFor(tokens.owner),
                "Idempotency-Key": `${uniqueId}-owner-adjustment`,
              },
              body: JSON.stringify({
                ...adjustmentBody,
                quantity: "11.0000",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 409);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "IDEMPOTENCY_KEY_REUSED");
        },
      );

      await t.test("OWNER can read the created stock movement", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/${product.id}/movements?type=IN`,
          {
            headers: headersFor(tokens.owner),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
        assert.equal(payload.data.movements.length, 1);
        assert.equal(payload.data.movements[0].type, "IN");
        assert.equal(payload.data.movements[0].createdById, owner.id);
        assert.equal(payload.data.pagination.total, 1);
      });

      await t.test("MANAGER can read inventory", async () => {
        const response = await fetch(`${baseUrl}/api/v1/inventory`, {
          headers: headersFor(tokens.manager),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
      });

      await t.test("MANAGER can create stock adjustments", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.manager),
              "Idempotency-Key": `${uniqueId}-manager-adjustment`,
            },
            body: JSON.stringify({
              productId: product.id,
              type: "IN",
              quantity: "2.0000",
              reason: "Manager stock receipt",
            }),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 201);
        assert.equal(payload.success, true);
        assert.equal(payload.data.inventory.onHand, "12");
        assert.equal(payload.data.movement.createdById, manager.id);
      });

      await t.test(
        "concurrent duplicate API adjustments create one movement",
        async () => {
          const idempotencyKey = `${uniqueId}-concurrent-api-adjustment`;
          const body = {
            productId: product.id,
            type: "IN",
            quantity: "1.0000",
            reason: "Concurrent API idempotency test",
          };

          const responses = await Promise.all(
            Array.from({ length: 2 }, () =>
              fetch(`${baseUrl}/api/v1/inventory/adjustments`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...headersFor(tokens.owner),
                  "Idempotency-Key": idempotencyKey,
                },
                body: JSON.stringify(body),
              }),
            ),
          );

          const results = await Promise.all(
            responses.map(async (response) => ({
              status: response.status,
              payload: await response.json(),
            })),
          );

          assert.deepEqual(
            results.map((result) => result.status).sort(),
            [200, 201],
          );

          assert.equal(results.length, 2);

          const firstResult = results[0];
          const secondResult = results[1];

          assert.ok(firstResult);
          assert.ok(secondResult);

          for (const result of results) {
            assert.equal(result.payload.success, true);
          }

          assert.equal(
            firstResult.payload.data.movement.id,
            secondResult.payload.data.movement.id,
          );
          const movementCount = await prisma.stockMovement.count({
            where: {
              organizationId: organization.id,
              idempotencyKey,
            },
          });

          assert.equal(movementCount, 1);

          const inventory = await prisma.inventoryItem.findUniqueOrThrow({
            where: {
              productId_organizationId: {
                organizationId: organization.id,
                productId: product.id,
              },
            },
          });

          assert.equal(inventory.onHand.toString(), "13");
        },
      );

      await t.test("MEMBER can read inventory", async () => {
        const response = await fetch(`${baseUrl}/api/v1/inventory`, {
          headers: headersFor(tokens.member),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
      });

      await t.test("MEMBER cannot create stock adjustments", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.member),
            },
            body: JSON.stringify(adjustmentBody),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 403);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "FORBIDDEN");
      });

      await t.test("ANALYST can read inventory", async () => {
        const response = await fetch(`${baseUrl}/api/v1/inventory`, {
          headers: headersFor(tokens.analyst),
        });

        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.success, true);
      });

      await t.test("ANALYST cannot create stock adjustments", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.analyst),
            },
            body: JSON.stringify(adjustmentBody),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 403);
        assert.equal(payload.success, false);
        assert.equal(payload.error.code, "FORBIDDEN");
      });

      await t.test(
        "rejects users without membership in the selected organization",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/${product.id}`,
            {
              headers: headersFor(tokens.outsider),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 403);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "ORGANIZATION_ACCESS_DENIED");
        },
      );

      await t.test(
        "does not expose another organization's product inventory",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/${product.id}`,
            {
              headers: {
                Cookie: cookie(tokens.outsider),
                "X-Organization-Id": outsiderOrganization.id,
              },
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 404);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "PRODUCT_NOT_FOUND");
        },
      );

      await t.test(
        "rejects stock adjustments for another organization's product",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Cookie: cookie(tokens.owner),
                ...organizationHeader,
                "Idempotency-Key": `${uniqueId}-cross-organization`,
              },
              body: JSON.stringify({
                ...adjustmentBody,
                productId: outsiderProduct.id,
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 404);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "PRODUCT_NOT_FOUND");
        },
      );

      await t.test(
        "allows the same idempotency key in a different organization",
        async () => {
          const idempotencyKey = `${uniqueId}-owner-adjustment`;

          const response = await fetch(
            `${baseUrl}/api/v1/inventory/adjustments`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Cookie: cookie(tokens.outsider),
                "X-Organization-Id": outsiderOrganization.id,
                Origin: new URL(env.FRONTEND_URL).origin,
                "Idempotency-Key": idempotencyKey,
              },
              body: JSON.stringify({
                productId: outsiderProduct.id,
                type: "IN",
                quantity: "1.0000",
                reason: "Separate organization idempotency test",
              }),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 201);
          assert.equal(payload.success, true);
          assert.equal(payload.data.product.id, outsiderProduct.id);
          assert.equal(payload.data.movement.quantity, "1");

          const movementCount = await prisma.stockMovement.count({
            where: {
              organizationId: outsiderOrganization.id,
              idempotencyKey,
            },
          });

          assert.equal(movementCount, 1);
        },
      );

      await t.test("rejects unknown inventory query parameters", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory?unexpected=true`,
          {
            headers: headersFor(tokens.owner),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
      });

      await t.test("rejects invalid stock adjustment quantities", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/inventory/adjustments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headersFor(tokens.owner),
              "Idempotency-Key": `${uniqueId}-invalid-quantity`,
            },
            body: JSON.stringify({
              ...adjustmentBody,
              quantity: "0",
            }),
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
      });

      await t.test(
        "rejects invalid product IDs in inventory routes",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/inventory/${"x".repeat(31)}/movements`,
            {
              headers: headersFor(tokens.owner),
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 400);
          assert.equal(payload.success, false);
        },
      );
    });
  } finally {
    // Remove only records created by this test run.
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

      await prisma.product.deleteMany({
        where: {
          organizationId: { in: organizationIds },
        },
      });

      await prisma.membership.deleteMany({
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
      await prisma.session.deleteMany({
        where: {
          userId: { in: userIds },
        },
      });

      await prisma.membership.deleteMany({
        where: {
          userId: { in: userIds },
        },
      });

      await prisma.user.deleteMany({
        where: {
          id: { in: userIds },
        },
      });
    }

    await prisma.$disconnect();
  }
});
