import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AdminEarningsPoint,
  AdminSubscriptionOverview,
  AdminWalletOverview,
} from "@/types/admin/dashboard";
import {
  formatApplicationDate,
  formatPaiseToInr,
} from "@/utils/adminApplicationFormat";
import { AdminEarningsChart } from "./AdminDashboardCharts";

interface AdminFinancialSubscriptionRowProps {
  walletOverview: AdminWalletOverview;
  earningsHistory: AdminEarningsPoint[];
  subscriptionOverview: AdminSubscriptionOverview;
}

export const AdminFinancialSubscriptionRow: React.FC<
  AdminFinancialSubscriptionRowProps
> = ({ walletOverview, earningsHistory, subscriptionOverview }) => {
  const currency = walletOverview.currency;

  return (
    <section
      aria-label="Admin commission pool and subscription overview"
      className="space-y-6"
    >
      {/* Top summary row: Wallet Summary + Subscription Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Admin Wallet Summary */}
        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Wallet
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <span>Admin Commission Pool</span>
                </CardTitle>
                <CardDescription>
                  Account{" "}
                  <span className="font-mono text-foreground">
                    {walletOverview.ownerKey}
                  </span>{" "}
                  · Scheduled booking commission pool
                </CardDescription>
              </div>
              <Link
                to="/admin/commissions"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Open Ledger</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-2 gap-3 pt-4">
            <div className="rounded-xl border border-border bg-muted/25 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Available Balance
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {formatPaiseToInr(
                  walletOverview.availableBalancePaise,
                  currency
                )}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Pending Earnings
              </p>
              <p className="mt-1 text-lg font-bold text-amber-400">
                {formatPaiseToInr(walletOverview.pendingBalancePaise, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Total Released Earnings
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {formatPaiseToInr(
                  walletOverview.totalServiceEarningsPaise,
                  currency
                )}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/25 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                This Month (IST)
              </p>
              <p className="mt-1 text-base font-semibold text-emerald-400">
                {formatPaiseToInr(
                  walletOverview.currentMonthEarningsPaise,
                  currency
                )}
              </p>
            </div>

            <p className="col-span-2 text-[11px] text-muted-foreground">
              Emergency service Admin allocation is currently{" "}
              {walletOverview.emergencyCommissionPercent}% under active platform
              split rules.
            </p>
          </CardContent>
        </Card>

        {/* Admin Subscription Summary */}
        <Card className="border-border bg-card">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <span>Admin Subscription</span>
                </CardTitle>
                <CardDescription>
                  Private entitlement and plan status for your Admin account
                </CardDescription>
              </div>
              <Link
                to="/admin/subscription"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Manage</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            {subscriptionOverview.isGrandfatheredAdmin ? (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-2 text-emerald-400">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-semibold">
                    Grandfathered Admin Access
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Your existing Admin account carries permanent grandfathered
                  portal access with no subscription payment required.
                </p>
              </div>
            ) : subscriptionOverview.status === "active" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold">
                        {subscriptionOverview.planName ?? "Active Admin Plan"}
                      </p>
                      <p className="text-[11px] text-emerald-300/80">
                        Active · {subscriptionOverview.remainingDays} day(s)
                        remaining
                      </p>
                    </div>
                  </div>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Active
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-border bg-muted/25 p-3">
                    <p className="text-muted-foreground">Starts At</p>
                    <p className="mt-1 font-medium text-foreground">
                      {formatApplicationDate(subscriptionOverview.startsAt)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/25 p-3">
                    <p className="text-muted-foreground">Expires At</p>
                    <p className="mt-1 font-medium text-foreground">
                      {formatApplicationDate(subscriptionOverview.expiresAt)}
                    </p>
                  </div>
                </div>

                {subscriptionOverview.canRenew && (
                  <Link
                    to="/admin/subscription"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>Renew subscription early before expiry</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs">
                <p className="font-semibold text-amber-400">
                  Subscription Status: {subscriptionOverview.status}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Review your Admin subscription plan or payment status on the
                  subscription page.
                </p>
                <Link
                  to="/admin/subscription"
                  className="mt-2.5 inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <span>Go to Admin Subscription</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Commission Earnings LineChart */}
      <AdminEarningsChart
        earningsHistory={earningsHistory}
        currency={currency}
      />
    </section>
  );
};

