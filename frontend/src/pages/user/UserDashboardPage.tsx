import React, { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActiveEmergencyBanner } from "@/components/user/dashboard/ActiveEmergencyBanner";
import { BookingsOverviewSection } from "@/components/user/dashboard/BookingsOverviewSection";
import { CompactVehiclesSection } from "@/components/user/dashboard/CompactVehiclesSection";
import { DashboardKpiGrid } from "@/components/user/dashboard/DashboardKpiGrid";
import { DashboardQuickActions } from "@/components/user/dashboard/DashboardQuickActions";
import { DashboardSkeleton } from "@/components/user/dashboard/DashboardSkeleton";
import { DashboardWelcomeHeader } from "@/components/user/dashboard/DashboardWelcomeHeader";
import { MonthlyExpenseChart } from "@/components/user/dashboard/MonthlyExpenseChart";
import { RecentActivitySection } from "@/components/user/dashboard/RecentActivitySection";
import { UserSubscriptionStatusCard } from "@/components/user/subscription/UserSubscriptionStatusCard";
import { useUserDashboard } from "@/hooks/useUserDashboard";
import { userSubscriptionService } from "@/services/user/userSubscriptionService";
import type { UserSubscriptionStatusResponse } from "@/types/userSubscription";

export const UserDashboardPage: React.FC = () => {
  const { data, isLoading, isRefreshing, error, refresh } = useUserDashboard();
  const [subscriptionStatus, setSubscriptionStatus] =
    useState<UserSubscriptionStatusResponse | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    userSubscriptionService
      .getMySubscription(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSubscriptionStatus(res);
        }
      })
      .catch(() => {
        // Non-blocking: dashboard remains functional even if subscription status fails
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSubscriptionLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <DashboardWelcomeHeader
        isRefreshing={isRefreshing || isLoading}
        onRefresh={() => {
          void refresh();
        }}
      />

      <UserSubscriptionStatusCard
        status={subscriptionStatus}
        isLoading={subscriptionLoading}
        compact
      />

      {isLoading && !data ? (
        <DashboardSkeleton />
      ) : error && !data ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 px-6 py-10 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            Unable to load your dashboard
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
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </Button>
        </div>
      ) : data ? (
        <>
          {data.activeEmergency && (
            <ActiveEmergencyBanner activeEmergency={data.activeEmergency} />
          )}

          <DashboardKpiGrid
            summary={data.summary}
            paymentNotices={data.paymentNotices}
          />

          <DashboardQuickActions
            totalVehicles={data.summary.totalVehicles}
            activeEmergency={data.activeEmergency}
          />

          <BookingsOverviewSection
            activeBookings={data.activeBookings}
            upcomingBookings={data.upcomingBookings}
          />

          <CompactVehiclesSection
            vehicles={data.vehicles}
            totalVehicles={data.summary.totalVehicles}
          />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <MonthlyExpenseChart
              monthlyExpenses={data.monthlyExpenses}
              currency={data.summary.currency}
            />
            <RecentActivitySection activities={data.recentActivity} />
          </div>
        </>
      ) : null}
    </div>
  );
};

export default UserDashboardPage;

