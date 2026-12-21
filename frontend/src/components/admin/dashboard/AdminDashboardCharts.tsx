import React from "react";
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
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
  AdminEarningsPoint,
  AdminMechanicOverview,
  AdminMechanicStatusSlice,
  AdminServiceActivityPoint,
} from "@/types/admin/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";

function usePrefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface TooltipEntry {
  readonly name?: string | number;
  readonly value?: number | string | ReadonlyArray<number | string>;
  readonly payload?: unknown;
}

const MECHANIC_SLICE_COLORS: Record<
  AdminMechanicStatusSlice["key"],
  string
> = {
  onlineAvailable: "#22c55e",
  busy: "#38bdf8",
  offline: "var(--chart-3)",
  suspended: "#f59e0b",
  permanentlyBanned: "var(--chart-1)",
};

const ServiceActivityTooltip: React.FC<{
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const candidate = payload[0]?.payload as Partial<
    AdminServiceActivityPoint & { shortLabel?: string }
  > | undefined;
  if (!candidate || typeof candidate.monthKey !== "string") {
    return null;
  }

  const title = formatTooltipMonthTitle(
    candidate.monthKey,
    candidate.label ?? candidate.monthKey
  );
  const scheduled = candidate.scheduledBookings ?? 0;
  const emergency = candidate.emergencyRequests ?? 0;

  return (
    <div
      role="status"
      className="min-w-48 rounded-xl border border-border bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-xl backdrop-blur-xs"
    >
      <p className="border-b border-border/70 pb-1.5 font-semibold text-foreground">
        {title}
      </p>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: "var(--chart-2)" }}
              aria-hidden="true"
            />
            Confirmed Bookings
          </span>
          <span className="font-medium text-foreground">{scheduled}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: "var(--chart-1)" }}
              aria-hidden="true"
            />
            Emergency Requests
          </span>
          <span className="font-medium text-foreground">{emergency}</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-1.5 font-semibold">
          <span className="text-foreground">Total Created</span>
          <span className="text-foreground">{scheduled + emergency}</span>
        </div>
      </div>
    </div>
  );
};

