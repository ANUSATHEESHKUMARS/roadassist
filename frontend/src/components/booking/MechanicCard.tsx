import type React from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquareText,
  Navigation,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import type { DiscoveredMechanicItem } from "@/types/user/scheduledBooking";

const SERVICE_MODEL_LABELS: Record<string, string> = {
  mobile: "Mobile Service",
  workshop: "Workshop Service",
  both: "Mobile & Workshop",
};

interface MechanicCardProps {
  mechanic: DiscoveredMechanicItem;
  isSelected: boolean;
  onSelect: (mechanic: DiscoveredMechanicItem) => void;
  onViewReviews?: (mechanic: DiscoveredMechanicItem) => void;
}

export function MechanicCard({
  mechanic,
  isSelected,
  onSelect,
  onViewReviews,
}: MechanicCardProps) {
  const initials = mechanic.fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(mechanic);
    }
  };

  const summary = mechanic.ratingSummary;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={() => onSelect(mechanic)}
      onKeyDown={handleCardKeyDown}
      className={`w-full rounded-2xl border p-5 text-left transition-all cursor-pointer space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        isSelected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "border-border bg-card hover:border-primary/40"
      }`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-full bg-muted border border-border flex items-center justify-center text-xs font-bold text-foreground shrink-0">
            {initials || "M"}
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-bold text-foreground truncate">
              {mechanic.workshopName ?? mechanic.fullName}
            </h3>

            {mechanic.workshopName && (
              <p className="text-[11px] text-muted-foreground truncate">
                {mechanic.fullName}
              </p>
            )}

            <StarRatingDisplay
              averageRating={summary?.averageRating ?? null}
              totalRatings={summary?.totalRatings ?? 0}
              hasRatings={summary?.hasRatings ?? false}
              size="sm"
            />

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {mechanic.experienceYears !== undefined && (
                <span>{mechanic.experienceYears} yrs experience</span>
              )}
              {mechanic.serviceModel && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                  <Wrench className="h-3 w-3 text-primary" />
                  {SERVICE_MODEL_LABELS[mechanic.serviceModel] ??
                    mechanic.serviceModel}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 gap-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            <Navigation className="h-3 w-3" />
            {mechanic.distanceKm.toFixed(1)} km away
          </span>
          {isSelected && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Selected
            </span>
          )}
        </div>
      </div>

      {/* Location & Workshop Info */}
      <div className="space-y-1.5 text-xs text-muted-foreground border-t border-border pt-3">
        {mechanic.workshopName && (
          <p className="flex items-center gap-2 text-foreground font-medium">
            <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate">{mechanic.workshopName}</span>
          </p>
        )}

        {(mechanic.workshopAddress || mechanic.serviceAddress) && (
          <p className="flex items-start gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span className="break-words">
              {mechanic.workshopAddress ?? mechanic.serviceAddress}
            </span>
          </p>
        )}

        <p className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Morning {mechanic.morningStartTime}–{mechanic.morningEndTime} ·
            Afternoon {mechanic.afternoonStartTime}–{mechanic.afternoonEndTime}{" "}
            IST
          </span>
        </p>
      </div>

      {/* Recent Published Written Review Preview (only when present) */}
      {mechanic.recentReview && (
        <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-1.5 text-xs">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <MessageSquareText className="h-3.5 w-3.5 text-primary" />
            Recent customer review
          </p>
          <p className="text-foreground/90 italic line-clamp-2 break-words">
            &ldquo;{mechanic.recentReview.comment}&rdquo;
          </p>
          <p className="text-[11px] text-muted-foreground">
            — {mechanic.recentReview.reviewerDisplayName} ({mechanic.recentReview.rating}★)
          </p>
        </div>
      )}

      {/* Card Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
        {onViewReviews ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onViewReviews(mechanic);
            }}
            className="h-7 px-2 text-xs text-primary hover:text-primary"
          >
            View all reviews
          </Button>
        ) : (
          <span />
        )}

        <Button
          type="button"
          variant={isSelected ? "default" : "outline"}
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(mechanic);
          }}
          className="h-7 px-3 text-xs"
        >
          {isSelected ? "Selected Mechanic" : "Select Mechanic"}
        </Button>
      </div>
    </div>
  );
}
