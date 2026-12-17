import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Car, Clock, Navigation, Wrench } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { ActiveEmergencySummary } from "@/types/user/dashboard";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";
import {
  EMERGENCY_STATUS_META,
  EMERGENCY_WORKFLOW_STAGE_LABELS,
} from "./DashboardStatusMeta";

interface ActiveEmergencyBannerProps {
  activeEmergency: ActiveEmergencySummary;
}

export const ActiveEmergencyBanner: React.FC<ActiveEmergencyBannerProps> = ({
  activeEmergency,
}) => {
  const statusMeta = EMERGENCY_STATUS_META[activeEmergency.status];
  const stageLabel =
    EMERGENCY_WORKFLOW_STAGE_LABELS[activeEmergency.workflowStage] ??
    statusMeta.label;

  return (
    <Card
      aria-label="Active emergency assistance"
      className="border-primary/40 bg-card ring-1 ring-primary/20"
    >
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                Live Emergency Request
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClassName}`}
              >
                {statusMeta.label}
              </span>
              <span className="text-xs text-muted-foreground">{stageLabel}</span>
            </div>

            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                {activeEmergency.issueTitle}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
              {activeEmergency.vehicle && (
                <span className="inline-flex items-center gap-1.5">
                  <Car className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {activeEmergency.vehicle.brand}{" "}
                    {activeEmergency.vehicle.model} ({activeEmergency.vehicle.year}
                    )
                  </span>
                </span>
              )}

              <span className="inline-flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {activeEmergency.mechanic
                    ? `Mechanic: ${activeEmergency.mechanic.fullName}`
                    : "Searching for nearby mechanics"}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Requested{" "}
                  {formatIndiaBookingDateTime(activeEmergency.requestedAt)}
                </span>
              </span>
            </div>
          </div>

          <Link
            to={activeEmergency.trackingPath}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>View Live Tracking</span>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};

