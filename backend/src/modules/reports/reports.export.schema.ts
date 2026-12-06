import { z } from "zod";

import { reportsQuerySchema } from "./reports.schema.js";

/**
 * Removes the export-only format parameter before applying
 * the existing strict reporting date-range validation.
 */
const reportingQueryWithoutFormat = z.preprocess((value) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }

  const { format: _format, ...reportingQuery } = value as Record<
    string,
    unknown
  >;

  return reportingQuery;
}, reportsQuerySchema);

export const reportExportQuerySchema = z
  .object({
    format: z.enum(["csv", "pdf"]).default("csv"),
  })
  .and(reportingQueryWithoutFormat);

export const reportExportParamsSchema = z
  .object({
    reportType: z.enum(["sales", "products", "customers"]),
  })
  .strict();
