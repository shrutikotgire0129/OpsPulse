import type { z } from "zod";

import type {
  CurrencyOrderAnalytics,
  CurrencyRevenue,
  CurrencyRevenueTrend,
  ReportingPeriod,
} from "../analytics/analytics.types.js";

import type { reportsQuerySchema } from "./reports.schema.js";

export type ReportsQuery = z.infer<typeof reportsQuerySchema>;

/**
 * Organization context comes exclusively from authentication middleware.
 */
export interface ReportsContext {
  organizationId: string;
}

/**
 * Sales report preserves the existing dashboard's currency-safe calculations.
 */
export interface SalesReport {
  period: ReportingPeriod;
  revenueByCurrency: CurrencyRevenue[];
  revenueTrend: CurrencyRevenueTrend[];
  ordersByCurrency: CurrencyOrderAnalytics[];
  totalOrders: number;
}

/**
 * Product sales use historical order-item snapshots.
 * Monetary values and quantities are serialized as decimal strings.
 */
export interface ProductPerformance {
  productId: string | null;
  productName: string;
  sku: string | null;
  currencyCode: string;
  unitsSold: string;
  orderCount: number;
  totalSales: string;
}

/**
 * Current inventory position, not historical inventory during the period.
 */
export interface InventoryInsight {
  productId: string;
  productName: string;
  sku: string | null;
  onHand: string;
  reserved: string;
  available: string;
  reorderLevel: string;
  belowReorderLevel: boolean;
}

export interface ProductReport {
  period: ReportingPeriod;
  products: ProductPerformance[];
  inventoryInsights: InventoryInsight[];
}

/**
 * Customer growth is based on customer creation dates.
 */
export interface CustomerGrowthPoint {
  date: string;
  newCustomers: number;
}

/**
 * Repeat customers have at least two qualifying orders
 * within the selected reporting period.
 */
export interface CustomerSummary {
  newCustomers: number;
  activeCustomers: number;
  repeatCustomers: number;
}

export interface CustomerPurchaseActivity {
  customerId: string;
  customerName: string;
  email: string | null;
  currencyCode: string;
  orderCount: number;
  totalOrderValue: string;
  lastOrderAt: string | null;
}

export interface CustomerReport {
  period: ReportingPeriod;
  summary: CustomerSummary;
  growth: CustomerGrowthPoint[];
  purchaseActivity: CustomerPurchaseActivity[];
}

export type ReportType = "sales" | "products" | "customers";

export type ReportExportFormat = "csv" | "pdf";
