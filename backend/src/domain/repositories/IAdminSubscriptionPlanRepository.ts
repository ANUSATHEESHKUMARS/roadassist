import type { AdminSubscriptionPlan } from "../adminSubscription/AdminSubscriptionPlan.js";

export interface AdminSubscriptionPlanDetailsUpdate {
    name?: string;
    description?: string;
    clearDescription?: boolean;
    pricePaise?: number;
    durationDays?: number;
}

export interface DefaultPlanUpsertResult {
    created: boolean;
    plan: AdminSubscriptionPlan;
}

export interface IAdminSubscriptionPlanRepository {
    create(plan: AdminSubscriptionPlan): Promise<AdminSubscriptionPlan>;

    findById(id: string): Promise<AdminSubscriptionPlan | null>;

    findByCode(code: string): Promise<AdminSubscriptionPlan | null>;

    findAll(): Promise<AdminSubscriptionPlan[]>;

    findActive(): Promise<AdminSubscriptionPlan[]>;

    updateDetails(
        id: string,
        details: AdminSubscriptionPlanDetailsUpdate
    ): Promise<AdminSubscriptionPlan | null>;

    updateStatus(
        id: string,
        isActive: boolean
    ): Promise<AdminSubscriptionPlan | null>;

    upsertDefaultPlanIfAbsent(
        plan: AdminSubscriptionPlan
    ): Promise<DefaultPlanUpsertResult>;
}

