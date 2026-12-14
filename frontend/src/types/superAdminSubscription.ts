import type {
    AdminSubscriptionPaymentStatus,
    AdminSubscriptionPurchaseType,
    AdminSubscriptionSummary,
    AdminSubscriptionPaymentRecord,
    AdminSubscriptionCurrency,
} from "@/types/adminApplication";
import type {
    AdminStats,
    PlatformUserRole,
    SuperAdminAccount,
    UserStatus,
} from "@/types/admin/user";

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

export interface SuperAdminSubscriptionPlan {
    id: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: AdminSubscriptionCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateAdminSubscriptionPlanPayload {
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    durationDays: number;
    isActive?: boolean;
}

export interface UpdateAdminSubscriptionPlanPayload {
    name?: string;
    description?: string;
    clearDescription?: boolean;
    pricePaise?: number;
    durationDays?: number;
}

export interface SuperAdminAdminEntitlement {
    entitled: boolean;
    reasonCode?: string;
    reason?: string;
}

export interface SuperAdminAdminListItem extends SuperAdminAccount {
    isGrandfatheredAdmin: boolean;
    adminGrandfatheredAt?: string;
    adminSuspended: boolean;
    adminSuspensionReason?: string;
    adminSuspendedAt?: string;
    adminSuspendedBy?: string;
    adminRestorationReason?: string;
    adminRestoredAt?: string;
    adminRestoredBy?: string;
    subscriptionType: AdminSubscriptionCategory;
    subscriptionEffectiveStatus: AdminSubscriptionEffectiveValidityStatus;
    subscription: AdminSubscriptionSummary | null;
    effectiveEntitlement: SuperAdminAdminEntitlement;
}

export interface SuperAdminAdminDetail extends SuperAdminAdminListItem {
    applicationId?: string;
    recentPayments: AdminSubscriptionPaymentRecord[];
}

export interface SuperAdminAdminSubscriptionStats extends AdminStats {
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

export interface SuperAdminAdminActionResponse {
    admin: SuperAdminAdminDetail;
    activeRoleFallbackApplied: boolean;
    socketAccessRevoked: boolean;
}

export type SuperAdminPaymentFilterStatus =
    | AdminSubscriptionPaymentStatus
    | "all";

export type SuperAdminPaymentFilterPurchaseType =
    | AdminSubscriptionPurchaseType
    | "all";

export interface SuperAdminSubscriptionPaymentListQuery {
    search?: string;
    status?: SuperAdminPaymentFilterStatus;
    planId?: string;
    userId?: string;
    purchaseType?: SuperAdminPaymentFilterPurchaseType;
    requiresReconciliation?: boolean;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
}

export interface SuperAdminPaymentApplicant {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    status: UserStatus;
    roles: PlatformUserRole[];
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
}

export interface SuperAdminSubscriptionPaymentItem {
    id: string;
    userId: string;
    user: SuperAdminPaymentApplicant | null;
    applicationId?: string;
    subscriptionId?: string;
    planId: string;
    planCode: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: AdminSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    status: AdminSubscriptionPaymentStatus;
    requiresReconciliation: boolean;
    checkoutExpiresAt: string;
    failureReason?: string;
    paidAt?: string;
    processedAt?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface SuperAdminSubscriptionPaymentDetail
    extends SuperAdminSubscriptionPaymentItem {
    subscription: AdminSubscriptionSummary | null;
}

export interface SuperAdminPaginationMeta {
    currentPage: number;
    totalPage: number;
    totalRecords: number;
    pageSize: number;
}

export interface SuperAdminAdminPaymentsResponse {
    payments: AdminSubscriptionPaymentRecord[];
    pagination: SuperAdminPaginationMeta;
}

export interface SuperAdminSubscriptionPaymentsResponse {
    payments: SuperAdminSubscriptionPaymentItem[];
    pagination: SuperAdminPaginationMeta;
}

