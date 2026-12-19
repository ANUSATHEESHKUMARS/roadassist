import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CalendarClock, Crown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    formatApplicationDate,
    formatPaiseToInr,
} from "@/utils/adminApplicationFormat";
import type {
    ScheduledBookingEligibility,
    UserSubscriptionPlan,
} from "@/types/userSubscription";

interface BookingEligibilityNoticeProps {
    eligibility: ScheduledBookingEligibility;
    activePlan?: UserSubscriptionPlan | null;
}

export const BookingEligibilityNotice: React.FC<
    BookingEligibilityNoticeProps
> = ({ eligibility, activePlan }) => {
    if (eligibility.eligible) {
        return null;
    }

    const isCooldown = eligibility.reason === "BOOKING_COOLDOWN_ACTIVE";
    const isActiveBooking =
        eligibility.reason === "ACTIVE_SCHEDULED_BOOKING_EXISTS";

    return (
        <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                        {isCooldown ? (
                            <CalendarClock className="h-5 w-5" />
                        ) : (
                            <AlertCircle className="h-5 w-5" />
                        )}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-foreground">
                            {isCooldown
                                ? "90-Day Scheduled Booking Cooldown Active"
                                : "Active Scheduled Booking In Progress"}
                        </h3>

                        {isCooldown ? (
                            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                                Normal RoadAssist accounts can complete one
                                scheduled service booking every 90 days.
                                {eligibility.lastCompletedBookingAt && (
                                    <>
                                        {" "}
                                        Your last scheduled service completed on{" "}
                                        <span className="font-medium text-foreground">
                                            {formatApplicationDate(
                                                eligibility.lastCompletedBookingAt
                                            )}
                                        </span>
                                        .
                                    </>
                                )}
                                {eligibility.nextEligibleBookingAt && (
                                    <>
                                        {" "}
                                        Your next free scheduled booking becomes
                                        available on{" "}
                                        <span className="font-semibold text-foreground">
                                            {formatApplicationDate(
                                                eligibility.nextEligibleBookingAt
                                            )}
                                        </span>
                                        .
                                    </>
                                )}
                            </p>
                        ) : isActiveBooking ? (
                            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                                Normal accounts can hold at most one active
                                scheduled booking at a time. Complete your
                                current scheduled booking or upgrade to
                                RoadAssist Premium to schedule additional
                                services.
                            </p>
                        ) : null}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link to="/user/subscription">
                        <Button type="button" size="sm">
                            <Crown className="mr-1.5 h-3.5 w-3.5" />
                            {activePlan
                                ? `Upgrade to ${activePlan.name} (${formatPaiseToInr(activePlan.pricePaise, activePlan.currency)} / ${activePlan.durationDays} days)`
                                : "Upgrade to RoadAssist Premium"}
                        </Button>
                    </Link>

                    {isActiveBooking && eligibility.activeBookingId && (
                        <Link
                            to={`/user/bookings/${encodeURIComponent(eligibility.activeBookingId)}`}
                        >
                            <Button type="button" size="sm" variant="outline">
                                View Active Booking
                            </Button>
                        </Link>
                    )}

                    <Link to="/user/emergency">
                        <Button type="button" size="sm" variant="ghost">
                            Need Emergency Assist? (Always Free to Request)
                        </Button>
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
};

