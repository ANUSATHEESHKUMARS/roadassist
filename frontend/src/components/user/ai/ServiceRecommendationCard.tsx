import { AlertTriangle, CalendarCheck, Wrench } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ServiceRecommendationItem } from "@/types/user/vehicleAssistant";
import {
  buildEmergencyAssistPath,
  buildScheduledBookingPath,
} from "@/utils/vehicleAssistantNav";

interface ServiceRecommendationCardProps {
  recommendation: ServiceRecommendationItem;
  vehicleId?: string;
  userProblemSummary?: string;
}

export function ServiceRecommendationCard({
  recommendation,
  vehicleId,
  userProblemSummary,
}: ServiceRecommendationCardProps) {
  const navigate = useNavigate();

  const emergencyPath = buildEmergencyAssistPath({
    ...(vehicleId ? { vehicleId } : {}),
    recommendation,
    ...(userProblemSummary ? { userProblemSummary } : {}),
  });

  const bookingPath = buildScheduledBookingPath({
    ...(vehicleId ? { vehicleId } : {}),
    recommendation,
    ...(userProblemSummary ? { userProblemSummary } : {}),
  });

  const preferEmergency = recommendation.recommendedFlow === "emergency";

  return (
    <Card className="border-border bg-background/70">
      <CardContent className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Wrench className="h-3.5 w-3.5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                {recommendation.categoryName ?? "Recommended RoadAssist Service"}
              </p>
              {recommendation.subcategoryName && (
                <p className="text-xs text-muted-foreground">
                  Specialty: {recommendation.subcategoryName}
                </p>
              )}
            </div>
          </div>

          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {preferEmergency ? "Urgent / Roadside" : "Workshop / Scheduled"}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {recommendation.reason}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant={preferEmergency ? "destructive" : "outline"}
            onClick={() => navigate(emergencyPath)}
          >
            <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
            Request Emergency Help
          </Button>

          <Button
            type="button"
            size="sm"
            variant={preferEmergency ? "outline" : "default"}
            onClick={() => navigate(bookingPath)}
          >
            <CalendarCheck className="h-3.5 w-3.5 mr-1.5" />
            Book Scheduled Service
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
