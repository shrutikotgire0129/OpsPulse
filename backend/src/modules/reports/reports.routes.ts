import { Router, type Router as ExpressRouter } from "express";

import { authorize } from "../../middleware/authorization.js";
import {
  validateParams,
  validateQuery,
} from "../../middleware/validate-request.js";

import { reportsQuerySchema } from "./reports.schema.js";
import {
  reportExportParamsSchema,
  reportExportQuerySchema,
} from "./reports.export.schema.js";

import {
  exportReportController,
  getCustomerReportController,
  getProductReportController,
  getSalesReportController,
} from "./reports.controller.js";

const reportsRouter: ExpressRouter = Router();

reportsRouter.get(
  "/:reportType/export",
  authorize("reports:read"),
  validateParams(reportExportParamsSchema),
  validateQuery(reportExportQuerySchema),
  exportReportController,
);

reportsRouter.get(
  "/sales",
  authorize("reports:read"),
  validateQuery(reportsQuerySchema),
  getSalesReportController,
);

reportsRouter.get(
  "/products",
  authorize("reports:read"),
  validateQuery(reportsQuerySchema),
  getProductReportController,
);

reportsRouter.get(
  "/customers",
  authorize("reports:read"),
  validateQuery(reportsQuerySchema),
  getCustomerReportController,
);

export { reportsRouter };
