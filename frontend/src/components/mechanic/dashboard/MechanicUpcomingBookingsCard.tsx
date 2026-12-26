import React from "react";
import {
  ArrowRight,
  CalendarDays,
  Car,
  Clock3,
  UserRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { MechanicUpcomingBookingItem } from "@/types/mechanic/dashboard";
import { formatPaiseToInr } from "@/utils/adminApplicationFormat";
import {
  BOOKING_STATUS_STYLES,
  formatIndiaBookingDate,
  SHORT_SLOT_LABELS,
} from "@/utils/scheduledBookingFormat";

interface MechanicUpcomingBookingsCardProps {
  bookings: MechanicUpcomingBookingItem[];
}

export const MechanicUpcomingBookingsCard: React.FC<
  MechanicUpcomingBookingsCardProps
> = ({ bookings }) => {
  return (
    <Card className="border-border bg-card">
      <CardHeader className="border-b border-border/60">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Upcoming Confirmed Bookings</CardTitle>
            <CardDescription className="mt-1">
              Next scheduled service visits ordered by date and shift (up to 5)
            </CardDescription>
          </div>

          <Link to="/mechanic/bookings" className="self-start sm:self-auto">
            <Button type="button" variant="outline" size="sm">
              <span>View All Bookings</span>
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-secondary text-muted-foreground">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              No upcoming confirmed bookings
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Confirmed customer slot bookings will appear here once scheduled
              and paid.
            </p>
            <Link to="/mechanic/schedule" className="mt-4">
              <Button type="button" variant="outline" size="sm">
                Manage Availability Schedule
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => {
              const statusStyle = BOOKING_STATUS_STYLES[booking.status] ?? {
                label: booking.status,
                badgeClass:
                  "bg-muted text-muted-foreground border-border",
              };
              const slotLabel = SHORT_SLOT_LABELS[booking.slot] ?? booking.slot;

              return (
                <div
                  key={booking.bookingId}
                  className="flex flex-col gap-4 rounded-xl border border-border bg-secondary/25 p-4 transition-colors hover:border-border/80 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {booking.bookingReference}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusStyle.badgeClass}`}
                      >
                        {statusStyle.label}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border bg-background/70 px-2 py-0.5 text-[10px] font-medium text-foreground">
                        {slotLabel}
                      </span>
                    </div>

                    <p className="truncate text-sm font-semibold text-foreground">
                      {booking.serviceName}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{booking.customerName}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <Car
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{booking.vehicleLabel}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{formatIndiaBookingDate(booking.scheduledDate)}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <Clock3
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{booking.slotTimingLabel}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-row items-center justify-between gap-4 border-t border-border/60 pt-3 lg:shrink-0 lg:border-t-0 lg:pt-0">
                    <div className="lg:text-right">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Mechanic Net Earning
                      </p>
                      {booking.mechanicEarningPaise !== null ? (
                        <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-400">
                          {formatPaiseToInr(booking.mechanicEarningPaise)}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs font-medium text-amber-400">
                          Allocation unavailable
                        </p>
                      )}
                    </div>

                    <Link to={`/mechanic/bookings/${booking.bookingId}`}>
                      <Button type="button" variant="outline" size="sm">
                        <span>View Details</span>
                        <ArrowRight
                          className="ml-1.5 h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

