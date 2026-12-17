import React from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  IndianRupee,
  RotateCcw,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  DashboardActivityItem,
  DashboardActivityType,
} from "@/types/user/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

function resolveActivityVisual(type: DashboardActivityType) {
  switch (type) {
    case "scheduled_booking_created":
      return {
        icon: CalendarCheck,
        iconClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
      };
    case "scheduled_service_completed":
    case "emergency_service_completed":
      return {
        icon: CheckCircle2,
        iconClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      };
    case "emergency_request_created":
      return {
        icon: AlertTriangle,
        iconClass: "bg-primary/10 text-primary border-primary/20",
      };
    case "service_payment_succeeded":
      return {
        icon: IndianRupee,
        iconClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      };
    case "refund_processed":
      return {
        icon: RotateCcw,
        iconClass: "bg-muted text-muted-foreground border-border",
      };
  }
}

interface RecentActivitySectionProps {
  activities: DashboardActivityItem[];
}

export const RecentActivitySection: React.FC<RecentActivitySectionProps> = ({
  activities,
}) => {
  return (
    <Card aria-label="Recent activity" className="border-border bg-card">
      <CardHeader className="border-b border-border/60">
        <div>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>
            Latest bookings, emergency events, payments, and refunds
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
            <Activity className="h-7 w-7 text-muted-foreground" />
            <p className="mt-2.5 text-sm font-medium text-foreground">
              No recent activity yet
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Your bookings, emergency dispatches, and payment milestones will
              appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activities.slice(0, 5).map((item) => {
              const { icon: Icon, iconClass } = resolveActivityVisual(item.type);

              const content = (
                <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.subtitle}
                      </p>
                      <p className="text-[11px] text-muted-foreground/80">
                        {formatIndiaBookingDateTime(item.occurredAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {typeof item.amountPaise === "number" && (
                      <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                        {formatPaiseToInr(
                          item.amountPaise,
                          item.currency ?? "INR"
                        )}
                      </span>
                    )}
                    {item.navigationPath && (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </div>
              );

              if (item.navigationPath) {
                return (
                  <Link
                    key={item.id}
                    to={item.navigationPath}
                    className="block"
                  >
                    {content}
                  </Link>
                );
              }

              return <div key={item.id}>{content}</div>;
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

