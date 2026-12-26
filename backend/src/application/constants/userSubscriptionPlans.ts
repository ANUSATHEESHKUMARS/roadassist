import type { UserSubscriptionCurrency } from "../../domain/userSubscription/UserSubscriptionPlan.ts";

export interface DefaultUserSubscriptionPlanSeed {
    readonly code: string;
    readonly name: string;
    readonly description: string;
    readonly pricePaise: number;
    readonly currency: UserSubscriptionCurrency;
    readonly durationDays: number;
    readonly isActive: boolean;
    readonly createdBy: null;
}

export const DEFAULT_USER_SUBSCRIPTION_PLANS: readonly DefaultUserSubscriptionPlanSeed[] =
    [
        {
            code: "premium-90-days",
            name: "RoadAssist Premium",
            description:
                "Unlock unlimited scheduled slot bookings for 90 days (standard service charges apply).",
            pricePaise: 29900,
            currency: "INR",
            durationDays: 90,
            isActive: true,
            createdBy: null,
        },
    ];

