import type { MonthlyExpenseItem } from "@/types/user/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";

export interface ExpenseChartDatum {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  tooltipTitle: string;
  scheduledExpensesPaise: number;
  emergencyExpensesPaise: number;
  settledExpensesPaise: number;
}

export interface SixMonthExpenseSummary {
  totalPaise: number;
  scheduledPaise: number;
  emergencyPaise: number;
  hasAnyExpense: boolean;
}

const MONTH_FULL_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function formatTooltipMonthTitle(
  monthKey: string,
  fallbackLabel: string
): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) {
    return fallbackLabel;
  }

  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const monthName = MONTH_FULL_NAMES[monthIndex];
  return monthName ? `${monthName} ${year}` : fallbackLabel;
}

export function formatCompactPaiseAxisTick(
  paise: number,
  currency = "INR"
): string {
  if (!Number.isFinite(paise) || paise <= 0) {
    return formatPaiseToInr(0, currency);
  }

  // Keep typical service amounts exact; switch to compact notation only for very large ticks.
  if (paise < 10_000_000) {
    return formatPaiseToInr(paise, currency);
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(paise / 100);
  } catch {
    return formatPaiseToInr(paise, currency);
  }
}

export function buildExpenseChartData(
  monthlyExpenses?: MonthlyExpenseItem[] | null
): {
  chartData: ExpenseChartDatum[];
  summary: SixMonthExpenseSummary;
} {
  const items = Array.isArray(monthlyExpenses) ? monthlyExpenses : [];

  let totalPaise = 0;
  let scheduledPaise = 0;
  let emergencyPaise = 0;

  const chartData: ExpenseChartDatum[] = items.map((item) => {
    const safeScheduled = Math.max(0, Math.trunc(item.scheduledExpensesPaise));
    const safeEmergency = Math.max(0, Math.trunc(item.emergencyExpensesPaise));
    const safeSettled = Math.max(0, Math.trunc(item.settledExpensesPaise));

    scheduledPaise += safeScheduled;
    emergencyPaise += safeEmergency;
    totalPaise += safeSettled;

    const shortLabel = item.label.split(" ")[0] ?? item.label;

    return {
      monthKey: item.monthKey,
      shortLabel,
      fullLabel: item.label,
      tooltipTitle: formatTooltipMonthTitle(item.monthKey, item.label),
      scheduledExpensesPaise: safeScheduled,
      emergencyExpensesPaise: safeEmergency,
      settledExpensesPaise: safeSettled,
    };
  });

  return {
    chartData,
    summary: {
      totalPaise,
      scheduledPaise,
      emergencyPaise,
      hasAnyExpense: totalPaise > 0,
    },
  };
}

