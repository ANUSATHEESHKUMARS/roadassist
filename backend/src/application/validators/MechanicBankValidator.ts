import type { BankVerificationStatus } from "../../domain/User/entities/MechanicBankAccount.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import type {
    UpsertMechanicBankDetailsDto,
    ValidatedMechanicBankInput,
} from "../dtos/mechanic/MechanicBankDtos.js";

const HOLDER_NAME_REGEX = /^[a-zA-Z\s.'-]{2,100}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

const VALID_BANK_STATUSES: ReadonlySet<BankVerificationStatus> = new Set([
    "pending",
    "approved",
    "rejected",
    "changes_requested",
]);

export function validateAndNormalizeMechanicBankInput(
    input: Partial<UpsertMechanicBankDetailsDto>
): ValidatedMechanicBankInput {
    const accountHolderName =
        typeof input.accountHolderName === "string"
            ? input.accountHolderName.trim().replace(/\s+/g, " ")
            : "";
    if (!HOLDER_NAME_REGEX.test(accountHolderName)) {
        throw new BadRequest(
            "Account holder name must be 2 to 100 valid characters (letters, spaces, dots, hyphens, or apostrophes)"
        );
    }

    const bankName =
        typeof input.bankName === "string"
            ? input.bankName.trim().replace(/\s+/g, " ")
            : "";
    if (bankName.length < 2 || bankName.length > 100) {
        throw new BadRequest("Bank name must be between 2 and 100 characters");
    }

    const accountNumber =
        typeof input.accountNumber === "string"
            ? input.accountNumber.replace(/\s+/g, "")
            : "";
    if (!ACCOUNT_NUMBER_REGEX.test(accountNumber)) {
        throw new BadRequest(
            "Account number must contain 9 to 18 numeric digits"
        );
    }

    if (typeof input.confirmAccountNumber === "string") {
        const confirmNormalized = input.confirmAccountNumber.replace(/\s+/g, "");
        if (confirmNormalized !== accountNumber) {
            throw new BadRequest(
                "Account number and confirmation account number do not match"
            );
        }
    }

    const ifscCode =
        typeof input.ifscCode === "string"
            ? input.ifscCode.trim().toUpperCase()
            : "";
    if (!IFSC_REGEX.test(ifscCode)) {
        throw new BadRequest(
            "IFSC code must match the standard 11-character format (e.g., SBIN0001234)"
        );
    }

    const rawUpi =
        typeof input.upiId === "string" ? input.upiId.trim() : "";
    let upiId: string | undefined;
    if (rawUpi.length > 0) {
        if (!UPI_REGEX.test(rawUpi)) {
            throw new BadRequest(
                "UPI ID must be a valid handle (e.g., name@bank)"
            );
        }
        upiId = rawUpi;
    }

    return {
        accountHolderName,
        bankName,
        accountNumber,
        ifscCode,
        ...(upiId !== undefined ? { upiId } : {}),
    };
}

export function validateAdminDecisionReason(
    reason: unknown,
    actionLabel: string
): string {
    const normalized = typeof reason === "string" ? reason.trim() : "";
    if (normalized.length < 5) {
        throw new BadRequest(
            `A clear reason (at least 5 characters) is required to ${actionLabel} bank details`
        );
    }
    if (normalized.length > 500) {
        throw new BadRequest("Reason cannot exceed 500 characters");
    }
    return normalized;
}

export function normalizeBankStatusFilter(
    status: unknown
): BankVerificationStatus | undefined {
    if (typeof status !== "string" || status.trim() === "" || status === "all") {
        return undefined;
    }
    const trimmed = status.trim() as BankVerificationStatus;
    if (!VALID_BANK_STATUSES.has(trimmed)) {
        throw new BadRequest("Invalid bank verification status filter");
    }
    return trimmed;
}

