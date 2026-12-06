import { dashboardQuerySchema } from "../analytics/analytics.schema.js";

/**
 * Validated date-range query parameters for reporting endpoints.
 *
 * Reuses dashboard validation to keep reporting periods consistent.
 */
export const reportsQuerySchema = dashboardQuerySchema;
