import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type {
    UserSubscription,
    UserSubscriptionPlanSnapshot,
} from "../userSubscription/UserSubscription.js";
import type { UserSubscriptionPayment } from "../userSubscription/UserSubscriptionPayment.js";

export interface ExtendUserSubscriptionValidityParams {
    subscriptionId: string;
    expectedExpiresAt: Date;
    newExpiresAt: Date;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    latestPaymentId: string;
}

export interface PaginatedUserSubscriptionsFilter {
    page: number;
    limit: number;
    status?: "all" | "active" | "expired" | undefined;
    searchUserIds?: string[] | undefined;
}

export interface PaginatedUserSubscriptionsResult {
    items: UserSubscription[];
    total: number;
}

export interface IUserSubscriptionRepository {
    findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null>;

    findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null>;

    createInitial(
        subscription: UserSubscription,
        transaction?: ITransactionContext
    ): Promise<UserSubscription>;

    extendValidity(
        params: ExtendUserSubscriptionValidityParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null>;

    findPaginatedForSuperAdmin?(
        filter: PaginatedUserSubscriptionsFilter
    ): Promise<PaginatedUserSubscriptionsResult>;

    findLatestPaymentsBySubscriptionIds?(
        paymentIds: string[]
    ): Promise<Map<string, UserSubscriptionPayment>>;
}

