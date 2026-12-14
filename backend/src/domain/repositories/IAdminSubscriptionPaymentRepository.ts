import type { User } from "../User/entities/User.js";
import type { AdminSubscription } from "../adminSubscription/AdminSubscription.ts";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.ts";
import type {
    AdminSubscriptionPayment,
    AdminSubscriptionPaymentStatus,
    AdminSubscriptionPurchaseType,
} from "../adminSubscription/AdminSubscriptionPayment.ts";

export interface MarkSubscriptionPaymentCapturedParams {
    paymentId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    subscriptionId: string;
    paidAt: Date;
    processedAt: Date;
}

export interface MarkSubscriptionPaymentNonActivatedParams {
    paymentId: string;
    targetStatus: Extract<
        AdminSubscriptionPaymentStatus,
        "failed" | "expired" | "requires_reconciliation"
    >;
    razorpayPaymentId?: string;
    failureReason: string;
    paidAt?: Date;
}

export interface PaginatedSubscriptionPaymentsResult {
    payments: AdminSubscriptionPayment[];
    total: number;
}

export interface SuperAdminPaymentQueryCriteria {
    search?: string;
    status?: AdminSubscriptionPaymentStatus | "all";
    planId?: string;
    userId?: string;
    purchaseType?: AdminSubscriptionPurchaseType | "all";
    requiresReconciliation?: boolean;
    fromDate?: Date;
    toDate?: Date;
    page: number;
    limit: number;
}

export interface SuperAdminPaginatedSubscriptionPaymentsResult {
    payments: AdminSubscriptionPayment[];
    usersById: Map<string, User>;
    total: number;
}

export interface SuperAdminSubscriptionPaymentDetailRecord {
    payment: AdminSubscriptionPayment;
    user: User | null;
    subscription: AdminSubscription | null;
}

export interface IAdminSubscriptionPaymentRepository {
    create(
        payment: AdminSubscriptionPayment,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment>;

    findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;

    findByRazorpayOrderId(
        razorpayOrderId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;

    findByRazorpayPaymentId(
        razorpayPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;

    findActiveCheckoutByUserAndPlan(
        userId: string,
        planId: string,
        now: Date,
        purchaseType?: AdminSubscriptionPurchaseType
    ): Promise<AdminSubscriptionPayment | null>;

    findLatestByUserId(userId: string): Promise<AdminSubscriptionPayment | null>;

    findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedSubscriptionPaymentsResult>;

    markProcessedCaptured(
        params: MarkSubscriptionPaymentCapturedParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;

    markNonActivatedState(
        params: MarkSubscriptionPaymentNonActivatedParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;

    findPaginatedForSuperAdmin?(
        criteria: SuperAdminPaymentQueryCriteria
    ): Promise<SuperAdminPaginatedSubscriptionPaymentsResult>;

    findByIdWithDetails?(
        id: string
    ): Promise<SuperAdminSubscriptionPaymentDetailRecord | null>;

    countReconciliationRequired?(): Promise<number>;

    countSuccessfulPayments?(): Promise<number>;

    markRefundedState?(
        params: {
            paymentId: string;
            note: string;
        },
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null>;
}

