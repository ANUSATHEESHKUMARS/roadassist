import React from "react";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";
import type { ExpenseChartDatum } from "./monthlyExpenseChartHelpers";

export interface MonthlyExpenseTooltipPayloadEntry {
  readonly name?: string | number;
  readonly value?: number | string | ReadonlyArray<number | string>;
  readonly payload?: unknown;
}

export interface MonthlyExpenseTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<MonthlyExpenseTooltipPayloadEntry>;
  currency: string;
}

function extractDatum(
  payload: ReadonlyArray<MonthlyExpenseTooltipPayloadEntry> | undefined
): ExpenseChartDatum | null {
  if (!payload || payload.length === 0) {
    return null;
  }

  const candidate = payload[0]?.payload;
  if (
    typeof candidate !== "object" ||
    candidate === null ||
    !("monthKey" in candidate)
  ) {
    return null;
  }

  const item = candidate as Partial<ExpenseChartDatum>;
  if (
    typeof item.monthKey !== "string" ||
    typeof item.tooltipTitle !== "string" ||
    typeof item.scheduledExpensesPaise !== "number" ||
    typeof item.emergencyExpensesPaise !== "number" ||
    typeof item.settledExpensesPaise !== "number"
  ) {
    return null;
  }

  return item as ExpenseChartDatum;
}

export const MonthlyExpenseTooltip: React.FC<MonthlyExpenseTooltipProps> = ({
  active,
  payload,
  currency,
}) => {
  if (!active) {
    return null;
  }

  const datum = extractDatum(payload);
  if (!datum) {
    return null;
  }

  return (
    <div
      role="status"
      className="min-w-48 rounded-xl border border-border bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-xl backdrop-blur-xs"
    >
      <p className="border-b border-border/70 pb-1.5 font-semibold text-foreground">
        {datum.tooltipTitle}
      </p>

      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: "var(--chart-2)" }}
              aria-hidden="true"
            />
            Scheduled Services
          </span>
          <span className="font-medium text-foreground">
            {formatPaiseToInr(datum.scheduledExpensesPaise, currency)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: "var(--chart-1)" }}
              aria-hidden="true"
            />
            Emergency Services
          </span>
          <span className="font-medium text-foreground">
            {formatPaiseToInr(datum.emergencyExpensesPaise, currency)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-1.5 font-semibold">
          <span className="text-foreground">Total Expenses</span>
          <span className="text-primary">
            {formatPaiseToInr(datum.settledExpensesPaise, currency)}
          </span>
        </div>
      </div>
    </div>
  );
};
