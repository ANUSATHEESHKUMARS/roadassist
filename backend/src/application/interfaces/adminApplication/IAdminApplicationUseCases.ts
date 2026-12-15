import type {
    AdminApplicationHistoryResponseDTO,
    AdminApplicationResponseDTO,
    AdminIdentityDocumentAccessResponseDTO,
    UploadAdminIdentityDocumentDTO,
    UploadAdminIdentityDocumentResponseDTO,
    WithdrawAdminApplicationResponseDTO,
} from "../../dtos/adminApplication/AdminApplicationDtos.ts";

export interface IUploadAdminIdentityDocumentUseCase {
    execute(
        input: UploadAdminIdentityDocumentDTO
    ): Promise<UploadAdminIdentityDocumentResponseDTO>;
}

export interface ISubmitAdminApplicationUseCase {
    execute(
        userId: string,
        rawInput: unknown
    ): Promise<AdminApplicationResponseDTO>;
}

export interface IGetMyAdminApplicationUseCase {
    execute(userId: string): Promise<AdminApplicationResponseDTO | null>;
}

export interface IGetAdminApplicationHistoryUseCase {
    execute(
        userId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<AdminApplicationHistoryResponseDTO>;
}

export interface IWithdrawAdminApplicationUseCase {
    execute(
        userId: string,
        applicationId: string
    ): Promise<WithdrawAdminApplicationResponseDTO>;
}

export interface IGetAdminIdentityDocumentAccessUseCase {
    execute(
        userId: string,
        documentId: string
    ): Promise<AdminIdentityDocumentAccessResponseDTO>;
}

