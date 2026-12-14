import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.ts";
import type {
    AdminSubscription,
    AdminSubscriptionPlanSnapshot,
} from "../adminSubscription/AdminSubscription.ts";

export interface ExtendAdminSubscriptionValidityParams {
    subscriptionId: string;
    expectedExpiresAt: Date;
    newExpiresAt: Date;
    planId: string;
    planSnapshot: AdminSubscriptionPlanSnapshot;
    latestPaymentId: string;
}

export interface IAdminSubscriptionRepository {
    findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null>;

    findByUserIds?(userIds: string[]): Promise<Map<string, AdminSubscription>>;

    findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null>;

    createInitial(
        subscription: AdminSubscription,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription>;

    extendValidity(
        params: ExtendAdminSubscriptionValidityParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null>;
}

