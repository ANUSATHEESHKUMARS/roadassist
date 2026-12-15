import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { AdminSubscriptionPlanResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { IUpdateAdminSubscriptionPlanUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";
import {
    translatePlanDomainError,
    validatePlanId,
    validateUpdatePlanInput,
} from "../../validators/AdminSubscriptionPlanValidator.js";

export class UpdateAdminSubscriptionPlanUseCase
    implements IUpdateAdminSubscriptionPlanUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(
        id: string,
        rawInput: unknown
    ): Promise<AdminSubscriptionPlanResponseDTO> {
        const planId = validatePlanId(id);
        const dto = validateUpdatePlanInput(rawInput);

        const existingPlan = await this.planRepository.findById(planId);
        if (!existingPlan) {
            throw new NotfoundError("Subscription plan not found");
        }

        try {
            existingPlan.updateDetails({
                ...(dto.name !== undefined ? { name: dto.name } : {}),
                ...(dto.description !== undefined
                    ? { description: dto.description }
                    : {}),
                ...(dto.clearDescription === true
                    ? { clearDescription: true }
                    : {}),
                ...(dto.pricePaise !== undefined
                    ? { pricePaise: dto.pricePaise }
                    : {}),
                ...(dto.durationDays !== undefined
                    ? { durationDays: dto.durationDays }
                    : {}),
            });
        } catch (error: unknown) {
            translatePlanDomainError(error);
        }

        const updatedPlan = await this.planRepository.updateDetails(planId, {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.description !== undefined
                ? { description: dto.description }
                : {}),
            ...(dto.clearDescription === true ? { clearDescription: true } : {}),
            ...(dto.pricePaise !== undefined
                ? { pricePaise: dto.pricePaise }
                : {}),
            ...(dto.durationDays !== undefined
                ? { durationDays: dto.durationDays }
                : {}),
        });

        if (!updatedPlan) {
            throw new NotfoundError("Subscription plan not found");
        }

        return AdminSubscriptionPlanMapper.toResponseDto(updatedPlan);
    }
}

