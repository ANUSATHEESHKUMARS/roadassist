import React from "react";
import { BarChart3 } from "lucide-react";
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
import type { MonthlyExpenseItem } from "@/types/user/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";
import {
  buildExpenseChartData,
  formatCompactPaiseAxisTick,
} from "./monthlyExpenseChartHelpers";
import { MonthlyExpenseTooltip } from "./MonthlyExpenseTooltip";

interface MonthlyExpenseChartProps {
  monthlyExpenses: MonthlyExpenseItem[];
  currency: string;
}

export const MonthlyExpenseChart: React.FC<MonthlyExpenseChartProps> = ({
  monthlyExpenses,
  currency,
}) => {
  const { chartData, summary } = buildExpenseChartData(monthlyExpenses);
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <Card
      aria-label="Monthly service expenses chart"
      className="border-border bg-card xl:col-span-2"
    >
      <CardHeader className="border-b border-border/60">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Monthly Service Expenses</CardTitle>
            <CardDescription>
              Settled scheduled and emergency payments over the latest six
              calendar months (IST)
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 self-start">
            <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              6-Month Settled:{" "}
              <strong className="font-semibold text-foreground">
                {formatPaiseToInr(summary.totalPaise, currency)}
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
            6-Month Scheduled:{" "}
            <strong className="font-semibold text-foreground">
              {formatPaiseToInr(summary.scheduledPaise, currency)}
            </strong>
          </span>
          <span>
            6-Month Emergency:{" "}
            <strong className="font-semibold text-foreground">
              {formatPaiseToInr(summary.emergencyPaise, currency)}
            </strong>
          </span>
        </div>

        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground">
            Monthly expense records are currently unavailable.
          </div>
        ) : (
          <>
            {!summary.hasAnyExpense && (
              <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                No settled service payments recorded in the last six calendar
                months.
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
                    width={64}
                    domain={summary.hasAnyExpense ? [0, "auto"] : [0, 100000]}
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
                      <MonthlyExpenseTooltip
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
                    dataKey="scheduledExpensesPaise"
                    name="Scheduled Services"
                    stackId="expenses"
                    fill="var(--chart-2)"
                    maxBarSize={42}
                    radius={[0, 0, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                  <Bar
                    dataKey="emergencyExpensesPaise"
                    name="Emergency Services"
                    stackId="expenses"
                    fill="var(--chart-1)"
                    maxBarSize={42}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="sr-only">
              {chartData.map((item) => (
                <li key={item.monthKey}>
                  {item.tooltipTitle}: Scheduled{" "}
                  {formatPaiseToInr(item.scheduledExpensesPaise, currency)},
                  Emergency{" "}
                  {formatPaiseToInr(item.emergencyExpensesPaise, currency)}, Total{" "}
                  {formatPaiseToInr(item.settledExpensesPaise, currency)}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
};