export const AdminServiceActivityChart: React.FC<{
  serviceActivity: AdminServiceActivityPoint[];
}> = ({ serviceActivity }) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const chartData = serviceActivity.map((item) => ({
    ...item,
    shortLabel: item.label.split(" ")[0] ?? item.label,
  }));

  const totalScheduled = chartData.reduce(
    (sum, item) => sum + item.scheduledBookings,
    0
  );
  const totalEmergency = chartData.reduce(
    (sum, item) => sum + item.emergencyRequests,
    0
  );
  const hasAnyActivity = totalScheduled + totalEmergency > 0;

  return (
    <Card
      aria-label="Created service activity chart"
      className="border-border bg-card xl:col-span-2"
    >
      <CardHeader className="border-b border-border/60">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Created Service Activity (6 Months IST)</CardTitle>
            <CardDescription>
              Created emergency requests and confirmed scheduled bookings by
              creation month (excludes unpaid or expired reservations)
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 self-start">
            <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              6-Mo Total:{" "}
              <strong className="font-semibold text-foreground">
                {totalScheduled + totalEmergency}
              </strong>
            </span>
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
          <span>
            Confirmed Scheduled Bookings:{" "}
            <strong className="font-semibold text-foreground">
              {totalScheduled}
            </strong>
          </span>
          <span>
            Emergency Requests:{" "}
            <strong className="font-semibold text-foreground">
              {totalEmergency}
            </strong>
          </span>
        </div>

        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground">
            Service activity data is currently unavailable.
          </div>
        ) : (
          <>
            {!hasAnyActivity && (
              <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                No confirmed scheduled bookings or emergency requests created in
                the last six calendar months.
              </p>
            )}

            <div className="h-64 w-full min-w-0 sm:h-72">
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
                    dataKey="shortLabel"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    width={42}
                    allowDecimals={false}
                    domain={hasAnyActivity ? [0, "auto"] : [0, 5]}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                    content={(props) => <ServiceActivityTooltip {...props} />}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: "12px",
                      color: "var(--muted-foreground)",
                      paddingTop: "8px",
                    }}
                  />
                  <Bar
                    dataKey="scheduledBookings"
                    name="Confirmed Bookings"
                    fill="var(--chart-2)"
                    maxBarSize={28}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                  <Bar
                    dataKey="emergencyRequests"
                    name="Emergency Requests"
                    fill="var(--chart-1)"
                    maxBarSize={28}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export const AdminMechanicStatusChart: React.FC<{
  mechanicOverview: AdminMechanicOverview;
}> = ({ mechanicOverview }) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const total = mechanicOverview.approvedMechanics;
  const nonZeroSlices = mechanicOverview.distribution.filter(
    (slice) => slice.count > 0
  );

  return (
    <Card
      aria-label="Mechanic operational distribution chart"
      className="border-border bg-card"
    >
      <CardHeader className="border-b border-border/60">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle>Mechanic Status Mix</CardTitle>
            <CardDescription>
              Mutually exclusive breakdown of {total} approved mechanics (
              {mechanicOverview.locationFreshnessMinutes}m location window)
            </CardDescription>
          </div>
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary"
            aria-hidden="true"
          >
            <PieChartIcon className="h-4 w-4" />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {total === 0 || nonZeroSlices.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground">
            No approved mechanics found to classify yet.
          </div>
        ) : (
          <div className="h-48 w-full min-w-0">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 280, height: 190 }}
            >
              <PieChart accessibilityLayer>
                <Pie
                  data={nonZeroSlices}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={2}
                  isAnimationActive={!prefersReducedMotion}
                >
                  {nonZeroSlices.map((slice) => (
                    <Cell
                      key={slice.key}
                      fill={MECHANIC_SLICE_COLORS[slice.key]}
                      stroke="var(--card)"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    const numeric =
                      typeof value === "number" ? value : Number(value ?? 0);
                    const pct =
                      total > 0 ? Math.round((numeric / total) * 100) : 0;
                    return [`${numeric} (${pct}%)`, String(name ?? "")];
                  }}
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "0.75rem",
                    color: "var(--popover-foreground)",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="space-y-2 border-t border-border/60 pt-3">
          {mechanicOverview.distribution.map((slice) => {
            const pct =
              total > 0 ? Math.round((slice.count / total) * 100) : 0;
            return (
              <div
                key={slice.key}
                className="flex items-center justify-between text-xs"
              >
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: MECHANIC_SLICE_COLORS[slice.key] }}
                    aria-hidden="true"
                  />
                  {slice.label}
                </span>
                <span className="font-semibold text-foreground">
                  {slice.count}
                  {total > 0 ? (
                    <span className="ml-1 font-normal text-muted-foreground">
                      ({pct}%)
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
          {mechanicOverview.staleOnlineIgnoredCount > 0 && (
            <p className="pt-1 text-[11px] text-amber-400">
              {mechanicOverview.staleOnlineIgnoredCount} mechanic(s) marked online
              have expired GPS updates (&gt;
              {mechanicOverview.locationFreshnessMinutes}m) and are counted as
              offline.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

const AdminEarningsTooltip: React.FC<{
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
  currency: string;
}> = ({ active, payload, currency }) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const candidate = payload[0]?.payload as Partial<
    AdminEarningsPoint & { shortLabel?: string }
  > | undefined;
  if (!candidate || typeof candidate.monthKey !== "string") {
    return null;
  }

  const scheduled = candidate.scheduledCommissionPaise ?? 0;
  const emergency = candidate.emergencyCommissionPaise ?? 0;
  const total = candidate.totalCommissionPaise ?? 0;

  return (
    <div
      role="status"
      className="min-w-52 rounded-xl border border-border bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-xl backdrop-blur-xs"
    >
      <p className="border-b border-border/70 pb-1.5 font-semibold text-foreground">
        {formatTooltipMonthTitle(
          candidate.monthKey,
          candidate.label ?? candidate.monthKey
        )}
      </p>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Scheduled Commission</span>
          <span className="font-medium text-foreground">
            {formatPaiseToInr(scheduled, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Emergency Commission</span>
          <span className="font-medium text-foreground">
            {formatPaiseToInr(emergency, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-1.5 font-semibold">
          <span className="text-foreground">Net Released Earnings</span>
          <span className="text-foreground">
            {formatPaiseToInr(total, currency)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const AdminEarningsChart: React.FC<{
  earningsHistory: AdminEarningsPoint[];
  currency: string;
}> = ({ earningsHistory, currency }) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const chartData = earningsHistory.map((item) => ({
    ...item,
    shortLabel: item.label.split(" ")[0] ?? item.label,
  }));

  const totalSixMonthPaise = chartData.reduce(
    (sum, item) => sum + item.totalCommissionPaise,
    0
  );
  const hasEarnings = totalSixMonthPaise > 0;

  return (
    <Card
      aria-label="Admin commission earnings chart"
      className="min-w-0 border-border bg-card"
    >
      <CardHeader className="border-b border-border/60">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Released Service Earnings (6 Months IST)</CardTitle>
            <CardDescription>
              Released scheduled &amp; emergency commission ledger credits (net
              of reversals, excluding pending funds &amp; subscription revenue)
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 self-start">
            <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              6-Mo Released:{" "}
              <strong className="font-semibold text-foreground">
                {formatPaiseToInr(totalSixMonthPaise, currency)}
              </strong>
            </span>
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary"
              aria-hidden="true"
            >
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {chartData.length === 0 ? (
          <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground">
            Commission ledger history is currently unavailable.
          </div>
        ) : (
          <>
            {!hasEarnings && (
              <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                No released service commission entries posted in the last six
                calendar months.
              </p>
            )}

            <div className="h-60 w-full min-w-0 sm:h-64">
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={{ width: 640, height: 240 }}
              >
                <LineChart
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
                    dataKey="shortLabel"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    width={64}
                    domain={hasEarnings ? [0, "auto"] : [0, 10000]}
                    tickFormatter={(val: number) =>
                      formatCompactPaiseAxisTick(val, currency)
                    }
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={(props) => (
                      <AdminEarningsTooltip {...props} currency={currency} />
                    )}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: "12px",
                      color: "var(--muted-foreground)",
                      paddingTop: "8px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="scheduledCommissionPaise"
                    name="Scheduled Commission"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "var(--chart-1)" }}
                    isAnimationActive={!prefersReducedMotion}
                  />
                  <Line
                    type="monotone"
                    dataKey="emergencyCommissionPaise"
                    name="Emergency Commission"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3, fill: "var(--chart-2)" }}
                    isAnimationActive={!prefersReducedMotion}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

