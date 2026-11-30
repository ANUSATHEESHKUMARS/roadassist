import {
    BankVerificationHistoryEntry,
    BankVerificationStatus,
    MechanicBankAccount,
} from "../User/entities/MechanicBankAccount.js";

export interface UpsertMechanicBankPersistenceData {
    mechanicId: string;
    accountHolderName: string;
    bankName: string;
    encryptedAccountNumber: string;
    accountLast4: string;
    maskedAccountNumber: string;
    ifscCode: string;
    upiId?: string;
    status: BankVerificationStatus;
    historyEntry: BankVerificationHistoryEntry;
}

export interface UpdateBankReviewPersistenceData {
    bankAccountId: string;
    status: Extract<
        BankVerificationStatus,
        "approved" | "rejected" | "changes_requested"
    >;
    reviewedBy: string;
    reviewedAt: Date;
    rejectionReason?: string;
    clearRejectionReason?: boolean;
    historyEntry: BankVerificationHistoryEntry;
}

export interface AdminBankSubmissionsQuery {
    page: number;
    limit: number;
    status?: BankVerificationStatus;
    search?: string;
    matchedMechanicIds?: string[];
}

export interface PaginatedMechanicBankAccounts {
    items: MechanicBankAccount[];
    total: number;
    page: number;
    limit: number;
}

export interface IMechanicBankAccountRepository {
    findByMechanicId(mechanicId: string): Promise<MechanicBankAccount | null>;
    findById(bankAccountId: string): Promise<MechanicBankAccount | null>;
    upsertByMechanicId(
        data: UpsertMechanicBankPersistenceData
    ): Promise<MechanicBankAccount>;
    updateReviewDecision(
        data: UpdateBankReviewPersistenceData
    ): Promise<MechanicBankAccount | null>;
    findAdminSubmissions(
        query: AdminBankSubmissionsQuery
    ): Promise<PaginatedMechanicBankAccounts>;
}

