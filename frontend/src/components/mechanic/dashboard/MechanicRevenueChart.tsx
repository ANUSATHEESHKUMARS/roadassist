import React from "react";
import { BarChart3, Loader2, Wallet } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatCompactPaiseAxisTick,
  formatTooltipMonthTitle,
} from "@/components/user/dashboard/monthlyExpenseChartHelpers";
import type {
  MechanicDashboardWalletOverview,
  MechanicRevenueAnalytics,
  MechanicRevenuePoint,
  MechanicRevenueRange,
} from "@/types/mechanic/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";

interface MechanicRevenueChartProps {
  analytics: MechanicRevenueAnalytics;
  walletOverview: MechanicDashboardWalletOverview;
  selectedRange: MechanicRevenueRange;
  onRangeChange: (nextRange: MechanicRevenueRange) => void;
  isRangeLoading?: boolean;
}

const RANGE_OPTIONS: ReadonlyArray<{
  value: MechanicRevenueRange;
  label: string;
  subtitle: string;
}> = [
  { value: "7d", label: "7D", subtitle: "Latest 7 days (IST)" },
  { value: "30d", label: "30D", subtitle: "Latest 30 days (IST)" },
  { value: "6m", label: "6M", subtitle: "Latest 6 calendar months (IST)" },
];

interface RevenueChartDatum extends MechanicRevenuePoint {
  axisLabel: string;
  tooltipTitle: string;
}

interface RevenueTooltipPayloadEntry {
  readonly payload?: unknown;
}

interface RevenueTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<RevenueTooltipPayloadEntry>;
  currency: string;
}

