import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { AdminSubscriptionPlanResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { IGetAdminSubscriptionPlanByIdUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";
import { validatePlanId } from "../../validators/AdminSubscriptionPlanValidator.js";

export class GetAdminSubscriptionPlanByIdUseCase
    implements IGetAdminSubscriptionPlanByIdUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(id: string): Promise<AdminSubscriptionPlanResponseDTO> {
        const planId = validatePlanId(id);

        const plan = await this.planRepository.findById(planId);
        if (!plan) {
            throw new NotfoundError("Subscription plan not found");
        }

        return AdminSubscriptionPlanMapper.toResponseDto(plan);
    }
}

