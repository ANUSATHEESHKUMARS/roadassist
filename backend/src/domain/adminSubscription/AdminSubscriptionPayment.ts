import { DomainError } from "../errors/DomainError.ts";
import {
    validatePlanSnapshot,
    type AdminSubscriptionPlanSnapshot,
} from "./AdminSubscription.ts";
import type { SubscriptionPlanCurrency } from "./AdminSubscriptionPlan.ts";

export const ADMIN_SUBSCRIPTION_PURCHASE_TYPES = ["initial", "renewal"] as const;
export type AdminSubscriptionPurchaseType =
    (typeof ADMIN_SUBSCRIPTION_PURCHASE_TYPES)[number];

export const ADMIN_SUBSCRIPTION_PAYMENT_STATUSES = [
    "created",
    "captured",
    "failed",
    "expired",
    "requires_reconciliation",
    "refunded",
] as const;
export type AdminSubscriptionPaymentStatus =
    (typeof ADMIN_SUBSCRIPTION_PAYMENT_STATUSES)[number];

export interface AdminSubscriptionPaymentProps {
    id?: string;
    userId: string;
    applicationId?: string;
    subscriptionId?: string;
    planId: string;
    planSnapshot: AdminSubscriptionPlanSnapshot;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: SubscriptionPlanCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    idempotencyKey: string;
    status: AdminSubscriptionPaymentStatus;
    checkoutExpiresAt: Date;
    failureReason?: string;
    paidAt?: Date;
    processedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

export class AdminSubscriptionPayment {
    private readonly props: AdminSubscriptionPaymentProps;

    constructor(props: AdminSubscriptionPaymentProps) {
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
                "userId, planId, razorpayOrderId, and idempotencyKey are required for subscription payment",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        if (
            props.purchaseType === "initial" &&
            (!props.applicationId || !props.applicationId.trim())
        ) {
            throw new DomainError(
                "Initial subscription purchase requires originating applicationId",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        const sanitizedSnapshot = validatePlanSnapshot(props.planSnapshot);

        if (
            !Number.isSafeInteger(props.amountInPaise) ||
            props.amountInPaise <= 0 ||
            props.amountInPaise !== sanitizedSnapshot.pricePaise
        ) {
            throw new DomainError(
                "Subscription payment amount must match immutable plan snapshot priceInPaise",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        if (props.currency !== sanitizedSnapshot.currency) {
            throw new DomainError(
                "Subscription payment currency must match plan snapshot currency",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        if (
            !(props.checkoutExpiresAt instanceof Date) ||
            Number.isNaN(props.checkoutExpiresAt.getTime())
        ) {
            throw new DomainError(
                "Valid checkoutExpiresAt timestamp is required",
                "INVALID_SUBSCRIPTION_PAYMENT"
            );
        }

        this.props = {
            ...(props.id !== undefined ? { id: props.id } : {}),
            userId,
            ...(props.applicationId !== undefined
                ? { applicationId: props.applicationId.trim() }
                : {}),
            ...(props.subscriptionId !== undefined
                ? { subscriptionId: props.subscriptionId.trim() }
                : {}),
            planId,
            planSnapshot: sanitizedSnapshot,
            purchaseType: props.purchaseType,
            amountInPaise: props.amountInPaise,
            currency: props.currency,
            razorpayOrderId: orderId,
            ...(props.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: props.razorpayPaymentId.trim() }
                : {}),
            ...(props.razorpaySignature !== undefined
                ? { razorpaySignature: props.razorpaySignature.trim() }
                : {}),
            idempotencyKey,
            status: props.status,
            checkoutExpiresAt: new Date(props.checkoutExpiresAt.getTime()),
            ...(props.failureReason !== undefined
                ? { failureReason: props.failureReason.trim() }
                : {}),
            ...(props.paidAt !== undefined ? { paidAt: props.paidAt } : {}),
            ...(props.processedAt !== undefined
                ? { processedAt: props.processedAt }
                : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: props.createdAt }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: props.updatedAt }
                : {}),
        };
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get applicationId(): string | undefined {
        return this.props.applicationId;
    }

    get subscriptionId(): string | undefined {
        return this.props.subscriptionId;
    }

    get planId(): string {
        return this.props.planId;
    }

    get planSnapshot(): AdminSubscriptionPlanSnapshot {
        return { ...this.props.planSnapshot };
    }

    get purchaseType(): AdminSubscriptionPurchaseType {
        return this.props.purchaseType;
    }

    get amountInPaise(): number {
        return this.props.amountInPaise;
    }

    get currency(): SubscriptionPlanCurrency {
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

    get status(): AdminSubscriptionPaymentStatus {
        return this.props.status;
    }

    get checkoutExpiresAt(): Date {
        return new Date(this.props.checkoutExpiresAt.getTime());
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

    isCheckoutExpired(now: Date): boolean {
        return now.getTime() >= this.props.checkoutExpiresAt.getTime();
    }
}

