import { AdminSubscriptionPlan } from "../../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { AdminSubscriptionPlanResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";
import type { ICreateAdminSubscriptionPlanUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { AdminSubscriptionPlanMapper } from "../../mappers/AdminSubscriptionPlanMapper.js";
import {
    buildPlanConflictError,
    translatePlanDomainError,
    validateCreatePlanInput,
} from "../../validators/AdminSubscriptionPlanValidator.js";

export class CreateAdminSubscriptionPlanUseCase
    implements ICreateAdminSubscriptionPlanUseCase
{
    constructor(
        private readonly planRepository: IAdminSubscriptionPlanRepository
    ) {}

    async execute(
        rawInput: unknown,
        createdBy: string
    ): Promise<AdminSubscriptionPlanResponseDTO> {
        const normalizedCreatorId = createdBy?.trim();
        if (!normalizedCreatorId) {
            throw new UnauthorizedError("Authenticated Super Admin ID required");
        }

        const dto = validateCreatePlanInput(rawInput);

        const existingPlan = await this.planRepository.findByCode(dto.code);
        if (existingPlan) {
            throw buildPlanConflictError(
                `Subscription plan code '${dto.code}' already exists`
            );
        }

        let planEntity: AdminSubscriptionPlan;
        try {
            planEntity = new AdminSubscriptionPlan({
                code: dto.code,
                name: dto.name,
                ...(dto.description !== undefined
                    ? { description: dto.description }
                    : {}),
                pricePaise: dto.pricePaise,
                currency: "INR",
                durationDays: dto.durationDays,
                isActive: dto.isActive ?? true,
                createdBy: normalizedCreatorId,
            });
        } catch (error: unknown) {
            translatePlanDomainError(error);
        }

        const created = await this.planRepository.create(planEntity);
        return AdminSubscriptionPlanMapper.toResponseDto(created);
    }
}

