import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";

import { getRevenueAnalytics } from "../analytics/analytics.service.js";
import { resolveReportingPeriod } from "../analytics/analytics.dates.js";

import type {
  ReportsContext,
  ReportsQuery,
  SalesReport,
  ProductReport,
  ProductPerformance,
  InventoryInsight,
  CustomerReport,
} from "./reports.types.js";

export async function getSalesReport(
  context: ReportsContext,
  query: ReportsQuery,
): Promise<SalesReport> {
  const analytics = await getRevenueAnalytics(context, query);

  return {
    period: analytics.period,
    revenueByCurrency: analytics.revenueByCurrency,
    revenueTrend: analytics.revenueTrend,
    ordersByCurrency: analytics.ordersByCurrency,
    totalOrders: analytics.totalOrders,
  };
}

/**
 * Generates product performance for the selected reporting period
 * and current inventory insights for the authenticated organization.
 *
 * Product sales use historical order-item snapshots so that sales remain
 * reportable even if the original product is later deleted.
 */
export async function getProductReport(
  context: ReportsContext,
  query: ReportsQuery,
): Promise<ProductReport> {
  const organization = await prisma.organization.findUnique({
    where: {
      id: context.organizationId,
    },
    select: {
      id: true,
      currencyCode: true,
      timezone: true,
    },
  });

  if (!organization) {
    throw new ApiError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "Organization not found.",
    );
  }

  const period = resolveReportingPeriod(
    query,
    organization.timezone,
    organization.currencyCode,
  );

  const [productRows, inventoryRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        productId: string | null;
        productName: string;
        sku: string | null;
        currencyCode: string;
        unitsSold: string;
        orderCount: string;
        totalSales: string;
      }>
    >(Prisma.sql`
      SELECT
        oi."productId" AS "productId",
        oi."productName" AS "productName",
        oi."sku" AS "sku",
        o."currencyCode" AS "currencyCode",
        COALESCE(SUM(oi."quantity"), 0)::text AS "unitsSold",
        COUNT(DISTINCT o."id")::text AS "orderCount",
        COALESCE(SUM(oi."lineTotal"), 0)::text AS "totalSales"
      FROM "OrderItem" oi
      INNER JOIN "Order" o
        ON o."id" = oi."orderId"
        AND o."organizationId" = oi."organizationId"
      WHERE oi."organizationId" = ${context.organizationId}
        AND o."organizationId" = ${context.organizationId}
        AND o."status" NOT IN ('DRAFT', 'CANCELLED')
        AND COALESCE(o."placedAt", o."createdAt") >= ${period.startInclusive}
        AND COALESCE(o."placedAt", o."createdAt") < ${period.endExclusive}
      GROUP BY
        oi."productId",
        oi."productName",
        oi."sku",
        o."currencyCode"
      ORDER BY
        SUM(oi."lineTotal") DESC,
        oi."productName" ASC,
        o."currencyCode" ASC
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        productName: string;
        sku: string | null;
        onHand: string;
        reserved: string;
        available: string;
        reorderLevel: string;
        belowReorderLevel: boolean;
      }>
    >(Prisma.sql`
      SELECT
        p."id" AS "productId",
        p."name" AS "productName",
        p."sku" AS "sku",
        COALESCE(i."onHand", 0)::text AS "onHand",
        COALESCE(i."reserved", 0)::text AS "reserved",
        (
          COALESCE(i."onHand", 0) -
          COALESCE(i."reserved", 0)
        )::text AS "available",
        COALESCE(i."reorderLevel", 0)::text AS "reorderLevel",
        (
          COALESCE(i."onHand", 0) -
          COALESCE(i."reserved", 0)
        ) <= COALESCE(i."reorderLevel", 0) AS "belowReorderLevel"
      FROM "Product" p
      LEFT JOIN "InventoryItem" i
        ON i."productId" = p."id"
        AND i."organizationId" = p."organizationId"
      WHERE p."organizationId" = ${context.organizationId}
      ORDER BY
        (
          COALESCE(i."onHand", 0) -
          COALESCE(i."reserved", 0)
        ) ASC,
        p."name" ASC
    `),
  ]);

  const products: ProductPerformance[] = productRows.map((row) => ({
    ...row,
    orderCount: Number(row.orderCount),
  }));

  const inventoryInsights: InventoryInsight[] = inventoryRows;

  return {
    period,
    products,
    inventoryInsights,
  };
}

/**
 * Generates customer growth and purchase activity for the selected period.
 *
 * Active customers have at least one qualifying order during the period.
 * Repeat customers have at least two qualifying orders during the period.
 * Purchase totals remain separated by currency.
 */
export async function getCustomerReport(
  context: ReportsContext,
  query: ReportsQuery,
): Promise<CustomerReport> {
  const organization = await prisma.organization.findUnique({
    where: {
      id: context.organizationId,
    },
    select: {
      id: true,
      currencyCode: true,
      timezone: true,
    },
  });

  if (!organization) {
    throw new ApiError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "Organization not found.",
    );
  }

  const period = resolveReportingPeriod(
    query,
    organization.timezone,
    organization.currencyCode,
  );

  const qualifyingOrders = Prisma.sql`
    o."organizationId" = ${context.organizationId}
    AND o."status" NOT IN ('DRAFT', 'CANCELLED')
    AND COALESCE(o."placedAt", o."createdAt") >= ${period.startInclusive}
    AND COALESCE(o."placedAt", o."createdAt") < ${period.endExclusive}
  `;

  const [summaryRows, growthRows, activityRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        activeCustomers: string;
        repeatCustomers: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*)::text AS "activeCustomers",
        COUNT(*) FILTER (
          WHERE customer_orders."orderCount" >= 2
        )::text AS "repeatCustomers"
      FROM (
        SELECT
          o."customerId",
          COUNT(*) AS "orderCount"
        FROM "Order" o
        WHERE ${qualifyingOrders}
          AND o."customerId" IS NOT NULL
        GROUP BY o."customerId"
      ) customer_orders
    `),
    prisma.$queryRaw<
      Array<{
        date: string;
        newCustomers: number;
      }>
    >(Prisma.sql`
      SELECT
        customer_dates."date",
        COUNT(*)::int AS "newCustomers"
      FROM (
        SELECT
          TO_CHAR(
            (
              (c."createdAt" AT TIME ZONE 'UTC')
              AT TIME ZONE ${period.timezone}
            )::date,
            'YYYY-MM-DD'
          ) AS "date"
        FROM "Customer" c
        WHERE c."organizationId" = ${context.organizationId}
          AND c."createdAt" >= ${period.startInclusive}
          AND c."createdAt" < ${period.endExclusive}
      ) customer_dates
      GROUP BY customer_dates."date"
      ORDER BY customer_dates."date" ASC
    `),
    prisma.$queryRaw<
      Array<{
        customerId: string;
        customerName: string;
        email: string | null;
        currencyCode: string;
        orderCount: string;
        totalOrderValue: string;
        lastOrderAt: Date | null;
      }>
    >(Prisma.sql`
      SELECT
        c."id" AS "customerId",
        CONCAT_WS(' ', c."firstName", c."lastName") AS "customerName",
        c."email" AS "email",
        o."currencyCode" AS "currencyCode",
        COUNT(o."id")::text AS "orderCount",
        COALESCE(SUM(o."grandTotal"), 0)::text AS "totalOrderValue",
        MAX(COALESCE(o."placedAt", o."createdAt")) AS "lastOrderAt"
      FROM "Customer" c
      INNER JOIN "Order" o
        ON o."customerId" = c."id"
        AND o."organizationId" = c."organizationId"
      WHERE c."organizationId" = ${context.organizationId}
        AND ${qualifyingOrders}
      GROUP BY
        c."id",
        c."firstName",
        c."lastName",
        c."email",
        o."currencyCode"
      ORDER BY
        MAX(COALESCE(o."placedAt", o."createdAt")) DESC,
        c."id" ASC,
        o."currencyCode" ASC
    `),
  ]);

  const summary = {
    newCustomers: growthRows.reduce(
      (total, row) => total + row.newCustomers,
      0,
    ),
    activeCustomers: Number(summaryRows[0]?.activeCustomers ?? 0),
    repeatCustomers: Number(summaryRows[0]?.repeatCustomers ?? 0),
  };

  return {
    period,
    summary,
    growth: growthRows,
    purchaseActivity: activityRows.map((row) => ({
      ...row,
      orderCount: Number(row.orderCount),
      lastOrderAt: row.lastOrderAt?.toISOString() ?? null,
    })),
  };
}
