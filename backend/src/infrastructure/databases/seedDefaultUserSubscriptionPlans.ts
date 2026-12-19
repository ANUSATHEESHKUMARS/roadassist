import { DEFAULT_USER_SUBSCRIPTION_PLANS } from "../../application/constants/userSubscriptionPlans.js";
import type { IUserSubscriptionPlanRepository } from "../../domain/repositories/IUserSubscriptionPlanRepository.js";
import { UserSubscriptionPlan } from "../../domain/userSubscription/UserSubscriptionPlan.js";

export interface DefaultUserPlanSeedResult {
    seededCount: number;
    existingCount: number;
}

export async function ensureDefaultUserSubscriptionPlans(
    planRepository: IUserSubscriptionPlanRepository
): Promise<DefaultUserPlanSeedResult> {
    let seededCount = 0;
    let existingCount = 0;

    for (const seed of DEFAULT_USER_SUBSCRIPTION_PLANS) {
        const plan = new UserSubscriptionPlan({
            code: seed.code,
            name: seed.name,
            description: seed.description,
            pricePaise: seed.pricePaise,
            currency: seed.currency,
            durationDays: seed.durationDays,
            isActive: seed.isActive,
            createdBy: seed.createdBy,
        });

        const inserted = await planRepository.upsertDefaultPlanIfAbsent(plan);
        if (inserted) {
            seededCount += 1;
        } else {
            existingCount += 1;
        }
    }

    return { seededCount, existingCount };
}

