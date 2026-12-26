import React from "react";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Sunrise,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  MechanicDashboardSummary,
  MechanicSlotDistribution,
} from "@/types/mechanic/dashboard";

interface MechanicSlotDistributionCardProps {
  slotDistribution: MechanicSlotDistribution;
  summary: MechanicDashboardSummary;
}

export const MechanicSlotDistributionCard: React.FC<
  MechanicSlotDistributionCardProps
> = ({ slotDistribution, summary }) => {
  const totalUpcomingBySlot =
    slotDistribution.morning +
    slotDistribution.afternoon +
    slotDistribution.fullDay;

  return (
    <Card className="border-border bg-card">
      <CardHeader className="border-b border-border/60">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle>Scheduled Booking Overview</CardTitle>
            <CardDescription className="mt-1">
              Upcoming confirmed booking counts by slot (not open capacity)
            </CardDescription>
          </div>
          <Link
            to="/mechanic/bookings"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <span>All</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">
              Confirmed Upcoming Shifts
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {totalUpcomingBySlot} total
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                <Sunrise className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-foreground">Morning</p>
                  <p className="text-[11px] text-muted-foreground">
                    Confirmed morning bookings
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold tabular-nums text-foreground">
                {slotDistribution.morning}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                <Clock3 className="h-4 w-4 text-blue-400" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Afternoon
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Confirmed afternoon bookings
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold tabular-nums text-foreground">
                {slotDistribution.afternoon}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                <CalendarDays
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Full Day
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Confirmed full-day bookings
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold tabular-nums text-foreground">
                {slotDistribution.fullDay}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-border/60 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Scheduled Status Breakdown
          </p>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-border bg-background/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-blue-400">
                <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Active</span>
              </div>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {summary.inProgressScheduledBookings}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-background/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">Done</span>
              </div>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {summary.completedScheduledBookings}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-background/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Cancelled</span>
              </div>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {summary.cancelledScheduledBookings}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

