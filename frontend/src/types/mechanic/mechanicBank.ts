export type BankVerificationStatus =
    | "pending"
    | "approved"
    | "rejected"
    | "changes_requested";

export interface BankVerificationHistoryItem {
    mechanicId: string;
    adminId?: string;
    previousStatus: BankVerificationStatus | null;
    newStatus: BankVerificationStatus;
    reason?: string;
    timestamp: string;
}

export interface SafeMechanicBankAccount {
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
    verificationHistory: BankVerificationHistoryItem[];
    createdAt?: string;
    updatedAt?: string;
}

export interface UpsertMechanicBankPayload {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
}

export interface MechanicBankFormValues {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    upiId: string;
}

export interface MechanicBankValidationErrors {
    accountHolderName?: string;
    bankName?: string;
    accountNumber?: string;
    confirmAccountNumber?: string;
    ifscCode?: string;
    upiId?: string;
}

