import type {
    SuperAdminApplicationDetailDTO,
    SuperAdminApplicationDocumentAccessDTO,
    SuperAdminApplicationHistoryResponseDTO,
    SuperAdminApplicationListResponseDTO,
    SuperAdminApplicationReviewResultDTO,
    SuperAdminApplicationStatsDTO,
    SuperAdminIdentityVerificationResultDTO,
    SuperAdminRescanDocumentResultDTO,
} from "../../dtos/adminApplication/SuperAdminApplicationDtos.ts";

export interface IGetSuperAdminApplicationsUseCase {
    execute(
        rawActorUserId: string,
        rawQuery: unknown
    ): Promise<SuperAdminApplicationListResponseDTO>;
}

export interface IGetSuperAdminApplicationStatsUseCase {
    execute(rawActorUserId: string): Promise<SuperAdminApplicationStatsDTO>;
}

export interface IGetSuperAdminApplicationDetailsUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminApplicationDetailDTO>;
}

export interface IGetSuperAdminApplicationHistoryUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<SuperAdminApplicationHistoryResponseDTO>;
}

export interface IGetSuperAdminApplicationDocumentAccessUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminApplicationDocumentAccessDTO>;
}

export interface IApproveAdminApplicationUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminApplicationReviewResultDTO>;
}

export interface IRejectAdminApplicationUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawBody: unknown
    ): Promise<SuperAdminApplicationReviewResultDTO>;
}

export interface IVerifyAdminApplicationIdentityUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawBody: unknown
    ): Promise<SuperAdminIdentityVerificationResultDTO>;
}

export interface IRescanAdminApplicationDocumentUseCase {
    execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminRescanDocumentResultDTO>;
}

