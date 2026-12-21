import React from "react";
import { AlertTriangle, LayoutDashboard, RefreshCw } from "lucide-react";
import { AdminServiceActivityChart, AdminMechanicStatusChart } from "@/components/admin/dashboard/AdminDashboardCharts";
import { AdminDashboardSummaryCards } from "@/components/admin/dashboard/AdminDashboardSummaryCards";
import { AdminFinancialSubscriptionRow } from "@/components/admin/dashboard/AdminFinancialSubscriptionRow";
import { AdminOperationalPanels } from "@/components/admin/dashboard/AdminOperationalPanels";
import { AdminRecentActivityPanel } from "@/components/admin/dashboard/AdminRecentActivityPanel";
import { Button } from "@/components/ui/button";
import { DashboardSkeleton } from "@/components/user/dashboard/DashboardSkeleton";
import { useAdminDashboard } from "@/hooks/useAdminDashboard";
import { useAuthStore } from "@/store/authStore";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

export const AdminDashboardPage: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const { data, isLoading, isRefreshing, error, refresh } = useAdminDashboard();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Section 1: Dashboard Header aligned cleanly with User Dashboard */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-primary"
            aria-hidden="true"
          >
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Enterprise Operations Console
            </p>
            <h1 className="truncate font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Admin Operations Dashboard
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Welcome back,{" "}
              <span className="font-medium text-foreground">
                {user?.fullName ?? "Administrator"}
              </span>
              . Live overview of customers, mechanics, jobs, complaints,
              commissions, and your Admin subscription
              {data?.generatedAt
                ? ` · Updated ${formatIndiaBookingDateTime(data.generatedAt)} (IST)`
                : ""}
              .
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading || isRefreshing}
          onClick={() => {
            void refresh();
          }}
          className="self-start shrink-0 sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${
              isLoading || isRefreshing ? "animate-spin" : ""
            }`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
        </Button>
      </header>

      {/* Initial Loading Skeleton */}
      {isLoading && !data ? (
        <DashboardSkeleton />
      ) : error && !data ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 px-6 py-10 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            Unable to load Admin Dashboard
          </h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void refresh();
            }}
            className="mt-4"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </Button>
        </div>
      ) : data ? (
        <>
          {error && (
            <div
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300"
            >
              Background refresh failed ({error}). Showing most recent snapshot.
            </div>
          )}

          {/* Section 2: Summary Cards */}
          <AdminDashboardSummaryCards
            summary={data.summary}
            emergencyOverview={data.emergencyOverview}
            scheduledBookingOverview={data.scheduledBookingOverview}
            applicationOverview={data.applicationOverview}
            complaintOverview={data.complaintOverview}
          />

          {/* Section 3: Main Analytics (Service Activity BarChart + Mechanic Mix Donut) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <AdminServiceActivityChart
              serviceActivity={data.serviceActivity}
            />
            <AdminMechanicStatusChart
              mechanicOverview={data.mechanicOverview}
            />
          </div>

          {/* Section 4: Operational Overviews & Requires Attention */}
          <AdminOperationalPanels
            emergencyOverview={data.emergencyOverview}
            scheduledBookingOverview={data.scheduledBookingOverview}
            applicationOverview={data.applicationOverview}
            complaintOverview={data.complaintOverview}
            requiresAttention={data.requiresAttention}
          />

          {/* Section 5: Admin Financial Pool, Earnings LineChart & Subscription Summary */}
          <AdminFinancialSubscriptionRow
            walletOverview={data.walletOverview}
            earningsHistory={data.earningsHistory}
            subscriptionOverview={data.subscriptionOverview}
          />

          {/* Section 6: Recent Operational Activity */}
          <AdminRecentActivityPanel activities={data.recentActivity} />
        </>
      ) : null}
    </div>
  );
};

export default AdminDashboardPage;

