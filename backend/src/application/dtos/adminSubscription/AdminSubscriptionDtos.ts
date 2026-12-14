import type {
    AdminSubscriptionPaymentStatus,
    AdminSubscriptionPurchaseType,
} from "../../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { SubscriptionPlanCurrency } from "../../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type { EffectiveAdminSubscriptionStatus } from "../../../domain/adminSubscription/AdminSubscription.ts";

export const ADMIN_SUBSCRIPTION_CHECKOUT_TTL_MS = 15 * 60 * 1000;

export interface CreateAdminSubscriptionOrderInputDTO {
    planId: string;
}

export interface VerifyAdminSubscriptionPaymentInputDTO {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
}

export interface AdminSubscriptionOrderResponseDTO {
    paymentId: string;
    orderId: string;
    razorpayOrderId: string;
    amount: number;
    amountInPaise: number;
    currency: SubscriptionPlanCurrency;
    keyId: string;
    planId: string;
    planCode: string;
    planName: string;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    checkoutExpiresAt: Date;
    reusedExistingOrder: boolean;
}

export interface AdminSubscriptionSummaryDTO {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    currency: SubscriptionPlanCurrency;
    status: EffectiveAdminSubscriptionStatus;
    startsAt: Date;
    expiresAt: Date;
    remainingDays: number;
    manualRenewalOnly: true;
}

export interface AdminSubscriptionPaymentRecordDTO {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: SubscriptionPlanCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    status: AdminSubscriptionPaymentStatus;
    checkoutExpiresAt: Date;
    failureReason?: string;
    paidAt?: Date;
    processedAt?: Date;
    createdAt?: Date;
}

export interface AdminSubscriptionEligibilityDTO {
    canPurchaseInitial: boolean;
    canRenew?: boolean;
    renewalReasonCode?: string;
    renewalReason?: string;
    eligibleApplicationId?: string;
    approvalExpiresAt?: Date;
    reasonCode?: string;
    reason?: string;
    pendingReconciliationPaymentId?: string;
}

export interface RecoverAdminSubscriptionPaymentInputDTO {
    paymentId?: string;
    razorpayOrderId?: string;
}

export interface RecoverAdminSubscriptionPaymentResponseDTO {
    outcome:
        | "settled"
        | "already_settled"
        | "pending_gateway"
        | "failed"
        | "expired"
        | "requires_reconciliation"
        | "refunded"
        | "no_payment";
    message: string;
    payment: AdminSubscriptionPaymentRecordDTO | null;
    settlement?: VerifyAdminSubscriptionPaymentResponseDTO;
}

export interface MyAdminSubscriptionStatusResponseDTO {
    status: "active" | "expired" | "grandfathered" | "suspended" | "none";
    planName?: string;
    startsAt?: Date;
    expiresAt?: Date;
    remainingDays: number;
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
    canAccessAdmin: boolean;
    subscription: AdminSubscriptionSummaryDTO | null;
    eligibility: AdminSubscriptionEligibilityDTO;
    latestPayment: AdminSubscriptionPaymentRecordDTO | null;
}

export interface AdminSubscriptionPaymentHistoryResponseDTO {
    payments: AdminSubscriptionPaymentRecordDTO[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface VerifyAdminSubscriptionPaymentResponseDTO {
    alreadyProcessed: boolean;
    status: "active";
    planName: string;
    startsAt: Date;
    expiresAt: Date;
    canAccessAdmin: boolean;
    roles: string[];
    activeRole: string;
    subscription: AdminSubscriptionSummaryDTO;
    payment: AdminSubscriptionPaymentRecordDTO;
}

