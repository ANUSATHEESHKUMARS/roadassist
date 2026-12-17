import React from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Car,
  Navigation,
  Plus,
  Sparkles,
} from "lucide-react";
import type { ActiveEmergencySummary } from "@/types/user/dashboard";

interface DashboardQuickActionsProps {
  totalVehicles: number;
  activeEmergency: ActiveEmergencySummary | null;
}

export const DashboardQuickActions: React.FC<DashboardQuickActionsProps> = ({
  totalVehicles,
  activeEmergency,
}) => {
  const emergencyAction = activeEmergency
    ? {
        title: "Track Active Emergency",
        description: "Open live status and workflow updates",
        to: activeEmergency.trackingPath,
        icon: Navigation,
        accentClass:
          "border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary",
      }
    : {
        title: "Emergency Assistance",
        description: "Request immediate roadside dispatch",
        to: "/user/emergency",
        icon: AlertTriangle,
        accentClass:
          "border-primary/30 bg-card hover:border-primary/60 text-primary",
      };

  const actions = [
    emergencyAction,
    {
      title: "AI Assistant",
      description: "Troubleshoot symptoms & get guidance",
      to: "/user/ai-assistant",
      icon: Sparkles,
      accentClass:
        "border-border bg-card hover:border-primary/40 text-foreground",
    },
    {
      title: "Book a Service",
      description: "Schedule a verified mechanic slot",
      to: "/user/book-service",
      icon: CalendarPlus,
      accentClass:
        "border-border bg-card hover:border-primary/40 text-foreground",
    },
    {
      title: "Add Vehicle",
      description: "Register another car, bike, auto, or EV",
      to: "/user/vehicles/add",
      icon: Plus,
      accentClass:
        "border-border bg-card hover:border-primary/40 text-foreground",
    },
  ];

  return (
    <section aria-label="Quick actions" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Actions
        </h2>
      </div>

      {totalVehicles === 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Car className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Add your first vehicle to unlock full service features
              </p>
              <p className="text-xs text-muted-foreground">
                Emergency requests, scheduled bookings, and personalized AI
                guidance require a registered vehicle.
              </p>
            </div>
          </div>

          <Link
            to="/user/vehicles/add"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Vehicle</span>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.title}
              to={action.to}
              className={`group flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${action.accentClass}`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {action.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {action.description}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          );
        })}
      </div>
    </section>
  );
};

