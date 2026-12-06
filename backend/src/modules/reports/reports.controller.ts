import type { RequestHandler } from "express";

import { ApiError } from "../../lib/http/api-error.js";
import { sendSuccess } from "../../lib/http/api-response.js";

import {
  getCustomerReport,
  getProductReport,
  getSalesReport,
} from "./reports.service.js";
import { generateReportExport } from "./reports.export.js";

import type {
  ReportExportFormat,
  ReportType,
  ReportsContext,
  ReportsQuery,
} from "./reports.types.js";

type ValidatedRequest = {
  query?: unknown;
  params?: unknown;
};

type ExportQuery = ReportsQuery & {
  format: ReportExportFormat;
};

type ExportParams = {
  reportType: ReportType;
};

function getReportsContext(res: Parameters<RequestHandler>[1]): ReportsContext {
  const organizationId: unknown = res.locals.organizationId;

  if (
    typeof organizationId !== "string" ||
    organizationId.trim().length === 0
  ) {
    throw new ApiError(
      401,
      "ORGANIZATION_CONTEXT_REQUIRED",
      "An authenticated organization context is required.",
    );
  }

  return { organizationId };
}

function getValidatedQuery(res: Parameters<RequestHandler>[1]): ReportsQuery {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const query = validatedRequest?.query;

  if (query === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated request data is unavailable.",
    );
  }

  return query as ReportsQuery;
}

function getExportQuery(res: Parameters<RequestHandler>[1]): ExportQuery {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const query = validatedRequest?.query;

  if (query === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated export query is unavailable.",
    );
  }

  return query as ExportQuery;
}

function getExportParams(res: Parameters<RequestHandler>[1]): ExportParams {
  const validatedRequest = res.locals.validatedRequest as
    | ValidatedRequest
    | undefined;

  const params = validatedRequest?.params;

  if (params === undefined) {
    throw new ApiError(
      500,
      "VALIDATED_REQUEST_MISSING",
      "The validated export parameters are unavailable.",
    );
  }

  return params as ExportParams;
}

function getExportFilename(
  reportType: ReportType,
  format: ReportExportFormat,
  startDate: string,
  endDate: string,
): string {
  return `opspulse-${reportType}-report-${startDate}-to-${endDate}.${format}`;
}

export const getSalesReportController: RequestHandler = async (_req, res) => {
  const context = getReportsContext(res);
  const query = getValidatedQuery(res);

  const result = await getSalesReport(context, query);

  return sendSuccess(res, result);
};

export const getProductReportController: RequestHandler = async (_req, res) => {
  const context = getReportsContext(res);
  const query = getValidatedQuery(res);

  const result = await getProductReport(context, query);

  return sendSuccess(res, result);
};

export const getCustomerReportController: RequestHandler = async (
  _req,
  res,
) => {
  const context = getReportsContext(res);
  const query = getValidatedQuery(res);

  const result = await getCustomerReport(context, query);

  return sendSuccess(res, result);
};

export const exportReportController: RequestHandler = async (_req, res) => {
  const context = getReportsContext(res);
  const { reportType } = getExportParams(res);
  const { format, ...query } = getExportQuery(res);

  let report;

  switch (reportType) {
    case "sales":
      report = await getSalesReport(context, query);
      break;

    case "products":
      report = await getProductReport(context, query);
      break;

    case "customers":
      report = await getCustomerReport(context, query);
      break;
  }

  const file = await generateReportExport(reportType, format, report);

  const contentType =
    format === "csv" ? "text/csv; charset=utf-8" : "application/pdf";

  const filename = getExportFilename(
    reportType,
    format,
    report.period.startDate,
    report.period.endDate,
  );

  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", file.length);
  res.setHeader("Cache-Control", "private, no-store");

  return res.status(200).send(file);
};
