import type {
    AdminSubscriptionPlanResponseDTO,
    PublicAdminSubscriptionPlanDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";

export interface ICreateAdminSubscriptionPlanUseCase {
    execute(
        rawInput: unknown,
        createdBy: string
    ): Promise<AdminSubscriptionPlanResponseDTO>;
}

export interface IUpdateAdminSubscriptionPlanUseCase {
    execute(
        id: string,
        rawInput: unknown
    ): Promise<AdminSubscriptionPlanResponseDTO>;
}

export interface IUpdateAdminSubscriptionPlanStatusUseCase {
    execute(
        id: string,
        rawInput: unknown
    ): Promise<AdminSubscriptionPlanResponseDTO>;
}

export interface IGetAdminSubscriptionPlansUseCase {
    execute(): Promise<AdminSubscriptionPlanResponseDTO[]>;
}

export interface IGetAdminSubscriptionPlanByIdUseCase {
    execute(id: string): Promise<AdminSubscriptionPlanResponseDTO>;
}

export interface IGetActiveAdminSubscriptionPlansUseCase {
    execute(): Promise<PublicAdminSubscriptionPlanDTO[]>;
}

