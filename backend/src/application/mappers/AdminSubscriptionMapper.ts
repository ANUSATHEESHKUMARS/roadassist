import type { Types } from "mongoose";
import { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import { AdminSubscriptionPayment } from "../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { AdminSubscriptionSchemaDoc } from "../../infrastructure/databases/models/AdminSubscriptionModel.ts";
import type { AdminSubscriptionPaymentSchemaDoc } from "../../infrastructure/databases/models/AdminSubscriptionPaymentModel.ts";
import type {
    AdminSubscriptionOrderResponseDTO,
    AdminSubscriptionPaymentRecordDTO,
    AdminSubscriptionSummaryDTO,
} from "../dtos/adminSubscription/AdminSubscriptionDtos.ts";

function toIdString(value: Types.ObjectId | string): string {
    return typeof value === "string" ? value : value.toString();
}

export class AdminSubscriptionMapper {
    static subscriptionToDomain(
        doc: AdminSubscriptionSchemaDoc
    ): AdminSubscription {
        return new AdminSubscription({
            id: toIdString(doc._id),
            userId: toIdString(doc.userId),
            applicationId: toIdString(doc.applicationId),
            planId: toIdString(doc.planId),
            planSnapshot: {
                planId: doc.planSnapshot.planId,
                code: doc.planSnapshot.code,
                name: doc.planSnapshot.name,
                pricePaise: doc.planSnapshot.pricePaise,
                durationDays: doc.planSnapshot.durationDays,
                currency: doc.planSnapshot.currency,
            },
            startsAt: doc.startsAt,
            expiresAt: doc.expiresAt,
            ...(doc.latestPaymentId !== undefined
                ? { latestPaymentId: toIdString(doc.latestPaymentId) }
                : {}),
            ...(doc.createdAt !== undefined ? { createdAt: doc.createdAt } : {}),
            ...(doc.updatedAt !== undefined ? { updatedAt: doc.updatedAt } : {}),
        });
    }

    static paymentToDomain(
        doc: AdminSubscriptionPaymentSchemaDoc
    ): AdminSubscriptionPayment {
        return new AdminSubscriptionPayment({
            id: toIdString(doc._id),
            userId: toIdString(doc.userId),
            ...(doc.applicationId !== undefined
                ? { applicationId: toIdString(doc.applicationId) }
                : {}),
            ...(doc.subscriptionId !== undefined
                ? { subscriptionId: toIdString(doc.subscriptionId) }
                : {}),
            planId: toIdString(doc.planId),
            planSnapshot: {
                planId: doc.planSnapshot.planId,
                code: doc.planSnapshot.code,
                name: doc.planSnapshot.name,
                pricePaise: doc.planSnapshot.pricePaise,
                durationDays: doc.planSnapshot.durationDays,
                currency: doc.planSnapshot.currency,
            },
            purchaseType: doc.purchaseType,
            amountInPaise: doc.amountInPaise,
            currency: doc.currency,
            razorpayOrderId: doc.razorpayOrderId,
            ...(doc.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: doc.razorpayPaymentId }
                : {}),
            ...(doc.razorpaySignature !== undefined
                ? { razorpaySignature: doc.razorpaySignature }
                : {}),
            idempotencyKey: doc.idempotencyKey,
            status: doc.status,
            checkoutExpiresAt: doc.checkoutExpiresAt,
            ...(doc.failureReason !== undefined
                ? { failureReason: doc.failureReason }
                : {}),
            ...(doc.paidAt !== undefined ? { paidAt: doc.paidAt } : {}),
            ...(doc.processedAt !== undefined
                ? { processedAt: doc.processedAt }
                : {}),
            ...(doc.createdAt !== undefined ? { createdAt: doc.createdAt } : {}),
            ...(doc.updatedAt !== undefined ? { updatedAt: doc.updatedAt } : {}),
        });
    }

    static toSummaryDto(
        subscription: AdminSubscription,
        now: Date
    ): AdminSubscriptionSummaryDTO {
        if (!subscription.id) {
            throw new Error("Persisted subscription requires id");
        }

        return {
            id: subscription.id,
            planId: subscription.planId,
            planCode: subscription.planSnapshot.code,
            planName: subscription.planSnapshot.name,
            pricePaise: subscription.planSnapshot.pricePaise,
            durationDays: subscription.planSnapshot.durationDays,
            currency: subscription.planSnapshot.currency,
            status: subscription.getEffectiveStatus(now),
            startsAt: subscription.startsAt,
            expiresAt: subscription.expiresAt,
            remainingDays: subscription.getRemainingDays(now),
            manualRenewalOnly: true,
        };
    }

    static toPaymentRecordDto(
        payment: AdminSubscriptionPayment
    ): AdminSubscriptionPaymentRecordDTO {
        if (!payment.id) {
            throw new Error("Persisted subscription payment requires id");
        }

        return {
            id: payment.id,
            planId: payment.planId,
            planCode: payment.planSnapshot.code,
            planName: payment.planSnapshot.name,
            durationDays: payment.planSnapshot.durationDays,
            purchaseType: payment.purchaseType,
            amountInPaise: payment.amountInPaise,
            currency: payment.currency,
            razorpayOrderId: payment.razorpayOrderId,
            ...(payment.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: payment.razorpayPaymentId }
                : {}),
            status: payment.status,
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
        };
    }

    static toOrderResponseDto(
        payment: AdminSubscriptionPayment,
        keyId: string,
        reusedExistingOrder: boolean
    ): AdminSubscriptionOrderResponseDTO {
        if (!payment.id) {
            throw new Error("Persisted subscription payment requires id");
        }

        return {
            paymentId: payment.id,
            orderId: payment.razorpayOrderId,
            razorpayOrderId: payment.razorpayOrderId,
            amount: payment.amountInPaise,
            amountInPaise: payment.amountInPaise,
            currency: payment.currency,
            keyId,
            planId: payment.planId,
            planCode: payment.planSnapshot.code,
            planName: payment.planSnapshot.name,
            durationDays: payment.planSnapshot.durationDays,
            purchaseType: payment.purchaseType,
            checkoutExpiresAt: payment.checkoutExpiresAt,
            reusedExistingOrder,
        };
    }
}

