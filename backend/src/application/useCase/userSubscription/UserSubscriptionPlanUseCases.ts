import type { IUserSubscriptionPlanRepository } from "../../../domain/repositories/IUserSubscriptionPlanRepository.js";
import { UserSubscriptionPlan } from "../../../domain/userSubscription/UserSubscriptionPlan.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import type {
    CreateUserSubscriptionPlanDTO,
    UpdateUserSubscriptionPlanDTO,
    UserSubscriptionPlanDTO,
} from "../../dtos/userSubscription/UserSubscriptionDtos.js";
import type {
    ICreateUserSubscriptionPlanUseCase,
    IGetActiveUserSubscriptionPlansUseCase,
    IGetUserSubscriptionPlansUseCase,
    IUpdateUserSubscriptionPlanStatusUseCase,
    IUpdateUserSubscriptionPlanUseCase,
} from "../../interfaces/userSubscription/IUserSubscriptionUseCases.js";
import { UserSubscriptionMapper } from "../../mappers/UserSubscriptionMapper.js";

export class CreateUserSubscriptionPlanUseCase
    implements ICreateUserSubscriptionPlanUseCase
{
    constructor(
        private readonly planRepository: IUserSubscriptionPlanRepository
    ) {}

    async execute(
        actorId: string,
        dto: CreateUserSubscriptionPlanDTO
    ): Promise<UserSubscriptionPlanDTO> {
        const plan = new UserSubscriptionPlan({
            code: dto.code,
            name: dto.name,
            description: dto.description,
            pricePaise: dto.pricePaise,
            currency: dto.currency ?? "INR",
            durationDays: dto.durationDays,
            isActive: dto.isActive ?? true,
            createdBy: actorId,
        });

        const existing = await this.planRepository.findByCode(plan.code);
        if (existing) {
            throw new ResourceConflictError(
                `Subscription plan code '${plan.code}' already exists`,
                "PLAN_CODE_ALREADY_EXISTS"
            );
        }

        const created = await this.planRepository.create(plan);
        return UserSubscriptionMapper.toPlanDTO(created);
    }
}

export class GetUserSubscriptionPlansUseCase
    implements IGetUserSubscriptionPlansUseCase
{
    constructor(
        private readonly planRepository: IUserSubscriptionPlanRepository
    ) {}

    async execute(): Promise<UserSubscriptionPlanDTO[]> {
        const plans = await this.planRepository.findAll();
        return plans.map(UserSubscriptionMapper.toPlanDTO);
    }
}

export class GetActiveUserSubscriptionPlansUseCase
    implements IGetActiveUserSubscriptionPlansUseCase
{
    constructor(
        private readonly planRepository: IUserSubscriptionPlanRepository
    ) {}

    async execute(): Promise<UserSubscriptionPlanDTO[]> {
        const plans = await this.planRepository.findActive();
        return plans.map(UserSubscriptionMapper.toPlanDTO);
    }
}

export class UpdateUserSubscriptionPlanUseCase
    implements IUpdateUserSubscriptionPlanUseCase
{
    constructor(
        private readonly planRepository: IUserSubscriptionPlanRepository
    ) {}

    async execute(
        planId: string,
        dto: UpdateUserSubscriptionPlanDTO
    ): Promise<UserSubscriptionPlanDTO> {
        const existing = await this.planRepository.findById(planId);
        if (!existing) {
            throw new NotfoundError(
                "User subscription plan not found",
                "PLAN_NOT_FOUND"
            );
        }

        if (
            dto.name === undefined &&
            dto.description === undefined &&
            !dto.clearDescription &&
            dto.pricePaise === undefined &&
            dto.durationDays === undefined
        ) {
            throw new BadRequest(
                "At least one field (name, description, pricePaise, or durationDays) must be provided",
                "EMPTY_PLAN_UPDATE"
            );
        }

        existing.updateDetails({
            name: dto.name,
            description: dto.description,
            clearDescription: dto.clearDescription,
            pricePaise: dto.pricePaise,
            durationDays: dto.durationDays,
        });

        const updated = await this.planRepository.updateDetails(planId, {
            ...(dto.name !== undefined ? { name: existing.name } : {}),
            ...(dto.clearDescription
                ? { clearDescription: true }
                : dto.description !== undefined
                  ? { description: existing.description }
                  : {}),
            ...(dto.pricePaise !== undefined
                ? { pricePaise: existing.pricePaise }
                : {}),
            ...(dto.durationDays !== undefined
                ? { durationDays: existing.durationDays }
                : {}),
        });

        if (!updated) {
            throw new NotfoundError(
                "User subscription plan not found",
                "PLAN_NOT_FOUND"
            );
        }

        return UserSubscriptionMapper.toPlanDTO(updated);
    }
}

export class UpdateUserSubscriptionPlanStatusUseCase
    implements IUpdateUserSubscriptionPlanStatusUseCase
{
    constructor(
        private readonly planRepository: IUserSubscriptionPlanRepository
    ) {}

    async execute(
        planId: string,
        isActive: boolean
    ): Promise<UserSubscriptionPlanDTO> {
        if (typeof isActive !== "boolean") {
            throw new BadRequest(
                "isActive must be a boolean",
                "INVALID_PLAN_STATUS"
            );
        }

        const updated = await this.planRepository.updateStatus(
            planId,
            isActive
        );
        if (!updated) {
            throw new NotfoundError(
                "User subscription plan not found",
                "PLAN_NOT_FOUND"
            );
        }

        return UserSubscriptionMapper.toPlanDTO(updated);
    }
}

