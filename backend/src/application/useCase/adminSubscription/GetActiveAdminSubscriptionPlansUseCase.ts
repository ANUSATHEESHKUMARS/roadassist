import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import type { PublicAdminSubscriptionPlanDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { IGetActiveAdminSubscriptionPlansUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";

export class GetActiveAdminSubscriptionPlansUseCase
    implements IGetActiveAdminSubscriptionPlansUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(): Promise<PublicAdminSubscriptionPlanDTO[]> {
        const plans = await this.planRepository.findActive();
        return AdminSubscriptionPlanMapper.sortDeterministic(plans)
            .filter((plan) => plan.isActive)
            .map((plan) => AdminSubscriptionPlanMapper.toPublicDto(plan));
    }
}

