import type {
    AdminBankListQueryDto,
    AdminBankSubmissionDetailDto,
    BankVerificationHistoryItemDto,
    PaginatedAdminBankSubmissionsDto,
    SafeMechanicBankAccountDto,
    UpsertMechanicBankDetailsDto,
} from "../../dtos/mechanic/MechanicBankDtos.js";

export interface IGetMyMechanicBankDetailsUseCase {
    execute(mechanicId: string): Promise<SafeMechanicBankAccountDto | null>;
}

export interface IUpsertMechanicBankDetailsUseCase {
    execute(
        mechanicId: string,
        input: Partial<UpsertMechanicBankDetailsDto>
    ): Promise<SafeMechanicBankAccountDto>;
}

export interface IGetAdminBankSubmissionsUseCase {
    execute(
        query: AdminBankListQueryDto
    ): Promise<PaginatedAdminBankSubmissionsDto>;
}

export interface IGetAdminBankSubmissionDetailsUseCase {
    execute(bankAccountId: string): Promise<AdminBankSubmissionDetailDto>;
}

export interface IApproveMechanicBankDetailsUseCase {
    execute(
        bankAccountId: string,
        adminId: string,
        note?: string
    ): Promise<AdminBankSubmissionDetailDto>;
}

export interface IRejectMechanicBankDetailsUseCase {
    execute(
        bankAccountId: string,
        adminId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetailDto>;
}

export interface IRequestMechanicBankCorrectionsUseCase {
    execute(
        bankAccountId: string,
        adminId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetailDto>;
}

export interface IGetMechanicBankVerificationHistoryUseCase {
    execute(bankAccountId: string): Promise<BankVerificationHistoryItemDto[]>;
}

