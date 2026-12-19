import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type {
    UserSubscriptionPayment,
    UserSubscriptionPaymentStatus,
    UserSubscriptionPurchaseType,
} from "../userSubscription/UserSubscriptionPayment.js";

export interface MarkUserSubscriptionPaymentCapturedParams {
    paymentId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string | undefined;
    subscriptionId: string;
    paidAt: Date;
    processedAt: Date;
}

export interface MarkUserSubscriptionPaymentNonActivatedParams {
    paymentId: string;
    targetStatus: Extract<
        UserSubscriptionPaymentStatus,
        "failed" | "expired" | "requires_reconciliation"
    >;
    failureReason?: string | undefined;
    razorpayPaymentId?: string | undefined;
    razorpaySignature?: string | undefined;
    paidAt?: Date | undefined;
}

export interface PaginatedUserSubscriptionPaymentsFilter {
    page: number;
    limit: number;
    status?: UserSubscriptionPaymentStatus | undefined;
    purchaseType?: UserSubscriptionPurchaseType | undefined;
    planId?: string | undefined;
    userIds?: string[] | undefined;
}

export interface PaginatedUserSubscriptionPaymentsResult {
    items: UserSubscriptionPayment[];
    total: number;
}

export interface IUserSubscriptionPaymentRepository {
    create(
        payment: UserSubscriptionPayment,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment>;

    findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    findByRazorpayOrderId(
        razorpayOrderId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    findByRazorpayPaymentId(
        razorpayPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    findActiveCheckoutByUserAndPlan(
        userId: string,
        planId: string,
        purchaseType: UserSubscriptionPurchaseType,
        now: Date
    ): Promise<UserSubscriptionPayment | null>;

    findActiveCheckoutByUser(
        userId: string,
        now: Date
    ): Promise<UserSubscriptionPayment | null>;

    findLatestByUserId(userId: string): Promise<UserSubscriptionPayment | null>;

    findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedUserSubscriptionPaymentsResult>;

    markProcessedCaptured(
        params: MarkUserSubscriptionPaymentCapturedParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    markNonActivatedState(
        params: MarkUserSubscriptionPaymentNonActivatedParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    markRefundedState?(
        params: {
            paymentId: string;
            failureReason: string;
        },
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null>;

    findPaginatedForSuperAdmin?(
        filter: PaginatedUserSubscriptionPaymentsFilter
    ): Promise<PaginatedUserSubscriptionPaymentsResult>;
}

