import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import type { AdminSubscriptionPlanResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { IGetAdminSubscriptionPlansUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";

export class GetAdminSubscriptionPlansUseCase
    implements IGetAdminSubscriptionPlansUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(): Promise<AdminSubscriptionPlanResponseDTO[]> {
        const plans = await this.planRepository.findAll();
        return AdminSubscriptionPlanMapper.sortDeterministic(plans).map(
            (plan) => AdminSubscriptionPlanMapper.toResponseDto(plan)
        );
    }
}

