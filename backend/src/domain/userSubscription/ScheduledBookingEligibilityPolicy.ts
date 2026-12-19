import {
    MS_PER_DAY,
    type UserSubscription,
} from "./UserSubscription.js";

export const NORMAL_SCHEDULED_BOOKING_COOLDOWN_DAYS = 90;

export type ScheduledBookingEligibilityReason =
    | "ELIGIBLE"
    | "PREMIUM_ACTIVE"
    | "BOOKING_COOLDOWN_ACTIVE"
    | "ACTIVE_SCHEDULED_BOOKING_EXISTS";

export interface ScheduledBookingEligibilityResult {
    eligible: boolean;
    reason: ScheduledBookingEligibilityReason;
    isPremiumActive: boolean;
    subscriptionExpiresAt?: Date | undefined;
    lastCompletedBookingAt?: Date | undefined;
    nextEligibleBookingAt?: Date | undefined;
    hasActiveScheduledBooking: boolean;
    activeBookingId?: string | undefined;
    activeBookingStatus?: string | undefined;
}

export interface EvaluateScheduledBookingEligibilityInput {
    subscription: UserSubscription | null;
    latestCompletedBookingAt: Date | null;
    activeScheduledBooking: { id: string; status: string } | null;
    now?: Date | undefined;
    cooldownDays?: number | undefined;
}

export class ScheduledBookingEligibilityPolicy {
    static evaluate(
        input: EvaluateScheduledBookingEligibilityInput
    ): ScheduledBookingEligibilityResult {
        const now = input.now ?? new Date();
        const cooldownDays =
            input.cooldownDays ?? NORMAL_SCHEDULED_BOOKING_COOLDOWN_DAYS;

        const isPremiumActive = Boolean(
            input.subscription && input.subscription.isActive(now)
        );
        const subscriptionExpiresAt = isPremiumActive
            ? input.subscription?.expiresAt
            : undefined;

        const lastCompletedBookingAt = input.latestCompletedBookingAt ?? undefined;
        const nextEligibleBookingAt = lastCompletedBookingAt
            ? new Date(
                  lastCompletedBookingAt.getTime() + cooldownDays * MS_PER_DAY
              )
            : undefined;

        const hasActiveScheduledBooking = Boolean(input.activeScheduledBooking);
        const activeBookingId = input.activeScheduledBooking?.id;
        const activeBookingStatus = input.activeScheduledBooking?.status;

        if (isPremiumActive) {
            return {
                eligible: true,
                reason: "PREMIUM_ACTIVE",
                isPremiumActive: true,
                subscriptionExpiresAt,
                lastCompletedBookingAt,
                nextEligibleBookingAt,
                hasActiveScheduledBooking,
                activeBookingId,
                activeBookingStatus,
            };
        }

        if (hasActiveScheduledBooking) {
            return {
                eligible: false,
                reason: "ACTIVE_SCHEDULED_BOOKING_EXISTS",
                isPremiumActive: false,
                subscriptionExpiresAt: undefined,
                lastCompletedBookingAt,
                nextEligibleBookingAt,
                hasActiveScheduledBooking: true,
                activeBookingId,
                activeBookingStatus,
            };
        }

        if (
            nextEligibleBookingAt &&
            now.getTime() < nextEligibleBookingAt.getTime()
        ) {
            return {
                eligible: false,
                reason: "BOOKING_COOLDOWN_ACTIVE",
                isPremiumActive: false,
                subscriptionExpiresAt: undefined,
                lastCompletedBookingAt,
                nextEligibleBookingAt,
                hasActiveScheduledBooking: false,
                activeBookingId: undefined,
                activeBookingStatus: undefined,
            };
        }

        return {
            eligible: true,
            reason: "ELIGIBLE",
            isPremiumActive: false,
            subscriptionExpiresAt: undefined,
            lastCompletedBookingAt,
            nextEligibleBookingAt,
            hasActiveScheduledBooking: false,
            activeBookingId: undefined,
            activeBookingStatus: undefined,
        };
    }
}

