import type { AdminSubscription } from "../../../domain/adminSubscription/AdminSubscription.ts";
import type { User } from "../../../domain/User/entities/User.js";

export interface AdminEntitlementEvaluation {
    entitled: boolean;
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
    subscription: AdminSubscription | null;
    reasonCode?:
        | "ACCOUNT_BLOCKED"
        | "ADMIN_ACCESS_SUSPENDED"
        | "ADMIN_ROLE_REQUIRED"
        | "ADMIN_SUBSCRIPTION_EXPIRED"
        | "ADMIN_SUBSCRIPTION_REQUIRED";
    reason?: string;
}

export interface IAdminSubscriptionEntitlementService {
    evaluateWithResolvedSubscription(
        user: User,
        subscription: AdminSubscription | null,
        now?: Date
    ): AdminEntitlementEvaluation;

    evaluateEntitlement(
        user: User,
        now?: Date
    ): Promise<AdminEntitlementEvaluation>;

    assertAdminEntitlement(
        userId: string,
        now?: Date
    ): Promise<AdminEntitlementEvaluation>;
}

