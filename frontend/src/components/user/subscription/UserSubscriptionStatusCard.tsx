import React from "react";
import { Link } from "react-router-dom";
import {
    CalendarClock,
    Crown,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatApplicationDate } from "@/utils/adminApplicationFormat";
import type { UserSubscriptionStatusResponse } from "@/types/userSubscription";

interface UserSubscriptionStatusCardProps {
    status: UserSubscriptionStatusResponse | null;
    isLoading?: boolean;
    compact?: boolean;
}

export const UserSubscriptionStatusCard: React.FC<
    UserSubscriptionStatusCardProps
> = ({ status, isLoading = false, compact = false }) => {
    if (isLoading && !status) {
        return (
            <Card className="border-border bg-card">
                <CardContent className="p-5 animate-pulse space-y-2">
                    <div className="h-4 w-40 rounded bg-secondary" />
                    <div className="h-3 w-64 rounded bg-secondary" />
                </CardContent>
            </Card>
        );
    }

    if (!status) {
        return null;
    }

    const isPremium = status.isPremiumActive;
    const sub = status.subscription;
    const eligibility = status.bookingEligibility;

    return (
        <Card className="border-border bg-card">
            <CardContent
                className={
                    compact
                        ? "p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        : "p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
                }
            >
                <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                isPremium
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : status.status === "expired"
                                      ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                      : "bg-secondary text-muted-foreground border-border"
                            }`}
                        >
                            {isPremium ? (
                                <Crown className="h-3 w-3" />
                            ) : (
                                <ShieldCheck className="h-3 w-3" />
                            )}
                            {isPremium
                                ? "RoadAssist Premium Active"
                                : status.status === "expired"
                                  ? "Premium Expired (Free Tier)"
                                  : "Free Membership"}
                        </span>

                        {isPremium && sub && (
                            <span className="text-xs text-muted-foreground">
                                {sub.remainingDays} day
                                {sub.remainingDays === 1 ? "" : "s"} remaining
                            </span>
                        )}
                    </div>

                    {isPremium && sub ? (
                        <p className="text-xs text-muted-foreground">
                            Plan:{" "}
                            <span className="font-medium text-foreground">
                                {sub.planSnapshot.name}
                            </span>{" "}
                            • Valid until{" "}
                            <span className="font-medium text-foreground">
                                {formatApplicationDate(sub.expiresAt)}
                            </span>
                            . Unlimited scheduled bookings unlocked (standard
                            service charges apply).
                        </p>
                    ) : eligibility.reason === "BOOKING_COOLDOWN_ACTIVE" &&
                      eligibility.nextEligibleBookingAt ? (
                        <p className="text-xs text-amber-300 flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                            <span>
                                Next free scheduled booking eligible on{" "}
                                <strong>
                                    {formatApplicationDate(
                                        eligibility.nextEligibleBookingAt
                                    )}
                                </strong>
                                . Upgrade to Premium to book anytime.
                            </span>
                        </p>
                    ) : eligibility.reason ===
                      "ACTIVE_SCHEDULED_BOOKING_EXISTS" ? (
                        <p className="text-xs text-muted-foreground">
                            You currently have an active scheduled booking.
                            Complete it or upgrade to Premium to book another
                            slot concurrently.
                        </p>
                    ) : (
                        <p className="text-xs text-muted-foreground">
                            Scheduled booking eligible now. Free accounts allow
                            one completed scheduled booking every 90 days;
                            emergency assistance is always unlimited.
                        </p>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Link to="/user/subscription">
                        <Button
                            type="button"
                            size="sm"
                            variant={isPremium ? "outline" : "default"}
                        >
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            {isPremium
                                ? "Manage Membership"
                                : "Upgrade to Premium"}
                        </Button>
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
};