function formatPointTooltipTitle(
  point: MechanicRevenuePoint,
  range: MechanicRevenueRange
): string {
  if (range === "6m") {
    return formatTooltipMonthTitle(point.bucketKey, point.label);
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(point.bucketKey.trim());
  if (!match) {
    return point.label;
  }

  const parsed = new Date(`${point.bucketKey}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return point.label;
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

function extractRevenueDatum(
  payload: ReadonlyArray<RevenueTooltipPayloadEntry> | undefined
): RevenueChartDatum | null {
  if (!payload || payload.length === 0) {
    return null;
  }

  const candidate = payload[0]?.payload;
  if (
    typeof candidate !== "object" ||
    candidate === null ||
    !("bucketKey" in candidate)
  ) {
    return null;
  }

  const item = candidate as Partial<RevenueChartDatum>;
  if (
    typeof item.bucketKey !== "string" ||
    typeof item.tooltipTitle !== "string" ||
    typeof item.scheduledEarningsPaise !== "number" ||
    typeof item.emergencyEarningsPaise !== "number" ||
    typeof item.totalEarningsPaise !== "number"
  ) {
    return null;
  }

  return item as RevenueChartDatum;
}

const MechanicRevenueTooltip: React.FC<RevenueTooltipProps> = ({
  active,
  payload,
  currency,
}) => {
  if (!active) {
    return null;
  }

  const datum = extractRevenueDatum(payload);
  if (!datum) {
    return null;
  }

  return (
    <div
      role="status"
      className="min-w-52 rounded-xl border border-border bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-xl backdrop-blur-xs"
    >
      <p className="border-b border-border/70 pb-1.5 font-semibold text-foreground">
        {datum.tooltipTitle}
      </p>

      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs bg-chart-2"
              aria-hidden="true"
            />
            Scheduled
          </span>
          <span className="font-medium tabular-nums text-foreground">
            {formatPaiseToInr(datum.scheduledEarningsPaise, currency)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs bg-chart-1"
              aria-hidden="true"
            />
            Emergency
          </span>
          <span className="font-medium tabular-nums text-foreground">
            {formatPaiseToInr(datum.emergencyEarningsPaise, currency)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-1.5 font-semibold">
          <span className="text-foreground">Combined</span>
          <span className="tabular-nums text-foreground">
            {formatPaiseToInr(datum.totalEarningsPaise, currency)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const MechanicRevenueChart: React.FC<MechanicRevenueChartProps> = ({
  analytics,
  walletOverview,
  selectedRange,
  onRangeChange,
  isRangeLoading = false,
}) => {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const currency = walletOverview.currency;
  const activeOption =
    RANGE_OPTIONS.find((option) => option.value === selectedRange) ??
    RANGE_OPTIONS[2];

  const chartData: RevenueChartDatum[] = analytics.points.map((point) => ({
    ...point,
    axisLabel:
      analytics.range === "6m"
        ? (point.label.split(" ")[0] ?? point.label)
        : point.label,
    tooltipTitle: formatPointTooltipTitle(point, analytics.range),
  }));

  const hasReleasedEarnings = chartData.some(
    (point) =>
      point.scheduledEarningsPaise !== 0 ||
      point.emergencyEarningsPaise !== 0 ||
      point.totalEarningsPaise !== 0
  );

  return (
    <Card
      aria-label="Mechanic released earnings analytics chart"
      className="min-w-0 border-border bg-card xl:col-span-2"
    >
      <CardHeader className="border-b border-border/60">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CardTitle>Released Revenue Analytics</CardTitle>
              {isRangeLoading && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-primary"
                  aria-label="Loading selected range"
                />
              )}
            </div>
            <CardDescription className="mt-1">
              Settled scheduled and emergency earnings released to available
              wallet · {activeOption.subtitle}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div
              role="group"
              aria-label="Revenue chart date range"
              className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5"
            >
              {RANGE_OPTIONS.map((option) => {
                const isSelected = selectedRange === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onRangeChange(option.value)}
                    aria-pressed={isSelected}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary"
              aria-hidden="true"
            >
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {/* Period Totals & Separate Wallet Balances */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <span>
              Period Total:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatPaiseToInr(analytics.totalEarningsPaise, currency)}
              </strong>
            </span>
            <span>
              Scheduled:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatPaiseToInr(analytics.totalScheduledPaise, currency)}
              </strong>
            </span>
            <span>
              Emergency:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatPaiseToInr(analytics.totalEmergencyPaise, currency)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground">
              <Wallet className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              Available:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatPaiseToInr(
                  walletOverview.availableBalancePaise,
                  currency
                )}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground">
              Pending Hold:{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatPaiseToInr(walletOverview.pendingBalancePaise, currency)}
              </strong>
            </span>
          </div>
        </div>

        {!walletOverview.walletExists && (
          <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            Your mechanic wallet will be activated automatically when your first
            paid booking or emergency repair settles.
          </p>
        )}

        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground">
            Released revenue records are currently unavailable.
          </div>
        ) : (
          <>
            {!hasReleasedEarnings && (
              <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                No released service earnings recorded in this period. Pending
                escrow holds are excluded until service completion.
              </p>
            )}

            <div
              className={`h-64 w-full min-w-0 transition-opacity sm:h-72 ${
                isRangeLoading ? "opacity-60" : "opacity-100"
              }`}
            >
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={{ width: 640, height: 260 }}
              >
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="axisLabel"
                    interval={analytics.range === "30d" ? "preserveStartEnd" : 0}
                    minTickGap={analytics.range === "30d" ? 24 : 8}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    width={64}
                    domain={
                      hasReleasedEarnings ? ["auto", "auto"] : [0, 100000]
                    }
                    tickFormatter={(val: number) =>
                      formatCompactPaiseAxisTick(val, currency)
                    }
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                    content={(tooltipProps) => (
                      <MechanicRevenueTooltip
                        {...tooltipProps}
                        currency={currency}
                      />
                    )}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: "12px",
                      color: "var(--muted-foreground)",
                      paddingTop: "8px",
                    }}
                  />
                  <Bar
                    dataKey="scheduledEarningsPaise"
                    name="Scheduled Earnings"
                    stackId="earnings"
                    fill="var(--chart-2)"
                    maxBarSize={analytics.range === "30d" ? 16 : 42}
                    radius={[0, 0, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                  <Bar
                    dataKey="emergencyEarningsPaise"
                    name="Emergency Earnings"
                    stackId="earnings"
                    fill="var(--chart-1)"
                    maxBarSize={analytics.range === "30d" ? 16 : 42}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="sr-only">
              {chartData.map((item) => (
                <li key={item.bucketKey}>
                  {item.tooltipTitle}: Scheduled{" "}
                  {formatPaiseToInr(item.scheduledEarningsPaise, currency)},
                  Emergency{" "}
                  {formatPaiseToInr(item.emergencyEarningsPaise, currency)}, Total{" "}
                  {formatPaiseToInr(item.totalEarningsPaise, currency)}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
};

