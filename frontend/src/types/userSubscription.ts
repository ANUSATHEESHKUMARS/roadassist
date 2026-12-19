export type UserSubscriptionCurrency = "INR";

export type UserSubscriptionPurchaseType = "initial" | "renewal";

export type UserSubscriptionPaymentStatus =
    | "created"
    | "captured"
    | "failed"
    | "expired"
    | "requires_reconciliation"
    | "refunded";

export type EffectiveUserSubscriptionStatus = "active" | "expired";

export type ScheduledBookingEligibilityReason =
    | "ELIGIBLE"
    | "PREMIUM_ACTIVE"
    | "BOOKING_COOLDOWN_ACTIVE"
    | "ACTIVE_SCHEDULED_BOOKING_EXISTS";

export interface UserSubscriptionPlan {
    id: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: UserSubscriptionCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface UserSubscriptionPlanSnapshot {
    planId: string;
    code: string;
    name: string;
    pricePaise: number;
    durationDays: number;
    currency: UserSubscriptionCurrency;
}

export interface UserSubscriptionRecord {
    id: string;
    userId: string;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    startsAt: string;
    expiresAt: string;
    status: EffectiveUserSubscriptionStatus;
    remainingDays: number;
    createdAt: string;
    updatedAt: string;
}

export interface UserSubscriptionPaymentRecord {
    id: string;
    userId: string;
    subscriptionId?: string;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    purchaseType: UserSubscriptionPurchaseType;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    status: UserSubscriptionPaymentStatus;
    checkoutExpiresAt: string;
    failureReason?: string;
    paidAt?: string;
    processedAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface ScheduledBookingEligibility {
    eligible: boolean;
    reason: ScheduledBookingEligibilityReason;
    isPremiumActive: boolean;
    subscriptionExpiresAt?: string;
    lastCompletedBookingAt?: string;
    nextEligibleBookingAt?: string;
    hasActiveScheduledBooking: boolean;
    activeBookingId?: string;
    activeBookingStatus?: string;
}

export interface UserSubscriptionStatusResponse {
    status: "none" | EffectiveUserSubscriptionStatus;
    isPremiumActive: boolean;
    canPurchaseInitial: boolean;
    canRenew: boolean;
    subscription: UserSubscriptionRecord | null;
    latestPayment: UserSubscriptionPaymentRecord | null;
    bookingEligibility: ScheduledBookingEligibility;
}

export interface UserSubscriptionOrderResponse {
    keyId: string;
    orderId: string;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    purchaseType: UserSubscriptionPurchaseType;
    reusedExistingOrder: boolean;
    checkoutExpiresAt: string;
    payment: UserSubscriptionPaymentRecord;
}

export interface UserSubscriptionPaymentVerificationResult {
    activated: boolean;
    alreadyProcessed: boolean;
    payment: UserSubscriptionPaymentRecord;
    subscription: UserSubscriptionRecord | null;
}

export interface PaginatedUserSubscriptionPayments {
    items: UserSubscriptionPaymentRecord[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface SuperAdminUserSubscriberItem {
    subscription: UserSubscriptionRecord;
    subscriber: {
        userId: string;
        fullName: string;
        email: string;
    };
    latestPayment: UserSubscriptionPaymentRecord | null;
}

export interface SuperAdminUserSubscribersResponse {
    items: SuperAdminUserSubscriberItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface SuperAdminUserSubscriptionPaymentsResponse {
    items: Array<
        UserSubscriptionPaymentRecord & {
            subscriber?: {
                userId: string;
                fullName: string;
                email: string;
            };
        }
    >;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

