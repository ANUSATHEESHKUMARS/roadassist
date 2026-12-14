import type {
    AdminSubscriptionPaymentStatus,
    AdminSubscriptionPurchaseType,
} from "../../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { SubscriptionPlanCurrency } from "../../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type { UserRole } from "../../../domain/User/entities/User.js";
import type {
    AdminSubscriptionPaymentRecordDTO,
    AdminSubscriptionSummaryDTO,
} from "../adminSubscription/AdminSubscriptionDtos.ts";

export type AdminSubscriptionFilterStatus =
    | "all"
    | "active_paid"
    | "expired_paid"
    | "grandfathered"
    | "suspended"
    | "blocked"
    | "missing_subscription";

export type AdminSubscriptionCategory = "grandfathered" | "paid" | "missing";

export type AdminSubscriptionEffectiveValidityStatus =
    | "grandfathered"
    | "active"
    | "expired"
    | "missing";

export interface SuperAdminAdminEntitlementDTO {
    entitled: boolean;
    reasonCode?: string;
    reason?: string;
}

export interface SuperAdminAdminListItemDTO {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    roles: UserRole[];
    activeRole: UserRole;
    authProvider: "LOCAL" | "GOOGLE";
    status: "active" | "blocked";
    isGrandfatheredAdmin: boolean;
    adminGrandfatheredAt?: Date;
    adminSuspended: boolean;
    adminSuspensionReason?: string;
    adminSuspendedAt?: Date;
    adminSuspendedBy?: string;
    adminRestorationReason?: string;
    adminRestoredAt?: Date;
    adminRestoredBy?: string;
    subscriptionType: AdminSubscriptionCategory;
    subscriptionEffectiveStatus: AdminSubscriptionEffectiveValidityStatus;
    subscription: AdminSubscriptionSummaryDTO | null;
    effectiveEntitlement: SuperAdminAdminEntitlementDTO;
}

export interface SuperAdminAdminDetailDTO extends SuperAdminAdminListItemDTO {
    applicationId?: string;
    recentPayments: AdminSubscriptionPaymentRecordDTO[];
}

export interface SuperAdminAdminSubscriptionStatsDTO {
    totalAdmins: number;
    activeAdmins: number;
    blockedAdmins: number;
    activePaidSubscriptions: number;
    expiredPaidSubscriptions: number;
    grandfatheredAdmins: number;
    suspendedAdmins: number;
    missingSubscriptionRecords: number;
    successfulSubscriptionPayments: number;
    reconciliationRequiredPayments: number;
    grossSubscriptionRevenuePaise: number;
    recordedRevenueEntriesCount: number;
    grossRevenueDisclaimer: string;
}

export interface SuperAdminAdminListQueryDTO {
    search?: string;
    status: AdminSubscriptionFilterStatus;
    planId?: string;
    page: number;
    limit: number;
}

export interface SuperAdminAdminActionInputDTO {
    reason: string;
}

export interface SuperAdminAdminActionResponseDTO {
    admin: SuperAdminAdminDetailDTO;
    activeRoleFallbackApplied: boolean;
    socketAccessRevoked: boolean;
}

export type SuperAdminPaymentFilterStatus =
    | AdminSubscriptionPaymentStatus
    | "all";

export type SuperAdminPaymentFilterPurchaseType =
    | AdminSubscriptionPurchaseType
    | "all";

export interface SuperAdminSubscriptionPaymentListQueryDTO {
    search?: string;
    status: SuperAdminPaymentFilterStatus;
    planId?: string;
    userId?: string;
    purchaseType: SuperAdminPaymentFilterPurchaseType;
    requiresReconciliation?: boolean;
    fromDate?: Date;
    toDate?: Date;
    page: number;
    limit: number;
}

export interface SuperAdminPaymentApplicantDTO {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    status: "active" | "blocked";
    roles: UserRole[];
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
}

export interface SuperAdminSubscriptionPaymentItemDTO {
    id: string;
    userId: string;
    user: SuperAdminPaymentApplicantDTO | null;
    applicationId?: string;
    subscriptionId?: string;
    planId: string;
    planCode: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: SubscriptionPlanCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    status: AdminSubscriptionPaymentStatus;
    requiresReconciliation: boolean;
    checkoutExpiresAt: Date;
    failureReason?: string;
    paidAt?: Date;
    processedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface SuperAdminSubscriptionPaymentDetailDTO
    extends SuperAdminSubscriptionPaymentItemDTO {
    subscription: AdminSubscriptionSummaryDTO | null;
}

export interface SuperAdminSubscriptionPaymentListResponseDTO {
    payments: SuperAdminSubscriptionPaymentItemDTO[];
    pagination: {
        currentPage: number;
        totalPage: number;
        totalRecords: number;
        pageSize: number;
    };
}

export interface SuperAdminAdminListResponseDTO {
    admins: SuperAdminAdminListItemDTO[];
    pagination: {
        currentPage: number;
        totalPage: number;
        totalRecords: number;
        pageSize: number;
    };
    stats: {
        totalAdmins: number;
        activeAdmins: number;
        blockedAdmins: number;
    };
}
