import type { IBookingRepository } from "../../domain/repositories/IBookingRepository.js";
import type { IUserSubscriptionRepository } from "../../domain/repositories/IUserSubscriptionRepository.js";
import {
    ScheduledBookingEligibilityPolicy,
    type ScheduledBookingEligibilityResult,
} from "../../domain/userSubscription/ScheduledBookingEligibilityPolicy.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";

export class ScheduledBookingEligibilityService {
    constructor(
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly bookingRepository: IBookingRepository
    ) {}

    async evaluate(
        userId: string,
        options?: {
            excludeBookingId?: string | undefined;
            now?: Date | undefined;
            transaction?: ITransactionContext | undefined;
        }
    ): Promise<ScheduledBookingEligibilityResult> {
        const now = options?.now ?? new Date();
        const transaction = options?.transaction;

        if (
            transaction &&
            typeof this.bookingRepository.acquireUserBookingSerializationLock ===
                "function"
        ) {
            await this.bookingRepository.acquireUserBookingSerializationLock(
                userId,
                transaction
            );
        }

        const [subscription, latestCompletedBookingAt, activeScheduledBooking] =
            await Promise.all([
                this.subscriptionRepository.findByUserId(userId, transaction),
                typeof this.bookingRepository
                    .findLatestCompletedScheduledByUserId === "function"
                    ? this.bookingRepository.findLatestCompletedScheduledByUserId(
                          userId,
                          transaction
                      )
                    : Promise.resolve(null),
                typeof this.bookingRepository.findBlockingActiveScheduledByUserId ===
                "function"
                    ? this.bookingRepository.findBlockingActiveScheduledByUserId(
                          userId,
                          options?.excludeBookingId,
                          transaction
                      )
                    : Promise.resolve(null),
            ]);

        return ScheduledBookingEligibilityPolicy.evaluate({
            subscription,
            latestCompletedBookingAt,
            activeScheduledBooking,
            now,
        });
    }

    async assertEligible(
        userId: string,
        options?: {
            excludeBookingId?: string | undefined;
            now?: Date | undefined;
            transaction?: ITransactionContext | undefined;
        }
    ): Promise<ScheduledBookingEligibilityResult> {
        const result = await this.evaluate(userId, options);

        if (!result.eligible) {
            if (result.reason === "ACTIVE_SCHEDULED_BOOKING_EXISTS") {
                throw new ConflictError(
                    "You already have an active scheduled booking. Complete it or upgrade to RoadAssist Premium to book another slot.",
                    "ACTIVE_SCHEDULED_BOOKING_EXISTS"
                );
            }

            const nextDateStr = result.nextEligibleBookingAt
                ? result.nextEligibleBookingAt.toISOString()
                : "";
            throw new ConflictError(
                nextDateStr
                    ? `Normal accounts can complete one scheduled booking every 90 days. Next eligible date: ${nextDateStr}. Upgrade to RoadAssist Premium for unlimited scheduled bookings.`
                    : "Normal accounts can complete one scheduled booking every 90 days. Upgrade to RoadAssist Premium for unlimited scheduled bookings.",
                "BOOKING_COOLDOWN_ACTIVE"
            );
        }

        return result;
    }
}
