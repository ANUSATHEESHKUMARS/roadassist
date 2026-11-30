export type BankVerificationStatus =
    | "pending"
    | "approved"
    | "rejected"
    | "changes_requested";

export interface BankVerificationHistoryEntry {
    mechanicId: string;
    adminId?: string;
    previousStatus: BankVerificationStatus | null;
    newStatus: BankVerificationStatus;
    reason?: string;
    timestamp: Date;
}

export interface MechanicBankAccountProps {
    id?: string;
    mechanicId: string;
    accountHolderName: string;
    bankName: string;
    encryptedAccountNumber: string;
    accountLast4: string;
    maskedAccountNumber: string;
    ifscCode: string;
    upiId?: string;
    status: BankVerificationStatus;
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    verificationHistory: BankVerificationHistoryEntry[];
    createdAt?: Date;
    updatedAt?: Date;
}

export class MechanicBankAccount {
    constructor(private readonly props: MechanicBankAccountProps) {}

    get id(): string | undefined {
        return this.props.id;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get accountHolderName(): string {
        return this.props.accountHolderName;
    }

    get bankName(): string {
        return this.props.bankName;
    }

    get encryptedAccountNumber(): string {
        return this.props.encryptedAccountNumber;
    }

    get accountLast4(): string {
        return this.props.accountLast4;
    }

    get maskedAccountNumber(): string {
        return this.props.maskedAccountNumber;
    }

    get ifscCode(): string {
        return this.props.ifscCode;
    }

    get upiId(): string | undefined {
        return this.props.upiId;
    }

    get status(): BankVerificationStatus {
        return this.props.status;
    }

    get rejectionReason(): string | undefined {
        return this.props.rejectionReason;
    }

    get reviewedBy(): string | undefined {
        return this.props.reviewedBy;
    }

    get reviewedAt(): Date | undefined {
        return this.props.reviewedAt;
    }

    get verificationHistory(): BankVerificationHistoryEntry[] {
        return this.props.verificationHistory;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    /**
     * Checks whether this bank account is currently marked as approved
     * by internal RoadAssist admin review (ready for future payout onboarding).
     */
    isApproved(): boolean {
        return this.props.status === "approved";
    }
}

