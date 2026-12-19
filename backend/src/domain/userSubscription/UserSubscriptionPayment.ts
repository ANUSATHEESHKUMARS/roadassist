import { DomainError } from "../errors/DomainError.js";
import {
    validateUserPlanSnapshot,
    type UserSubscriptionPlanSnapshot,
} from "./UserSubscription.js";
import type { UserSubscriptionCurrency } from "./UserSubscriptionPlan.js";

export const USER_SUBSCRIPTION_PURCHASE_TYPES = ["initial", "renewal"] as const;
export type UserSubscriptionPurchaseType =
    (typeof USER_SUBSCRIPTION_PURCHASE_TYPES)[number];

export const USER_SUBSCRIPTION_PAYMENT_STATUSES = [
    "created",
    "captured",
    "failed",
    "expired",
    "requires_reconciliation",
    "refunded",
] as const;
export type UserSubscriptionPaymentStatus =
    (typeof USER_SUBSCRIPTION_PAYMENT_STATUSES)[number];

export interface UserSubscriptionPaymentProps {
    id?: string | undefined;
    userId: string;
    subscriptionId?: string | undefined;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    purchaseType: UserSubscriptionPurchaseType;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string | undefined;
    razorpaySignature?: string | undefined;
    idempotencyKey: string;
    status: UserSubscriptionPaymentStatus;
    checkoutExpiresAt: Date;
    failureReason?: string | undefined;
    paidAt?: Date | undefined;
    processedAt?: Date | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export class UserSubscriptionPayment {
    private readonly props: UserSubscriptionPaymentProps;

    constructor(props: UserSubscriptionPaymentProps) {
        const userId = typeof props.userId === "string" ? props.userId.trim() : "";
        const planId = typeof props.planId === "string" ? props.planId.trim() : "";
        const orderId =
            typeof props.razorpayOrderId === "string"
                ? props.razorpayOrderId.trim()
                : "";
        const idempotencyKey =
            typeof props.idempotencyKey === "string"
                ? props.idempotencyKey.trim()
                : "";

        if (!userId || !planId || !orderId || !idempotencyKey) {
            throw new DomainError(
                "userId, planId, razorpayOrderId, and idempotencyKey are required for user subscription payment",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        const sanitizedSnapshot = validateUserPlanSnapshot(props.planSnapshot);

        if (
            !Number.isSafeInteger(props.amountInPaise) ||
            props.amountInPaise <= 0 ||
            props.amountInPaise !== sanitizedSnapshot.pricePaise
        ) {
            throw new DomainError(
                "Subscription payment amountInPaise must match planSnapshot.pricePaise",
                "INVALID_SUBSCRIPTION_PAYMENT_AMOUNT"
            );
        }

        if (
            !(props.checkoutExpiresAt instanceof Date) ||
            Number.isNaN(props.checkoutExpiresAt.getTime())
        ) {
            throw new DomainError(
                "Valid checkoutExpiresAt is required",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        this.props = {
            ...props,
            userId,
            planId,
            planSnapshot: sanitizedSnapshot,
            razorpayOrderId: orderId,
            idempotencyKey,
            subscriptionId: props.subscriptionId?.trim() || undefined,
            razorpayPaymentId: props.razorpayPaymentId?.trim() || undefined,
            razorpaySignature: props.razorpaySignature?.trim() || undefined,
            failureReason: props.failureReason?.trim() || undefined,
        };
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get subscriptionId(): string | undefined {
        return this.props.subscriptionId;
    }

    get planId(): string {
        return this.props.planId;
    }

    get planSnapshot(): UserSubscriptionPlanSnapshot {
        return this.props.planSnapshot;
    }

    get purchaseType(): UserSubscriptionPurchaseType {
        return this.props.purchaseType;
    }

    get amountInPaise(): number {
        return this.props.amountInPaise;
    }

    get currency(): UserSubscriptionCurrency {
        return this.props.currency;
    }

    get razorpayOrderId(): string {
        return this.props.razorpayOrderId;
    }

    get razorpayPaymentId(): string | undefined {
        return this.props.razorpayPaymentId;
    }

    get razorpaySignature(): string | undefined {
        return this.props.razorpaySignature;
    }

    get idempotencyKey(): string {
        return this.props.idempotencyKey;
    }

    get status(): UserSubscriptionPaymentStatus {
        return this.props.status;
    }

    get checkoutExpiresAt(): Date {
        return this.props.checkoutExpiresAt;
    }

    get failureReason(): string | undefined {
        return this.props.failureReason;
    }

    get paidAt(): Date | undefined {
        return this.props.paidAt;
    }

    get processedAt(): Date | undefined {
        return this.props.processedAt;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    isCheckoutExpired(now: Date = new Date()): boolean {
        return now.getTime() >= this.props.checkoutExpiresAt.getTime();
    }
}

