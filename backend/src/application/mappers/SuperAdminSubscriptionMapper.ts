import type { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import type { AdminSubscriptionPayment } from "../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { User } from "../../domain/User/entities/User.js";
import type {
    AdminSubscriptionCategory,
    AdminSubscriptionEffectiveValidityStatus,
    SuperAdminAdminDetailDTO,
    SuperAdminAdminListItemDTO,
    SuperAdminPaymentApplicantDTO,
    SuperAdminSubscriptionPaymentDetailDTO,
    SuperAdminSubscriptionPaymentItemDTO,
} from "../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { AdminEntitlementEvaluation } from "../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import { AdminSubscriptionMapper } from "./AdminSubscriptionMapper.ts";

function deriveSubscriptionCategory(
    user: User,
    subscription: AdminSubscription | null
): AdminSubscriptionCategory {
    if (user.isGrandfatheredAdmin) {
        return "grandfathered";
    }
    return subscription ? "paid" : "missing";
}

function deriveEffectiveValidityStatus(
    user: User,
    subscription: AdminSubscription | null,
    now: Date
): AdminSubscriptionEffectiveValidityStatus {
    if (user.isGrandfatheredAdmin) {
        return "grandfathered";
    }
    if (!subscription) {
        return "missing";
    }
    return subscription.getEffectiveStatus(now);
}

function toPaymentApplicantDto(user: User | null): SuperAdminPaymentApplicantDTO | null {
    if (!user || !user.userId) {
        return null;
    }

    return {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber ?? "",
        status: user.status,
        roles: [...user.roles],
        isGrandfatheredAdmin: Boolean(user.isGrandfatheredAdmin),
        adminSuspended: Boolean(user.adminSuspended),
    };
}

export class SuperAdminSubscriptionMapper {
    static toAdminListItemDto(
        user: User,
        subscription: AdminSubscription | null,
        entitlement: AdminEntitlementEvaluation,
        now: Date
    ): SuperAdminAdminListItemDTO {
        return {
            userId: user.userId!,
            fullName: user.fullName,
            email: user.email,
            phoneNumber: user.phoneNumber ?? "",
            roles: [...user.roles],
            activeRole: user.activeRole,
            authProvider: user.authProvider,
            status: user.status,
            isGrandfatheredAdmin: Boolean(user.isGrandfatheredAdmin),
            ...(user.adminGrandfatheredAt !== undefined
                ? { adminGrandfatheredAt: user.adminGrandfatheredAt }
                : {}),
            adminSuspended: Boolean(user.adminSuspended),
            ...(user.adminSuspensionReason !== undefined
                ? { adminSuspensionReason: user.adminSuspensionReason }
                : {}),
            ...(user.adminSuspendedAt !== undefined
                ? { adminSuspendedAt: user.adminSuspendedAt }
                : {}),
            ...(user.adminSuspendedBy !== undefined
                ? { adminSuspendedBy: user.adminSuspendedBy }
                : {}),
            ...(user.adminRestorationReason !== undefined
                ? { adminRestorationReason: user.adminRestorationReason }
                : {}),
            ...(user.adminRestoredAt !== undefined
                ? { adminRestoredAt: user.adminRestoredAt }
                : {}),
            ...(user.adminRestoredBy !== undefined
                ? { adminRestoredBy: user.adminRestoredBy }
                : {}),
            subscriptionType: deriveSubscriptionCategory(user, subscription),
            subscriptionEffectiveStatus: deriveEffectiveValidityStatus(
                user,
                subscription,
                now
            ),
            subscription: subscription
                ? AdminSubscriptionMapper.toSummaryDto(subscription, now)
                : null,
            effectiveEntitlement: {
                entitled: entitlement.entitled,
                ...(entitlement.reasonCode !== undefined
                    ? { reasonCode: entitlement.reasonCode }
                    : {}),
                ...(entitlement.reason !== undefined
                    ? { reason: entitlement.reason }
                    : {}),
            },
        };
    }

    static toAdminDetailDto(
        user: User,
        subscription: AdminSubscription | null,
        entitlement: AdminEntitlementEvaluation,
        recentPayments: AdminSubscriptionPayment[],
        now: Date
    ): SuperAdminAdminDetailDTO {
        const base = this.toAdminListItemDto(
            user,
            subscription,
            entitlement,
            now
        );
        return {
            ...base,
            ...(subscription?.applicationId !== undefined
                ? { applicationId: subscription.applicationId }
                : {}),
            recentPayments: recentPayments.map((payment) =>
                AdminSubscriptionMapper.toPaymentRecordDto(payment)
            ),
        };
    }

    static toPaymentItemDto(
        payment: AdminSubscriptionPayment,
        user: User | null
    ): SuperAdminSubscriptionPaymentItemDTO {
        if (!payment.id) {
            throw new Error("Persisted AdminSubscriptionPayment requires id");
        }

        return {
            id: payment.id,
            userId: payment.userId,
            user: toPaymentApplicantDto(user),
            ...(payment.applicationId !== undefined
                ? { applicationId: payment.applicationId }
                : {}),
            ...(payment.subscriptionId !== undefined
                ? { subscriptionId: payment.subscriptionId }
                : {}),
            planId: payment.planId,
            planCode: payment.planSnapshot.code,
            planName: payment.planSnapshot.name,
            pricePaise: payment.planSnapshot.pricePaise,
            durationDays: payment.planSnapshot.durationDays,
            purchaseType: payment.purchaseType,
            amountInPaise: payment.amountInPaise,
            currency: payment.currency,
            razorpayOrderId: payment.razorpayOrderId,
            ...(payment.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: payment.razorpayPaymentId }
                : {}),
            status: payment.status,
            requiresReconciliation: payment.status === "requires_reconciliation",
            checkoutExpiresAt: payment.checkoutExpiresAt,
            ...(payment.failureReason !== undefined
                ? { failureReason: payment.failureReason }
                : {}),
            ...(payment.paidAt !== undefined ? { paidAt: payment.paidAt } : {}),
            ...(payment.processedAt !== undefined
                ? { processedAt: payment.processedAt }
                : {}),
            ...(payment.createdAt !== undefined
                ? { createdAt: payment.createdAt }
                : {}),
            ...(payment.updatedAt !== undefined
                ? { updatedAt: payment.updatedAt }
                : {}),
        };
    }

    static toPaymentDetailDto(
        payment: AdminSubscriptionPayment,
        user: User | null,
        subscription: AdminSubscription | null,
        now: Date
    ): SuperAdminSubscriptionPaymentDetailDTO {
        return {
            ...this.toPaymentItemDto(payment, user),
            subscription: subscription
                ? AdminSubscriptionMapper.toSummaryDto(subscription, now)
                : null,
        };
    }
}

