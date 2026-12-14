import { DEFAULT_ADMIN_SUBSCRIPTION_PLANS } from "../../application/constants/adminSubscriptionPlans.js";
import { AdminSubscriptionPlan } from "../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type { IAdminSubscriptionPlanRepository } from "../../domain/repositories/IAdminSubscriptionPlanRepository.js";

export interface DefaultAdminPlansSeedResult {
    createdCodes: string[];
    existingCodes: string[];
}

export async function ensureDefaultAdminSubscriptionPlans(
    planRepository: IAdminSubscriptionPlanRepository
): Promise<DefaultAdminPlansSeedResult> {

    const createdCodes: string[] = [];
    const existingCodes: string[] = [];

    for (const seed of DEFAULT_ADMIN_SUBSCRIPTION_PLANS) {
        const entity = new AdminSubscriptionPlan({
            code: seed.code,
            name: seed.name,
            description: seed.description,
            pricePaise: seed.pricePaise,
            currency: seed.currency,
            durationDays: seed.durationDays,
            isActive: seed.isActive,
            createdBy: seed.createdBy,
        });

        const outcome = await planRepository.upsertDefaultPlanIfAbsent(entity);
        if (outcome.created) {
            createdCodes.push(outcome.plan.code);
        } else {
            existingCodes.push(outcome.plan.code);
        }
    }

    return {
        createdCodes,
        existingCodes,
    };
}
