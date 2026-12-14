import type {
    AdminSubscriptionOrderResponseDTO,
    AdminSubscriptionPaymentHistoryResponseDTO,
    CreateAdminSubscriptionOrderInputDTO,
    MyAdminSubscriptionStatusResponseDTO,
    RecoverAdminSubscriptionPaymentInputDTO,
    RecoverAdminSubscriptionPaymentResponseDTO,
    VerifyAdminSubscriptionPaymentInputDTO,
    VerifyAdminSubscriptionPaymentResponseDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";

export interface IGetMyAdminSubscriptionUseCase {
    execute(userId: string): Promise<MyAdminSubscriptionStatusResponseDTO>;
}

export interface IGetAdminSubscriptionPaymentsUseCase {
    execute(
        userId: string,
        rawPage: unknown,
        rawLimit: unknown
    ): Promise<AdminSubscriptionPaymentHistoryResponseDTO>;
}

export interface ICreateAdminSubscriptionOrderUseCase {
    execute(
        userId: string,
        input: CreateAdminSubscriptionOrderInputDTO
    ): Promise<AdminSubscriptionOrderResponseDTO>;
}

export interface ICreateAdminSubscriptionRenewalOrderUseCase {
    execute(
        userId: string,
        input: CreateAdminSubscriptionOrderInputDTO
    ): Promise<AdminSubscriptionOrderResponseDTO>;
}

export interface IVerifyAdminSubscriptionPaymentUseCase {
    execute(
        userId: string,
        input: VerifyAdminSubscriptionPaymentInputDTO
    ): Promise<VerifyAdminSubscriptionPaymentResponseDTO>;
}

export interface IRecoverAdminSubscriptionPaymentUseCase {
    execute(
        userId: string,
        input?: RecoverAdminSubscriptionPaymentInputDTO
    ): Promise<RecoverAdminSubscriptionPaymentResponseDTO>;
}

