import type {
    BankVerificationHistoryEntry,
    MechanicBankAccount,
} from "../../domain/User/entities/MechanicBankAccount.js";
import type { User } from "../../domain/User/entities/User.js";
import type {
    AdminBankSubmissionDetailDto,
    AdminBankSubmissionListItemDto,
    BankVerificationHistoryItemDto,
    SafeMechanicBankAccountDto,
} from "../dtos/mechanic/MechanicBankDtos.js";

export const BANK_VERIFICATION_NOTICE =
    "Internal RoadAssist review validates format and submission consistency only; live bank account ownership is not verified until payout onboarding.";

function mapHistoryEntry(
    entry: BankVerificationHistoryEntry
): BankVerificationHistoryItemDto {
    return {
        mechanicId: entry.mechanicId,
        previousStatus: entry.previousStatus,
        newStatus: entry.newStatus,
        timestamp: entry.timestamp.toISOString(),
        ...(entry.adminId !== undefined ? { adminId: entry.adminId } : {}),
        ...(entry.reason !== undefined ? { reason: entry.reason } : {}),
    };
}

export class MechanicBankAccountMapper {
    static toHistoryDtos(
        entries: BankVerificationHistoryEntry[]
    ): BankVerificationHistoryItemDto[] {
        return [...entries]
            .reverse()
            .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
            .map(mapHistoryEntry);
    }

    static toSafeMechanicDto(
        account: MechanicBankAccount
    ): SafeMechanicBankAccountDto {
        return {
            id: account.id ?? "",
            mechanicId: account.mechanicId,
            accountHolderName: account.accountHolderName,
            bankName: account.bankName,
            maskedAccountNumber: account.maskedAccountNumber,
            accountLast4: account.accountLast4,
            ifscCode: account.ifscCode,
            status: account.status,
            verificationNotice: BANK_VERIFICATION_NOTICE,
            verificationHistory: MechanicBankAccountMapper.toHistoryDtos(
                account.verificationHistory
            ),
            ...(account.upiId !== undefined ? { upiId: account.upiId } : {}),
            ...(account.rejectionReason !== undefined
                ? { rejectionReason: account.rejectionReason }
                : {}),
            ...(account.reviewedBy !== undefined
                ? { reviewedBy: account.reviewedBy }
                : {}),
            ...(account.reviewedAt !== undefined
                ? { reviewedAt: account.reviewedAt.toISOString() }
                : {}),
            ...(account.createdAt !== undefined
                ? { createdAt: account.createdAt.toISOString() }
                : {}),
            ...(account.updatedAt !== undefined
                ? { updatedAt: account.updatedAt.toISOString() }
                : {}),
        };
    }

    static toAdminListItemDto(
        account: MechanicBankAccount,
        mechanic?: User | null
    ): AdminBankSubmissionListItemDto {
        return {
            id: account.id ?? "",
            mechanicId: account.mechanicId,
            mechanicName: mechanic?.fullName ?? "Unknown Mechanic",
            mechanicEmail: mechanic?.email ?? "",
            accountHolderName: account.accountHolderName,
            bankName: account.bankName,
            maskedAccountNumber: account.maskedAccountNumber,
            accountLast4: account.accountLast4,
            ifscCode: account.ifscCode,
            status: account.status,
            ...(account.upiId !== undefined ? { upiId: account.upiId } : {}),
            ...(account.rejectionReason !== undefined
                ? { rejectionReason: account.rejectionReason }
                : {}),
            ...(account.reviewedBy !== undefined
                ? { reviewedBy: account.reviewedBy }
                : {}),
            ...(account.reviewedAt !== undefined
                ? { reviewedAt: account.reviewedAt.toISOString() }
                : {}),
            ...(account.createdAt !== undefined
                ? { createdAt: account.createdAt.toISOString() }
                : {}),
            ...(account.updatedAt !== undefined
                ? { updatedAt: account.updatedAt.toISOString() }
                : {}),
        };
    }

    static toAdminDetailDto(
        account: MechanicBankAccount,
        mechanic?: User | null
    ): AdminBankSubmissionDetailDto {
        return {
            ...MechanicBankAccountMapper.toAdminListItemDto(account, mechanic),
            verificationNotice: BANK_VERIFICATION_NOTICE,
            verificationHistory: MechanicBankAccountMapper.toHistoryDtos(
                account.verificationHistory
            ),
        };
    }
}
