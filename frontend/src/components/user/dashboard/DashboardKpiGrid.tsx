import React from "react";
import {
  AlertCircle,
  CalendarCheck,
  Car,
  CheckCircle2,
  IndianRupee,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type {
  DashboardPaymentNotices,
  DashboardSummary,
} from "@/types/user/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";

interface DashboardKpiGridProps {
  summary: DashboardSummary;
  paymentNotices: DashboardPaymentNotices;
}

export const DashboardKpiGrid: React.FC<DashboardKpiGridProps> = ({
  summary,
  paymentNotices,
}) => {
  const kpiItems = [
    {
      label: "Total Vehicles",
      value: String(summary.totalVehicles),
      subtext:
        summary.totalVehicles === 1
          ? "1 registered vehicle"
          : `${summary.totalVehicles} registered vehicles`,
      icon: Car,
      iconClass: "bg-primary/10 text-primary border-primary/20",
    },
    {
      label: "Active Bookings",
      value: String(summary.activeScheduledBookings),
      subtext: "Confirmed or in-progress scheduled services",
      icon: CalendarCheck,
      iconClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    {
      label: "Completed Services",
      value: String(summary.totalCompletedServices),
      subtext: `${summary.completedScheduledServices} scheduled · ${summary.completedEmergencyServices} emergency`,
      icon: CheckCircle2,
      iconClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    {
      label: "Settled Service Expenses",
      value: formatPaiseToInr(summary.settledExpensesPaise, summary.currency),
      subtext: "Verified scheduled & emergency payments",
      icon: IndianRupee,
      iconClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
  ];

  const hasPaymentNotice =
    paymentNotices.pendingRefundCount > 0 ||
    paymentNotices.reconciliationCount > 0;

  return (
    <section aria-label="Dashboard summary statistics" className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiItems.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="border-border bg-card">
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {item.label}
                  </span>
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${item.iconClass}`}
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <p className="mt-3 text-2xl font-bold tracking-tight text-foreground">
                  {item.value}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {item.subtext}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {hasPaymentNotice && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="space-y-0.5">
              {paymentNotices.pendingRefundCount > 0 && (
                <p>
                  {paymentNotices.pendingRefundCount} pending refund
                  {paymentNotices.pendingRefundCount === 1 ? "" : "s"} (
                  {formatPaiseToInr(
                    paymentNotices.pendingRefundPaise,
                    summary.currency
                  )}
                  ) excluded from settled expenses while gateway refund settles.
                </p>
              )}
              {paymentNotices.reconciliationCount > 0 && (
                <p>
                  {paymentNotices.reconciliationCount} emergency payment
                  {paymentNotices.reconciliationCount === 1 ? "" : "s"} under
                  reconciliation review (not included in settled expenses).
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

