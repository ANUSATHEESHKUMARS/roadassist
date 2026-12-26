import type { SubscriptionPlanCurrency } from "../../domain/adminSubscription/AdminSubscriptionPlan.ts";

export interface DefaultAdminSubscriptionPlanSeed {
    readonly code: string;
    readonly name: string;
    readonly description: string;
    readonly pricePaise: number;
    readonly currency: SubscriptionPlanCurrency;
    readonly durationDays: number;
    readonly isActive: boolean;
    readonly createdBy: null;
}

export const DEFAULT_ADMIN_SUBSCRIPTION_PLANS: readonly DefaultAdminSubscriptionPlanSeed[] =
    [
        {
            code: "monthly",
            name: "Monthly Plan",
            description: "30 days of Admin access",
            pricePaise: 99900,
            currency: "INR",
            durationDays: 30,
            isActive: true,
            createdBy: null,
        },
        {
            code: "yearly",
            name: "Yearly Plan",
            description: "365 days of Admin access",
            pricePaise: 999900,
            currency: "INR",
            durationDays: 365,
            isActive: true,
            createdBy: null,
        },
    ];

