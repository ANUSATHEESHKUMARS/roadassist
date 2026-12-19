import type { ScheduledBookingEligibilityReason } from "../../../domain/userSubscription/ScheduledBookingEligibilityPolicy.js";
import type {
    EffectiveUserSubscriptionStatus,
    UserSubscriptionPlanSnapshot,
} from "../../../domain/userSubscription/UserSubscription.js";
import type {
    UserSubscriptionPaymentStatus,
    UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";
import type { UserSubscriptionCurrency } from "../../../domain/userSubscription/UserSubscriptionPlan.js";

export const USER_SUBSCRIPTION_CHECKOUT_TTL_MS = 15 * 60 * 1000;

export interface UserSubscriptionPlanDTO {
    id: string;
    code: string;
    name: string;
    description?: string | undefined;
    pricePaise: number;
    currency: UserSubscriptionCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateUserSubscriptionPlanDTO {
    code: string;
    name: string;
    description?: string | undefined;
    pricePaise: number;
    currency?: UserSubscriptionCurrency | undefined;
    durationDays: number;
    isActive?: boolean | undefined;
}

export interface UpdateUserSubscriptionPlanDTO {
    name?: string | undefined;
    description?: string | undefined;
    clearDescription?: boolean | undefined;
    pricePaise?: number | undefined;
    durationDays?: number | undefined;
}

export interface UserSubscriptionRecordDTO {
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

export interface UserSubscriptionPaymentDTO {
    id: string;
    userId: string;
    subscriptionId?: string | undefined;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    purchaseType: UserSubscriptionPurchaseType;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string | undefined;
    status: UserSubscriptionPaymentStatus;
    checkoutExpiresAt: string;
    failureReason?: string | undefined;
    paidAt?: string | undefined;
    processedAt?: string | undefined;
    createdAt: string;
    updatedAt: string;
}

export interface ScheduledBookingEligibilityDTO {
    eligible: boolean;
    reason: ScheduledBookingEligibilityReason;
    isPremiumActive: boolean;
    subscriptionExpiresAt?: string | undefined;
    lastCompletedBookingAt?: string | undefined;
    nextEligibleBookingAt?: string | undefined;
    hasActiveScheduledBooking: boolean;
    activeBookingId?: string | undefined;
    activeBookingStatus?: string | undefined;
}

export interface UserSubscriptionStatusResponseDTO {
    status: "none" | EffectiveUserSubscriptionStatus;
    isPremiumActive: boolean;
    canPurchaseInitial: boolean;
    canRenew: boolean;
    subscription: UserSubscriptionRecordDTO | null;
    latestPayment: UserSubscriptionPaymentDTO | null;
    bookingEligibility: ScheduledBookingEligibilityDTO;
}

export interface UserSubscriptionOrderResponseDTO {
    keyId: string;
    orderId: string;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    purchaseType: UserSubscriptionPurchaseType;
    reusedExistingOrder: boolean;
    checkoutExpiresAt: string;
    payment: UserSubscriptionPaymentDTO;
}

export interface VerifyUserSubscriptionPaymentDTO {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
}

export interface CheckUserSubscriptionPaymentStatusDTO {
    paymentId?: string | undefined;
    razorpayOrderId?: string | undefined;
}

export interface UserSubscriptionPaymentVerificationResultDTO {
    activated: boolean;
    alreadyProcessed: boolean;
    payment: UserSubscriptionPaymentDTO;
    subscription: UserSubscriptionRecordDTO | null;
}

export interface SuperAdminUserSubscriberItemDTO {
    subscription: UserSubscriptionRecordDTO;
    subscriber: {
        userId: string;
        fullName: string;
        email: string;
    };
    latestPayment: UserSubscriptionPaymentDTO | null;
}

export interface SuperAdminUserSubscribersResponseDTO {
    items: SuperAdminUserSubscriberItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface SuperAdminUserSubscriptionPaymentsResponseDTO {
    items: Array<
        UserSubscriptionPaymentDTO & {
            subscriber?: {
                userId: string;
                fullName: string;
                email: string;
            } | undefined;
        }
    >;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

