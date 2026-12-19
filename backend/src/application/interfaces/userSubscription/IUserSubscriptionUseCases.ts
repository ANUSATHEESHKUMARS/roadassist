import type {
    CheckUserSubscriptionPaymentStatusDTO,
    CreateUserSubscriptionPlanDTO,
    ScheduledBookingEligibilityDTO,
    SuperAdminUserSubscribersResponseDTO,
    SuperAdminUserSubscriptionPaymentsResponseDTO,
    UpdateUserSubscriptionPlanDTO,
    UserSubscriptionOrderResponseDTO,
    UserSubscriptionPaymentDTO,
    UserSubscriptionPaymentVerificationResultDTO,
    UserSubscriptionPlanDTO,
    UserSubscriptionStatusResponseDTO,
    VerifyUserSubscriptionPaymentDTO,
} from "../../dtos/userSubscription/UserSubscriptionDtos.js";
import type {
    UserSubscriptionPaymentStatus,
    UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";

export interface ICreateUserSubscriptionPlanUseCase {
    execute(
        actorId: string,
        dto: CreateUserSubscriptionPlanDTO
    ): Promise<UserSubscriptionPlanDTO>;
}

export interface IGetUserSubscriptionPlansUseCase {
    execute(): Promise<UserSubscriptionPlanDTO[]>;
}

export interface IGetActiveUserSubscriptionPlansUseCase {
    execute(): Promise<UserSubscriptionPlanDTO[]>;
}

export interface IUpdateUserSubscriptionPlanUseCase {
    execute(
        planId: string,
        dto: UpdateUserSubscriptionPlanDetailsInput
    ): Promise<UserSubscriptionPlanDTO>;
}

export type UpdateUserSubscriptionPlanDetailsInput =
    UpdateUserSubscriptionPlanDTO;

export interface IUpdateUserSubscriptionPlanStatusUseCase {
    execute(planId: string, isActive: boolean): Promise<UserSubscriptionPlanDTO>;
}

export interface IGetMyUserSubscriptionUseCase {
    execute(userId: string): Promise<UserSubscriptionStatusResponseDTO>;
}

export interface IGetUserSubscriptionHistoryUseCase {
    execute(
        userId: string,
        page?: number,
        limit?: number
    ): Promise<{
        items: UserSubscriptionPaymentDTO[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    }>;
}

export interface ICreateUserSubscriptionOrderUseCase {
    execute(
        userId: string,
        planId: string
    ): Promise<UserSubscriptionOrderResponseDTO>;
}

export interface IVerifyUserSubscriptionPaymentUseCase {
    execute(
        userId: string,
        dto: VerifyUserSubscriptionPaymentDTO
    ): Promise<UserSubscriptionPaymentVerificationResultDTO>;
}

export interface IRecoverUserSubscriptionPaymentUseCase {
    execute(
        userId: string,
        dto: CheckUserSubscriptionPaymentStatusDTO
    ): Promise<UserSubscriptionPaymentVerificationResultDTO>;
}

export interface ICheckScheduledBookingEligibilityUseCase {
    execute(userId: string): Promise<ScheduledBookingEligibilityDTO>;
}

export interface IGetSuperAdminUserSubscribersUseCase {
    execute(query: {
        page?: number | undefined;
        limit?: number | undefined;
        status?: "all" | "active" | "expired" | undefined;
        search?: string | undefined;
    }): Promise<SuperAdminUserSubscribersResponseDTO>;
}

export interface IGetSuperAdminUserSubscriptionPaymentsUseCase {
    execute(query: {
        page?: number | undefined;
        limit?: number | undefined;
        status?: UserSubscriptionPaymentStatus | undefined;
        purchaseType?: UserSubscriptionPurchaseType | undefined;
        planId?: string | undefined;
        search?: string | undefined;
    }): Promise<SuperAdminUserSubscriptionPaymentsResponseDTO>;
}

