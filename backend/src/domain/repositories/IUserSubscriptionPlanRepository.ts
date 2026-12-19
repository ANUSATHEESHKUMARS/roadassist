import type { UserSubscriptionPlan } from "../userSubscription/UserSubscriptionPlan.js";

export interface UserSubscriptionPlanDetailsUpdate {
    name?: string | undefined;
    description?: string | undefined;
    clearDescription?: boolean | undefined;
    pricePaise?: number | undefined;
    durationDays?: number | undefined;
}

export interface IUserSubscriptionPlanRepository {
    create(plan: UserSubscriptionPlan): Promise<UserSubscriptionPlan>;
    findById(id: string): Promise<UserSubscriptionPlan | null>;
    findByCode(code: string): Promise<UserSubscriptionPlan | null>;
    findAll(): Promise<UserSubscriptionPlan[]>;
    findActive(): Promise<UserSubscriptionPlan[]>;
    updateDetails(
        id: string,
        details: UserSubscriptionPlanDetailsUpdate
    ): Promise<UserSubscriptionPlan | null>;
    updateStatus(
        id: string,
        isActive: boolean
    ): Promise<UserSubscriptionPlan | null>;
    upsertDefaultPlanIfAbsent(plan: UserSubscriptionPlan): Promise<boolean>;
}

