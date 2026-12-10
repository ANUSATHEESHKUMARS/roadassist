import type {
    BankVerificationHistoryItem,
    BankVerificationStatus,
} from "../mechanic/mechanicBank";

export interface AdminBankSubmissionListItem {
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

export interface AdminBankSubmissionDetail
    extends AdminBankSubmissionListItem {
    verificationNotice: string;
    verificationHistory: BankVerificationHistoryItem[];
}

export interface PaginatedAdminBankSubmissions {
    items: AdminBankSubmissionListItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface AdminBankSubmissionsQuery {
    page?: number;
    limit?: number;
    status?: BankVerificationStatus | "all";
    search?: string;
}

export interface AdminBankVerificationCounts {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
    changes_requested: number;
}

