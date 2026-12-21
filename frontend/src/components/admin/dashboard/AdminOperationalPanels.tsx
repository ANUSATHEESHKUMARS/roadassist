import React from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  ClipboardList,
  ShieldAlert,
  Siren,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AdminApplicationOverview,
  AdminAttentionItem,
  AdminComplaintOverview,
  AdminEmergencyOverview,
  AdminScheduledBookingOverview,
} from "@/types/admin/dashboard";

function severityBadgeClass(severity: AdminAttentionItem["severity"]): string {
  switch (severity) {
    case "high":
      return "bg-destructive/15 text-destructive border-destructive/30";
    case "medium":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

interface AdminOperationalPanelsProps {
  emergencyOverview: AdminEmergencyOverview;
  scheduledBookingOverview: AdminScheduledBookingOverview;
  applicationOverview: AdminApplicationOverview;
  complaintOverview?: AdminComplaintOverview;
  requiresAttention: AdminAttentionItem[];
}

export const AdminOperationalPanels: React.FC<
  AdminOperationalPanelsProps
> = ({
  emergencyOverview,
  scheduledBookingOverview,
  applicationOverview,
  complaintOverview,
  requiresAttention,
}) => {
  return (
    <section
      aria-label="Operational breakdown and attention queue"
      className="grid grid-cols-1 gap-6 xl:grid-cols-3"
    >
      {/* Left 2 columns: Emergency, Scheduled, Application & Complaint Overviews */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:col-span-2">
        {/* Emergency Overview */}
        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Siren className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Emergency Requests</span>
                </CardTitle>
                <CardDescription>
                  Total tracked: {emergencyOverview.total} roadside dispatches
                </CardDescription>
              </div>
              <Link
                to="/admin/jobs?jobType=emergency"
                className="text-xs font-medium text-primary hover:underline"
              >
                Monitor
              </Link>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 pt-4 text-xs sm:grid-cols-2">
            {[
              { label: "Searching", value: emergencyOverview.searching },
              { label: "Assigned", value: emergencyOverview.assigned },
              { label: "On the Way", value: emergencyOverview.onTheWay },
              { label: "Arrived", value: emergencyOverview.arrived },
              { label: "Completed", value: emergencyOverview.completed },
              { label: "Cancelled", value: emergencyOverview.cancelled },
            ].map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2"
              >
                <span className="truncate text-muted-foreground">{row.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {row.value}
                </span>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-muted-foreground sm:col-span-2">
              Dispatches broadcast automatically to eligible nearby mechanics;
              Admin view is read-only monitoring.
            </p>
          </CardContent>
        </Card>

        {/* Scheduled Bookings Overview */}
        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock
                    className="h-4 w-4 text-cyan-400"
                    aria-hidden="true"
                  />
                  <span>Scheduled Bookings</span>
                </CardTitle>
                <CardDescription>
                  Confirmed &amp; active services in India Standard Time (IST)
                </CardDescription>
              </div>
              <Link
                to="/admin/jobs?jobType=scheduled"
                className="text-xs font-medium text-primary hover:underline"
              >
                View All
              </Link>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 pt-4 text-xs sm:grid-cols-2">
            {[
              {
                label: "Today (IST)",
                value: scheduledBookingOverview.todayConfirmed,
              },
              {
                label: "Upcoming",
                value: scheduledBookingOverview.upcomingConfirmed,
              },
              {
                label: "In Progress",
                value: scheduledBookingOverview.inProgress,
              },
              {
                label: "Completed",
                value: scheduledBookingOverview.completed,
              },
              {
                label: "Cancelled",
                value: scheduledBookingOverview.cancelled,
              },
              {
                label: "Overdue",
                value: scheduledBookingOverview.overdueAttentionCount,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2"
              >
                <span className="truncate text-muted-foreground">{row.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {row.value}
                </span>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-muted-foreground sm:col-span-2">
              Excludes unpaid payment-pending reservations and expired holds.
            </p>
          </CardContent>
        </Card>

        {/* Mechanic Applications Overview */}
        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList
                    className="h-4 w-4 text-amber-400"
                    aria-hidden="true"
                  />
                  <span>Mechanic Applications</span>
                </CardTitle>
                <CardDescription>
                  {applicationOverview.totalSubmitted} total submitted
                  applications
                </CardDescription>
              </div>
              <Link
                to="/admin/mechanics"
                className="text-xs font-medium text-primary hover:underline"
              >
                Manage
              </Link>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 pt-4 text-xs sm:grid-cols-2">
            {[
              { label: "Pending", value: applicationOverview.pending },
              { label: "Under Review", value: applicationOverview.underReview },
              {
                label: "Changes Requested",
                value: applicationOverview.changesRequested,
              },
              { label: "Approved", value: applicationOverview.approved },
              { label: "Rejected", value: applicationOverview.rejected },
              {
                label: "Total Submitted",
                value: applicationOverview.totalSubmitted,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2"
              >
                <span className="truncate text-muted-foreground">{row.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {row.value}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Complaints Overview (only when complaint system is wired) */}
        {complaintOverview && (
          <Card className="border-border bg-card">
            <CardHeader className="border-b border-border/60">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldAlert
                      className="h-4 w-4 text-destructive"
                      aria-hidden="true"
                    />
                    <span>Customer Complaints</span>
                  </CardTitle>
                  <CardDescription>
                    {complaintOverview.total} total filed service complaints
                  </CardDescription>
                </div>
                <Link
                  to="/admin/complaints"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Investigate
                </Link>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 pt-4 text-xs sm:grid-cols-2">
              {[
                { label: "Pending", value: complaintOverview.pending },
                { label: "Under Review", value: complaintOverview.underReview },
                {
                  label: "Awaiting Reply",
                  value: complaintOverview.awaitingMechanicResponse,
                },
                {
                  label: "Resolved",
                  value: complaintOverview.recentlyResolved,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2"
                >
                  <span className="truncate text-muted-foreground">{row.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-foreground">
                    {row.value}
                  </span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-muted-foreground sm:col-span-2">
                4-stage policy enforced (Warn 1 → Final Warn 2 → 30d Suspend → Ban
                4). Evidence accessible only inside complaint detail modal.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right Column: Requires Attention */}
      <Card aria-label="Items requiring Admin attention" className="border-border bg-card">
        <CardHeader className="border-b border-border/60">
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Requires Attention</span>
          </CardTitle>
          <CardDescription>
            Operational items prioritized for Admin review and monitoring
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 pt-4">
          {requiresAttention.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
              No operational items require attention right now.
            </div>
          ) : (
            requiresAttention.map((item) => (
              <Link
                key={item.id}
                to={item.navigationPath}
                className="group block rounded-xl border border-border bg-muted/25 p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      {item.isMonitoringOnly && (
                        <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Monitoring
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold ${severityBadgeClass(
                      item.severity
                    )}`}
                  >
                    {item.count}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-1 text-[11px] font-medium text-primary">
                  <span>{item.actionLabel}</span>
                  <ArrowRight
                    className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </section>
  );
};

