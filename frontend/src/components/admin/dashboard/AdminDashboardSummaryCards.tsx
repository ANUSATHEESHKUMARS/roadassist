import React from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck2,
  ClipboardCheck,
  ShieldAlert,
  Users,
  Wrench,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type {
  AdminApplicationOverview,
  AdminComplaintOverview,
  AdminDashboardSummary,
  AdminEmergencyOverview,
  AdminScheduledBookingOverview,
} from "@/types/admin/dashboard";

interface AdminDashboardSummaryCardsProps {
  summary: AdminDashboardSummary;
  emergencyOverview: AdminEmergencyOverview;
  scheduledBookingOverview: AdminScheduledBookingOverview;
  applicationOverview: AdminApplicationOverview;
  complaintOverview?: AdminComplaintOverview;
}

interface SummaryCardConfig {
  id: string;
  label: string;
  value: number;
  subtext: string;
  to: string;
  icon: React.ElementType;
  iconClass: string;
}

export const AdminDashboardSummaryCards: React.FC<
  AdminDashboardSummaryCardsProps
> = ({
  summary,
  emergencyOverview,
  scheduledBookingOverview,
  applicationOverview,
  complaintOverview,
}) => {
  const cards: SummaryCardConfig[] = [
    {
      id: "customers",
      label: "Total Customers",
      value: summary.totalCustomers,
      subtext: `${summary.activeCustomers} active accounts`,
      to: "/admin/users",
      icon: Users,
      iconClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    {
      id: "mechanics",
      label: "Approved Mechanics",
      value: summary.approvedMechanics,
      subtext: `${summary.onlineMechanics} online & location-fresh`,
      to: "/admin/mechanics",
      icon: Wrench,
      iconClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    {
      id: "emergencies",
      label: "Active Emergencies",
      value: summary.activeEmergencies,
      subtext: `${emergencyOverview.searching} searching · ${emergencyOverview.onTheWay} on the way`,
      to: "/admin/jobs?jobType=emergency",
      icon: AlertTriangle,
      iconClass: "bg-primary/10 text-primary border-primary/20",
    },
    {
      id: "bookings",
      label: "Today's Bookings",
      value: summary.todaysScheduledBookings,
      subtext: `${scheduledBookingOverview.upcomingConfirmed} upcoming confirmed`,
      to: "/admin/jobs?jobType=scheduled",
      icon: CalendarCheck2,
      iconClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    },
    {
      id: "applications",
      label: "Pending Applications",
      value: summary.pendingApplications,
      subtext: `${applicationOverview.changesRequested} changes requested`,
      to: "/admin/mechanics",
      icon: ClipboardCheck,
      iconClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    ...(complaintOverview
      ? [
          {
            id: "complaints",
            label: "Pending Complaints",
            value: summary.pendingComplaints,
            subtext: `${
              complaintOverview.underReview +
              complaintOverview.awaitingMechanicResponse
            } under review / awaiting reply`,
            to: "/admin/complaints",
            icon: ShieldAlert,
            iconClass:
              summary.pendingComplaints > 0
                ? "bg-destructive/10 text-destructive border-destructive/20"
                : "bg-muted text-muted-foreground border-border",
          },
        ]
      : []),
  ];

  return (
    <section aria-label="Admin dashboard summary cards">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.id}
              to={card.to}
              className="group block h-full min-w-0 rounded-xl focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Card className="h-full border-border bg-card transition-colors group-hover:border-primary/40">
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {card.label}
                    </span>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${card.iconClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                        {card.value}
                      </p>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>

                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {card.subtext}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

