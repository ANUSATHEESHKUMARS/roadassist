import type {
    ScheduledBookingEligibilityResult,
} from "../../domain/userSubscription/ScheduledBookingEligibilityPolicy.js";
import type { UserSubscription } from "../../domain/userSubscription/UserSubscription.js";
import type { UserSubscriptionPayment } from "../../domain/userSubscription/UserSubscriptionPayment.js";
import type { UserSubscriptionPlan } from "../../domain/userSubscription/UserSubscriptionPlan.js";
import type {
    ScheduledBookingEligibilityDTO,
    UserSubscriptionPaymentDTO,
    UserSubscriptionPlanDTO,
    UserSubscriptionRecordDTO,
} from "../dtos/userSubscription/UserSubscriptionDtos.js";

export class UserSubscriptionMapper {
    static toPlanDTO(plan: UserSubscriptionPlan): UserSubscriptionPlanDTO {
        return {
            id: plan.id ?? "",
            code: plan.code,
            name: plan.name,
            ...(plan.description !== undefined
                ? { description: plan.description }
                : {}),
            pricePaise: plan.pricePaise,
            currency: plan.currency,
            durationDays: plan.durationDays,
            isActive: plan.isActive,
            createdBy: plan.createdBy,
            createdAt: (plan.createdAt ?? new Date()).toISOString(),
            updatedAt: (plan.updatedAt ?? new Date()).toISOString(),
        };
    }

    static toSubscriptionDTO(
        sub: UserSubscription,
        now: Date = new Date()
    ): UserSubscriptionRecordDTO {
        return {
            id: sub.id ?? "",
            userId: sub.userId,
            planId: sub.planId,
            planSnapshot: sub.planSnapshot,
            startsAt: sub.startsAt.toISOString(),
            expiresAt: sub.expiresAt.toISOString(),
            status: sub.getEffectiveStatus(now),
            remainingDays: sub.getRemainingDays(now),
            createdAt: (sub.createdAt ?? sub.startsAt).toISOString(),
            updatedAt: (sub.updatedAt ?? sub.startsAt).toISOString(),
        };
    }

    static toPaymentDTO(
        payment: UserSubscriptionPayment
    ): UserSubscriptionPaymentDTO {
        return {
            id: payment.id ?? "",
            userId: payment.userId,
            ...(payment.subscriptionId !== undefined
                ? { subscriptionId: payment.subscriptionId }
                : {}),
            planId: payment.planId,
            planSnapshot: payment.planSnapshot,
            purchaseType: payment.purchaseType,
            amountInPaise: payment.amountInPaise,
            currency: payment.currency,
            razorpayOrderId: payment.razorpayOrderId,
            ...(payment.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: payment.razorpayPaymentId }
                : {}),
            status: payment.status,
            checkoutExpiresAt: payment.checkoutExpiresAt.toISOString(),
            ...(payment.failureReason !== undefined
                ? { failureReason: payment.failureReason }
                : {}),
            ...(payment.paidAt !== undefined
                ? { paidAt: payment.paidAt.toISOString() }
                : {}),
            ...(payment.processedAt !== undefined
                ? { processedAt: payment.processedAt.toISOString() }
                : {}),
            createdAt: (payment.createdAt ?? new Date()).toISOString(),
            updatedAt: (payment.updatedAt ?? new Date()).toISOString(),
        };
    }

    static toEligibilityDTO(
        result: ScheduledBookingEligibilityResult
    ): ScheduledBookingEligibilityDTO {
        return {
            eligible: result.eligible,
            reason: result.reason,
            isPremiumActive: result.isPremiumActive,
            ...(result.subscriptionExpiresAt !== undefined
                ? {
                      subscriptionExpiresAt:
                          result.subscriptionExpiresAt.toISOString(),
                  }
                : {}),
            ...(result.lastCompletedBookingAt !== undefined
                ? {
                      lastCompletedBookingAt:
                          result.lastCompletedBookingAt.toISOString(),
                  }
                : {}),
            ...(result.nextEligibleBookingAt !== undefined
                ? {
                      nextEligibleBookingAt:
                          result.nextEligibleBookingAt.toISOString(),
                  }
                : {}),
            hasActiveScheduledBooking: result.hasActiveScheduledBooking,
            ...(result.activeBookingId !== undefined
                ? { activeBookingId: result.activeBookingId }
                : {}),
            ...(result.activeBookingStatus !== undefined
                ? { activeBookingStatus: result.activeBookingStatus }
                : {}),
        };
    }
}

