import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  Car,
  Clock,
  Wrench,
} from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  DashboardBookingItem,
  UpcomingBookingItem,
} from "@/types/user/dashboard";
import {
  BOOKING_STATUS_STYLES,
  DEFAULT_SLOT_LABELS,
  formatIndiaBookingDate,
} from "@/utils/scheduledBookingFormat";

interface BookingRowProps {
  booking: DashboardBookingItem | UpcomingBookingItem;
  isOverdue?: boolean;
}

const BookingSummaryRow: React.FC<BookingRowProps> = ({
  booking,
  isOverdue = false,
}) => {
  const statusStyle = BOOKING_STATUS_STYLES[booking.status];
  const slotLabel = DEFAULT_SLOT_LABELS[booking.slot] ?? booking.slot;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {booking.serviceType}
          </p>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusStyle.badgeClass}`}
          >
            {statusStyle.label}
          </span>
          {isOverdue && (
            <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
              Overdue
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {booking.vehicle && (
            <span className="inline-flex items-center gap-1.5">
              <Car className="h-3.5 w-3.5 shrink-0" />
              <span>
                {booking.vehicle.brand} {booking.vehicle.model}
              </span>
            </span>
          )}

          {booking.mechanic && (
            <span className="inline-flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span>{booking.mechanic.fullName}</span>
            </span>
          )}

          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{formatIndiaBookingDate(booking.scheduledDate)}</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{slotLabel}</span>
          </span>
        </div>
      </div>

      <Link
        to={booking.detailsPath}
        className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
      >
        <span>Details</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
};

interface BookingsOverviewSectionProps {
  activeBookings: DashboardBookingItem[];
  upcomingBookings: UpcomingBookingItem[];
}

export const BookingsOverviewSection: React.FC<BookingsOverviewSectionProps> = ({
  activeBookings,
  upcomingBookings,
}) => {
  return (
    <section
      aria-label="Active and upcoming scheduled bookings"
      className="grid grid-cols-1 gap-6 xl:grid-cols-2"
    >
      {/* Active Scheduled Bookings */}
      <Card className="border-border bg-card">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle>Active Scheduled Bookings</CardTitle>
            <CardDescription>
              Confirmed and in-progress services, including overdue slots
            </CardDescription>
          </div>
          <CardAction>
            <Link
              to="/user/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent className="pt-4">
          {activeBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-8 text-center">
              <CalendarCheck className="h-7 w-7 text-muted-foreground" />
              <p className="mt-2.5 text-sm font-medium text-foreground">
                No active scheduled bookings
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Confirmed and ongoing scheduled services will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeBookings.map((booking) => (
                <BookingSummaryRow
                  key={booking.bookingId}
                  booking={booking}
                  isOverdue={booking.isOverdue}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upcoming Appointments */}
      <Card className="border-border bg-card">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle>Upcoming Appointments</CardTitle>
            <CardDescription>
              Nearest confirmed appointments scheduled from today onward (IST)
            </CardDescription>
          </div>
          <CardAction>
            <Link
              to="/user/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent className="pt-4">
          {upcomingBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-8 text-center">
              <Calendar className="h-7 w-7 text-muted-foreground" />
              <p className="mt-2.5 text-sm font-medium text-foreground">
                No upcoming appointments
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Need routine maintenance? Schedule a verified mechanic slot.
              </p>
              <Link
                to="/user/book-service"
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <span>Book a Service</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingBookings.map((booking) => (
                <BookingSummaryRow
                  key={booking.bookingId}
                  booking={booking}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
};

