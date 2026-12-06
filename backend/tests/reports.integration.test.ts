import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";

import {
  getCustomerReport,
  getProductReport,
  getSalesReport,
} from "../src/modules/reports/reports.service.js";

import { reportsQuerySchema } from "../src/modules/reports/reports.schema.js";

import type { ReportsContext } from "../src/modules/reports/reports.types.js";

test("Reports service PostgreSQL integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Integration tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");
  const organizationIds: string[] = [];

  try {
    const firstOrganization = await prisma.organization.create({
      data: {
        name: `Reports Organization A ${uniqueId}`,
        slug: `opspulse-reports-a-${uniqueId}`,
        currencyCode: "INR",
        timezone: "UTC",
      },
    });

    organizationIds.push(firstOrganization.id);

    const secondOrganization = await prisma.organization.create({
      data: {
        name: `Reports Organization B ${uniqueId}`,
        slug: `opspulse-reports-b-${uniqueId}`,
        currencyCode: "USD",
        timezone: "UTC",
      },
    });

    organizationIds.push(secondOrganization.id);

    const firstContext: ReportsContext = {
      organizationId: firstOrganization.id,
    };

    const secondContext: ReportsContext = {
      organizationId: secondOrganization.id,
    };

    const query = reportsQuerySchema.parse({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });

    const customer = await prisma.customer.create({
      data: {
        organizationId: firstOrganization.id,
        firstName: "Reports",
        lastName: "Customer",
        email: `reports-${uniqueId}@example.com`,
        status: "ACTIVE",
        createdAt: new Date("2026-11-05T10:00:00.000Z"),
      },
    });

    const product = await prisma.product.create({
      data: {
        organizationId: firstOrganization.id,
        name: "Reports Test Product",
        slug: `reports-product-${uniqueId}`,
        sku: `REPORT-${uniqueId}`,
        price: "100.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
    });

    const secondProduct = await prisma.product.create({
      data: {
        organizationId: firstOrganization.id,
        name: "Low Stock Product",
        slug: `reports-low-stock-${uniqueId}`,
        sku: `LOW-${uniqueId}`,
        price: "50.0000",
        currencyCode: "INR",
        status: "ACTIVE",
      },
    });

    await prisma.inventoryItem.create({
      data: {
        organizationId: firstOrganization.id,
        productId: product.id,
        onHand: "10.0000",
        reserved: "2.0000",
        reorderLevel: "5.0000",
      },
    });

    await prisma.inventoryItem.create({
      data: {
        organizationId: firstOrganization.id,
        productId: secondProduct.id,
        onHand: "3.0000",
        reserved: "1.0000",
        reorderLevel: "3.0000",
      },
    });

    const firstOrder = await prisma.order.create({
      data: {
        organizationId: firstOrganization.id,
        customerId: customer.id,
        orderNumber: `REPORT-ORDER-1-${uniqueId}`,
        status: "CONFIRMED",
        currencyCode: "INR",
        subtotal: "200.0000",
        discountTotal: "0",
        taxTotal: "0",
        shippingTotal: "0",
        grandTotal: "200.0000",
        placedAt: new Date("2026-11-10T12:00:00.000Z"),
        createdAt: new Date("2026-11-10T12:00:00.000Z"),
      },
    });

    const secondOrder = await prisma.order.create({
      data: {
        organizationId: firstOrganization.id,
        customerId: customer.id,
        orderNumber: `REPORT-ORDER-2-${uniqueId}`,
        status: "DELIVERED",
        currencyCode: "INR",
        subtotal: "100.0000",
        discountTotal: "0",
        taxTotal: "0",
        shippingTotal: "0",
        grandTotal: "100.0000",
        placedAt: new Date("2026-11-20T12:00:00.000Z"),
        createdAt: new Date("2026-11-20T12:00:00.000Z"),
      },
    });

    await prisma.orderItem.createMany({
      data: [
        {
          organizationId: firstOrganization.id,
          orderId: firstOrder.id,
          productId: product.id,
          lineNumber: 1,
          productName: product.name,
          sku: product.sku,
          quantity: "2.0000",
          unitPrice: "100.0000",
          lineTotal: "200.0000",
        },
        {
          organizationId: firstOrganization.id,
          orderId: secondOrder.id,
          productId: product.id,
          lineNumber: 1,
          productName: product.name,
          sku: product.sku,
          quantity: "1.0000",
          unitPrice: "100.0000",
          lineTotal: "100.0000",
        },
      ],
    });

    const foreignCustomer = await prisma.customer.create({
      data: {
        organizationId: secondOrganization.id,
        firstName: "Foreign",
        lastName: "Customer",
        status: "ACTIVE",
        createdAt: new Date("2026-11-08T10:00:00.000Z"),
      },
    });

    const foreignOrder = await prisma.order.create({
      data: {
        organizationId: secondOrganization.id,
        customerId: foreignCustomer.id,
        orderNumber: `FOREIGN-ORDER-${uniqueId}`,
        status: "CONFIRMED",
        currencyCode: "USD",
        subtotal: "999.0000",
        discountTotal: "0",
        taxTotal: "0",
        shippingTotal: "0",
        grandTotal: "999.0000",
        placedAt: new Date("2026-11-15T12:00:00.000Z"),
        createdAt: new Date("2026-11-15T12:00:00.000Z"),
      },
    });

    await prisma.orderItem.create({
      data: {
        organizationId: secondOrganization.id,
        orderId: foreignOrder.id,
        productId: null,
        lineNumber: 1,
        productName: "Foreign Product",
        sku: "FOREIGN-SKU",
        quantity: "1.0000",
        unitPrice: "999.0000",
        lineTotal: "999.0000",
      },
    });

    await t.test(
      "sales report uses organization-scoped order totals",
      async () => {
        const result = await getSalesReport(firstContext, query);

        assert.equal(result.totalOrders, 2);

        assert.deepEqual(result.ordersByCurrency, [
          {
            currencyCode: "INR",
            orderCount: 2,
            totalOrderValue: "300.0000",
            averageOrderValue: "150.0000",
          },
        ]);

        // No successful payments were created in this fixture.
        assert.deepEqual(result.revenueByCurrency, []);
        assert.deepEqual(result.revenueTrend, []);
      },
    );

    await t.test(
      "product report aggregates historical order-item data and inventory",
      async () => {
        const result = await getProductReport(firstContext, query);

        assert.equal(result.products.length, 1);

        assert.deepEqual(result.products[0], {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          currencyCode: "INR",
          unitsSold: "3.0000",
          orderCount: 2,
          totalSales: "300.0000",
        });

        const stockedProduct = result.inventoryInsights.find(
          (item) => item.productId === product.id,
        );

        assert.ok(stockedProduct);
        assert.equal(stockedProduct.onHand, "10.0000");
        assert.equal(stockedProduct.reserved, "2.0000");
        assert.equal(stockedProduct.available, "8.0000");
        assert.equal(stockedProduct.reorderLevel, "5.0000");
        assert.equal(stockedProduct.belowReorderLevel, false);

        const lowStockProduct = result.inventoryInsights.find(
          (item) => item.productId === secondProduct.id,
        );

        assert.ok(lowStockProduct);
        assert.equal(lowStockProduct.available, "2.0000");
        assert.equal(lowStockProduct.belowReorderLevel, true);

        assert.equal(
          result.products.some(
            (item) => item.productName === "Foreign Product",
          ),
          false,
        );
      },
    );

    await t.test(
      "customer report calculates growth and repeat purchase activity",
      async () => {
        const result = await getCustomerReport(firstContext, query);

        assert.deepEqual(result.summary, {
          newCustomers: 1,
          activeCustomers: 1,
          repeatCustomers: 1,
        });

        assert.deepEqual(result.growth, [
          {
            date: "2026-11-05",
            newCustomers: 1,
          },
        ]);

        assert.equal(result.purchaseActivity.length, 1);

        assert.deepEqual(result.purchaseActivity[0], {
          customerId: customer.id,
          customerName: "Reports Customer",
          email: customer.email,
          currencyCode: "INR",
          orderCount: 2,
          totalOrderValue: "300.0000",
          lastOrderAt: "2026-11-20T12:00:00.000Z",
        });
      },
    );

    await t.test(
      "reports exclude records belonging to another organization",
      async () => {
        const sales = await getSalesReport(secondContext, query);
        const products = await getProductReport(secondContext, query);
        const customers = await getCustomerReport(secondContext, query);

        assert.equal(sales.totalOrders, 1);
        assert.equal(sales.ordersByCurrency[0]?.currencyCode, "USD");
        assert.equal(sales.ordersByCurrency[0]?.totalOrderValue, "999.0000");

        assert.equal(products.products.length, 1);
        assert.equal(products.products[0]?.productName, "Foreign Product");

        assert.equal(customers.summary.newCustomers, 1);
        assert.equal(customers.summary.activeCustomers, 1);
        assert.equal(customers.summary.repeatCustomers, 0);
        assert.equal(customers.purchaseActivity.length, 1);
        assert.equal(
          customers.purchaseActivity[0]?.customerId,
          foreignCustomer.id,
        );
      },
    );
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

      await prisma.paymentRefund.deleteMany({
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

      await prisma.customer.deleteMany({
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
  }
});
