import React from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  ChevronRight,
  ClipboardCheck,
  ShieldAlert,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AdminRecentActivityItem,
  AdminRecentActivityType,
} from "@/types/admin/dashboard";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

function resolveAdminActivityVisual(type: AdminRecentActivityType) {
  switch (type) {
    case "mechanic_application":
      return {
        icon: ClipboardCheck,
        iconClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      };
    case "emergency_request":
      return {
        icon: AlertTriangle,
        iconClass: "bg-primary/10 text-primary border-primary/20",
      };
    case "scheduled_booking":
      return {
        icon: CalendarCheck,
        iconClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
      };
    case "customer_complaint":
      return {
        icon: ShieldAlert,
        iconClass: "bg-destructive/10 text-destructive border-destructive/20",
      };
  }
}

export const AdminRecentActivityPanel: React.FC<{
  activities: AdminRecentActivityItem[];
}> = ({ activities }) => {
  return (
    <Card aria-label="Recent platform operational activity" className="border-border bg-card">
      <CardHeader className="border-b border-border/60">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle>Recent Operational Activity</CardTitle>
            <CardDescription>
              Latest mechanic onboarding, emergency dispatches, confirmed
              bookings, and customer complaints
            </CardDescription>
          </div>
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary"
            aria-hidden="true"
          >
            <Activity className="h-4 w-4" />
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
            <Activity className="h-7 w-7 text-muted-foreground" />
            <p className="mt-2.5 text-sm font-medium text-foreground">
              No recent operational activity
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              New mechanic applications, dispatches, confirmed bookings, and
              complaints will appear here chronologically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {activities.map((item) => {
              const { icon: Icon, iconClass } = resolveAdminActivityVisual(
                item.type
              );
              return (
                <Link
                  key={item.id}
                  to={item.navigationPath}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40"
                >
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

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {item.statusLabel}
                    </span>
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

