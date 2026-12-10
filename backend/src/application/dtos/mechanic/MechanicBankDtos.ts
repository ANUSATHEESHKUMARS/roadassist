import type { BankVerificationStatus } from "../../../domain/User/entities/MechanicBankAccount.js";

export interface UpsertMechanicBankDetailsDto {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    confirmAccountNumber?: string;
    ifscCode: string;
    upiId?: string;
}

export interface ValidatedMechanicBankInput {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
}

export interface BankVerificationHistoryItemDto {
    mechanicId: string;
    adminId?: string;
    previousStatus: BankVerificationStatus | null;
    newStatus: BankVerificationStatus;
    reason?: string;
    timestamp: string;
}

export interface SafeMechanicBankAccountDto {
    id: string;
    mechanicId: string;
    accountHolderName: string;
    bankName: string;
    maskedAccountNumber: string;
    accountLast4: string;
    ifscCode: string;
    upiId?: string;
    status: BankVerificationStatus;
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    verificationNotice: string;
    verificationHistory: BankVerificationHistoryItemDto[];
    createdAt?: string;
    updatedAt?: string;
}

export interface AdminBankListQueryDto {
    page?: number;
    limit?: number;
    status?: BankVerificationStatus;
    search?: string;
}

export interface AdminBankSubmissionListItemDto {
    id: string;
    mechanicId: string;
    mechanicName: string;
    mechanicEmail: string;
    accountHolderName: string;
    bankName: string;
    maskedAccountNumber: string;
    accountLast4: string;
    ifscCode: string;
    upiId?: string;
    status: BankVerificationStatus;
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface AdminBankSubmissionDetailDto
    extends AdminBankSubmissionListItemDto {
    verificationNotice: string;
    verificationHistory: BankVerificationHistoryItemDto[];
}

export interface PaginatedAdminBankSubmissionsDto {
    items: AdminBankSubmissionListItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface AdminBankDecisionReasonDto {
    reason: string;
}

export interface AdminBankApproveDto {
    note?: string;
}
