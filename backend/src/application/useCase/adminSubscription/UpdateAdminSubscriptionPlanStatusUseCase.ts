import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { AdminSubscriptionPlanResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { IUpdateAdminSubscriptionPlanStatusUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";
import {
    translatePlanDomainError,
    validatePlanId,
    validateUpdatePlanStatusInput,
} from "../../validators/AdminSubscriptionPlanValidator.js";

export class UpdateAdminSubscriptionPlanStatusUseCase
    implements IUpdateAdminSubscriptionPlanStatusUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(
        id: string,
        rawInput: unknown
    ): Promise<AdminSubscriptionPlanResponseDTO> {
        const planId = validatePlanId(id);
        const { isActive } = validateUpdatePlanStatusInput(rawInput);

        const existingPlan = await this.planRepository.findById(planId);
        if (!existingPlan) {
            throw new NotfoundError("Subscription plan not found");
        }

        try {
            existingPlan.setActiveStatus(isActive);
        } catch (error: unknown) {
            translatePlanDomainError(error);
        }

        const updatedPlan = await this.planRepository.updateStatus(
            planId,
            isActive
        );
        if (!updatedPlan) {
            throw new NotfoundError("Subscription plan not found");
        }

        return AdminSubscriptionPlanMapper.toResponseDto(updatedPlan);
    }
}

