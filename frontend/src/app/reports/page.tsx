"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Package,
  RefreshCw,
  Repeat2,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/layout/app-shell";
import { MetricCard } from "@/components/dashboard/metric-card";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import {
  useReport,
  type CustomerReport,
  type ProductReport,
  type ReportRange,
  type ReportType,
  type SalesReport,
} from "@/hooks/use-reports";
import { apiDownload } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const INPUT_CLASS =
  "h-10 rounded-lg border border-border bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10";

const TABS: { value: ReportType; label: string }[] = [
  { value: "sales", label: "Sales" },
  { value: "products", label: "Products" },
  { value: "customers", label: "Customers" },
];

function formatCurrency(
  amount: string | number,
  currencyCode: string,
  compact = false,
): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currencyCode,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
  }).format(Number(amount));
}

function formatNumber(value: string | number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-xs text-slate-400">{description}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-36 items-center justify-center px-5 text-center">
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}

function SalesReportView({ report }: { report: SalesReport }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total orders"
          value={formatNumber(report.totalOrders)}
          description="Qualifying orders in this period"
          icon={ShoppingCart}
          color="bg-[#F1ECFA] text-[#7955C8]"
        />

        {report.revenueByCurrency.slice(0, 3).map((item) => (
          <MetricCard
            key={item.currencyCode}
            title={`Net revenue · ${item.currencyCode}`}
            value={formatCurrency(item.netRevenue, item.currencyCode, true)}
            description={`Gross ${formatCurrency(item.grossRevenue, item.currencyCode, true)} · Refunds ${formatCurrency(item.refunds, item.currencyCode, true)}`}
            icon={Wallet}
            color="bg-emerald-50 text-emerald-600"
          />
        ))}
      </div>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Revenue by currency"
          description="Gross revenue, refunds and net revenue for the selected period"
        />

        {report.revenueByCurrency.length === 0 ? (
          <EmptyState message="No revenue data is available for this period." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-400">
                  <th className="pb-3 font-medium">Currency</th>
                  <th className="pb-3 text-right font-medium">Gross revenue</th>
                  <th className="pb-3 text-right font-medium">Refunds</th>
                  <th className="pb-3 text-right font-medium">Net revenue</th>
                </tr>
              </thead>
              <tbody>
                {report.revenueByCurrency.map((item) => (
                  <tr key={item.currencyCode} className="border-b border-slate-100 last:border-0">
                    <td className="py-4 font-semibold text-slate-700">{item.currencyCode}</td>
                    <td className="py-4 text-right text-slate-600">
                      {formatCurrency(item.grossRevenue, item.currencyCode)}
                    </td>
                    <td className="py-4 text-right text-rose-600">
                      {formatCurrency(item.refunds, item.currencyCode)}
                    </td>
                    <td className="py-4 text-right font-semibold text-slate-900">
                      {formatCurrency(item.netRevenue, item.currencyCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Revenue trends"
          description="Revenue performance over time, shown separately for each currency"
        />

        {report.revenueTrend.every((series) => series.points.length === 0) ? (
          <EmptyState message="No revenue trend data is available for this period." />
        ) : (
          <div className="mt-6 space-y-8">
            {report.revenueTrend.map((series) => (
              <div key={series.currencyCode}>
                <p className="mb-3 text-xs font-semibold text-slate-600">
                  {series.currencyCode}
                </p>
                {series.points.length === 0 ? (
                  <p className="text-xs text-slate-400">No trend data.</p>
                ) : (
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={series.points.map((point) => ({
                          date: point.date,
                          grossRevenue: Number(point.grossRevenue),
                          refunds: Number(point.refunds),
                          netRevenue: Number(point.netRevenue),
                        }))}
                        margin={{ top: 8, right: 12, left: 8, bottom: 4 }}
                      >
                        <CartesianGrid stroke="#F1F0F5" strokeDasharray="4 4" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: "#94A3B8", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={20}
                        />
                        <YAxis
                          tickFormatter={(value: number) =>
                            formatCurrency(value, series.currencyCode, true)
                          }
                          tick={{ fill: "#94A3B8", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          width={76}
                        />
                        <Tooltip
                          formatter={(value, name) => [
                            formatCurrency(Number(value ?? 0), series.currencyCode),
                            name,
                          ]}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #E2E8F0",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "12px" }} />
                        <Line
                          type="monotone"
                          dataKey="grossRevenue"
                          name="Gross revenue"
                          stroke="#94A3B8"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="refunds"
                          name="Refunds"
                          stroke="#E58B8B"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="netRevenue"
                          name="Net revenue"
                          stroke="#7955C8"
                          strokeWidth={2.5}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Orders by currency"
          description="Order volume, total order value and average order value"
        />

        {report.ordersByCurrency.length === 0 ? (
          <EmptyState message="No qualifying orders are available for this period." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-400">
                  <th className="pb-3 font-medium">Currency</th>
                  <th className="pb-3 text-right font-medium">Orders</th>
                  <th className="pb-3 text-right font-medium">Total order value</th>
                  <th className="pb-3 text-right font-medium">Average order value</th>
                </tr>
              </thead>
              <tbody>
                {report.ordersByCurrency.map((item) => (
                  <tr key={item.currencyCode} className="border-b border-slate-100 last:border-0">
                    <td className="py-4 font-semibold text-slate-700">{item.currencyCode}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.orderCount)}</td>
                    <td className="py-4 text-right text-slate-600">
                      {formatCurrency(item.totalOrderValue, item.currencyCode)}
                    </td>
                    <td className="py-4 text-right font-semibold text-slate-900">
                      {formatCurrency(item.averageOrderValue, item.currencyCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ProductReportView({ report }: { report: ProductReport }) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Best-selling products"
          description="Product sales based on qualifying order items in the selected period"
        />

        {report.products.length === 0 ? (
          <EmptyState message="No product sales are available for this period." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-400">
                  <th className="pb-3 font-medium">Product</th>
                  <th className="pb-3 font-medium">SKU</th>
                  <th className="pb-3 text-right font-medium">Units sold</th>
                  <th className="pb-3 text-right font-medium">Orders</th>
                  <th className="pb-3 text-right font-medium">Currency</th>
                  <th className="pb-3 text-right font-medium">Total sales</th>
                </tr>
              </thead>
              <tbody>
                {report.products.map((item, index) => (
                  <tr
                    key={`${item.productId ?? "deleted"}-${item.sku ?? index}-${index}`}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-4 font-medium text-slate-800">{item.productName}</td>
                    <td className="py-4 text-slate-500">{item.sku ?? "—"}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.unitsSold)}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.orderCount)}</td>
                    <td className="py-4 text-right text-slate-600">{item.currencyCode}</td>
                    <td className="py-4 text-right font-semibold text-slate-900">
                      {formatCurrency(item.totalSales, item.currencyCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Current inventory insights"
          description="Current stock levels compared with configured reorder levels"
        />

        {report.inventoryInsights.length === 0 ? (
          <EmptyState message="No inventory records are available." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-400">
                  <th className="pb-3 font-medium">Product</th>
                  <th className="pb-3 font-medium">SKU</th>
                  <th className="pb-3 text-right font-medium">On hand</th>
                  <th className="pb-3 text-right font-medium">Reserved</th>
                  <th className="pb-3 text-right font-medium">Available</th>
                  <th className="pb-3 text-right font-medium">Reorder level</th>
                  <th className="pb-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {report.inventoryInsights.map((item) => (
                  <tr key={item.productId} className="border-b border-slate-100 last:border-0">
                    <td className="py-4 font-medium text-slate-800">{item.productName}</td>
                    <td className="py-4 text-slate-500">{item.sku ?? "—"}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.onHand)}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.reserved)}</td>
                    <td className="py-4 text-right font-semibold text-slate-800">
                      {formatNumber(item.available)}
                    </td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.reorderLevel)}</td>
                    <td className="py-4 text-right">
                      {item.belowReorderLevel ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600">
                          <AlertTriangle size={12} />
                          Low stock
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-600">
                          Healthy
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function CustomerReportView({ report }: { report: CustomerReport }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          title="New customers"
          value={formatNumber(report.summary.newCustomers)}
          description="Customers acquired during this period"
          icon={Users}
          color="bg-[#F1ECFA] text-[#7955C8]"
        />
        <MetricCard
          title="Active customers"
          value={formatNumber(report.summary.activeCustomers)}
          description="Customers with qualifying orders"
          icon={TrendingUp}
          color="bg-emerald-50 text-emerald-600"
        />
        <MetricCard
          title="Repeat customers"
          value={formatNumber(report.summary.repeatCustomers)}
          description="Customers with multiple qualifying orders"
          icon={Repeat2}
          color="bg-amber-50 text-amber-600"
        />
      </div>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Customer growth"
          description="New customer registrations over the selected period"
        />

        {report.growth.length === 0 ? (
          <EmptyState message="No customer growth data is available for this period." />
        ) : (
          <div className="mt-6 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={report.growth} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                <CartesianGrid stroke="#F1F0F5" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#94A3B8", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#94A3B8", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [formatNumber(Number(value ?? 0)), "New customers"]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="newCustomers"
                  name="New customers"
                  stroke="#7955C8"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm sm:p-6">
        <SectionHeading
          title="Customer purchase activity"
          description="Qualifying order activity grouped by customer and currency"
        />

        {report.purchaseActivity.length === 0 ? (
          <EmptyState message="No customer purchase activity is available for this period." />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-400">
                  <th className="pb-3 font-medium">Customer</th>
                  <th className="pb-3 font-medium">Email</th>
                  <th className="pb-3 text-right font-medium">Orders</th>
                  <th className="pb-3 text-right font-medium">Currency</th>
                  <th className="pb-3 text-right font-medium">Total order value</th>
                  <th className="pb-3 text-right font-medium">Last order</th>
                </tr>
              </thead>
              <tbody>
                {report.purchaseActivity.map((item) => (
                  <tr
                    key={`${item.customerId}-${item.currencyCode}`}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-4 font-medium text-slate-800">{item.customerName}</td>
                    <td className="py-4 text-slate-500">{item.email ?? "—"}</td>
                    <td className="py-4 text-right text-slate-600">{formatNumber(item.orderCount)}</td>
                    <td className="py-4 text-right text-slate-600">{item.currencyCode}</td>
                    <td className="py-4 text-right font-semibold text-slate-900">
                      {formatCurrency(item.totalOrderValue, item.currencyCode)}
                    </td>
                    <td className="py-4 text-right text-slate-500">
                      {item.lastOrderAt
                        ? new Intl.DateTimeFormat("en-IN", {
                            dateStyle: "medium",
                          }).format(new Date(item.lastOrderAt))
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ReportsContent() {
  const { selectedOrganization } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;

  const [reportType, setReportType] = useState<ReportType>("sales");
  const [range, setRange] = useState<ReportRange>("30d");
  const [customMode, setCustomMode] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState("");
  const [draftEndDate, setDraftEndDate] = useState("");
  const [appliedDates, setAppliedDates] = useState<{
    startDate: string;
    endDate: string;
  } | null>(null);
  const [dateError, setDateError] = useState("");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [exportError, setExportError] = useState("");

  const reportQuery = useReport(
    organizationId,
    reportType,
    range,
    appliedDates?.startDate,
    appliedDates?.endDate,
  );

  function handleRangeChange(value: string) {
    if (value === "custom") {
      setCustomMode(true);
      setDateError("");
      return;
    }

    setRange(value as ReportRange);
    setCustomMode(false);
    setAppliedDates(null);
    setDraftStartDate("");
    setDraftEndDate("");
    setDateError("");
  }

  function applyCustomDates() {
    if (!draftStartDate || !draftEndDate) {
      setDateError("Select both a start date and an end date.");
      return;
    }

    if (draftStartDate > draftEndDate) {
      setDateError("Start date must be on or before the end date.");
      return;
    }

    setAppliedDates({
      startDate: draftStartDate,
      endDate: draftEndDate,
    });
    setDateError("");
  }

  async function handleExport(format: "csv" | "pdf") {
    if (!organizationId) return;

    setExporting(format);
    setExportError("");

    try {
      const params = new URLSearchParams();
      params.set("format", format);
      params.set("range", range);

      if (appliedDates) {
        params.set("startDate", appliedDates.startDate);
        params.set("endDate", appliedDates.endDate);
      }

      const result = await apiDownload(
        `/api/v1/reports/${reportType}/export?${params.toString()}`,
        organizationId,
      );

      if (result.blob.size === 0) {
        throw new Error("The server returned an empty report file.");
      }

      const objectUrl = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download =
        result.filename ?? `opspulse-${reportType}-report.${format}`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (cause: unknown) {
      setExportError(
        cause instanceof Error ? cause.message : "Unable to download the report.",
      );
    } finally {
      setExporting(null);
    }
  }

  const periodLabel = appliedDates
    ? `${formatDate(appliedDates.startDate)} – ${formatDate(appliedDates.endDate)}`
    : range === "12m"
      ? "Last 12 months"
      : `Last ${range.replace("d", " days")}`;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 px-5 py-7 sm:px-8">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Analyze sales, product performance and customer activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport("csv")}
            disabled={Boolean(exporting)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting === "csv" ? (
              <RefreshCw size={15} className="animate-spin" />
            ) : (
              <FileSpreadsheet size={15} />
            )}
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => void handleExport("pdf")}
            disabled={Boolean(exporting)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-3 text-sm font-medium text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting === "pdf" ? (
              <RefreshCw size={15} className="animate-spin" />
            ) : (
              <FileText size={15} />
            )}
            Export PDF
          </button>
        </div>
      </div>

      {exportError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <p>{exportError}</p>
        </div>
      )}

      <section className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setReportType(tab.value);
                  setExportError("");
                }}
                aria-pressed={reportType === tab.value}
                className={`rounded-md px-4 py-2 text-sm font-medium transition ${
                  reportType === tab.value
                    ? "bg-white text-[#7955C8] shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="report-range" className="text-xs font-medium text-slate-500">
              Date range
            </label>
            <select
              id="report-range"
              value={customMode ? "custom" : range}
              onChange={(event) => handleRangeChange(event.target.value)}
              className={INPUT_CLASS}
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="12m">Last 12 months</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
        </div>

        {customMode && (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="report-start-date" className="mb-1.5 block text-xs font-medium text-slate-500">
                Start date
              </label>
              <input
                id="report-start-date"
                type="date"
                value={draftStartDate}
                max={draftEndDate || undefined}
                onChange={(event) => setDraftStartDate(event.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>

            <div className="flex-1">
              <label htmlFor="report-end-date" className="mb-1.5 block text-xs font-medium text-slate-500">
                End date
              </label>
              <input
                id="report-end-date"
                type="date"
                value={draftEndDate}
                min={draftStartDate || undefined}
                onChange={(event) => setDraftEndDate(event.target.value)}
                className={`${INPUT_CLASS} w-full`}
              />
            </div>

            <button
              type="button"
              onClick={applyCustomDates}
              className="h-10 rounded-lg bg-[#7955C8] px-5 text-sm font-medium text-white transition hover:bg-[#6247AA]"
            >
              Apply dates
            </button>
          </div>
        )}

        {dateError && (
          <p role="alert" className="mt-3 text-xs text-rose-600">{dateError}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-xs text-slate-500">
            Reporting period: <span className="font-medium text-slate-700">{periodLabel}</span>
          </p>
          {reportQuery.status === "success" && (
            <p className="text-xs text-slate-400">
              Timezone: {reportQuery.data.period.timezone}
            </p>
          )}
        </div>
      </section>

      {reportQuery.status === "loading" && (
        <div className="rounded-xl border border-border bg-white">
          <DataFetchState
            status="loading"
            variant="standard"
            loadingMessage="Loading report data..."
            errorTitle=""
            errorMessage=""
            errorIcon={<AlertCircle size={20} />}
            onRetry={reportQuery.retry}
          />
        </div>
      )}

      {reportQuery.status === "error" && (
        <div className="rounded-xl border border-border bg-white">
          <DataFetchState
            status="error"
            variant="standard"
            loadingMessage=""
            errorTitle="Unable to load report"
            errorMessage={reportQuery.error.message}
            errorCode={reportQuery.error.code}
            errorIcon={<AlertCircle size={22} />}
            onRetry={reportQuery.retry}
          />
        </div>
      )}

      {reportQuery.status === "success" && reportType === "sales" && (
        <SalesReportView report={reportQuery.data as SalesReport} />
      )}

      {reportQuery.status === "success" && reportType === "products" && (
        <ProductReportView report={reportQuery.data as ProductReport} />
      )}

      {reportQuery.status === "success" && reportType === "customers" && (
        <CustomerReportView report={reportQuery.data as CustomerReport} />
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 text-xs text-slate-400">
        <Package size={14} />
        <span>Report data is scoped to the selected organization.</span>
        <span className="hidden sm:inline">·</span>
        <span>Period: {periodLabel}</span>
      </div>
    </main>
  );
}

export default function ReportsPage() {
  return (
    <AppShell>
      <ReportsContent />
    </AppShell>
  );
}
