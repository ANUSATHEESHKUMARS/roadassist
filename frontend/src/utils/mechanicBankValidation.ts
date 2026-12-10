import type {
    BankVerificationStatus,
    MechanicBankFormValues,
    MechanicBankValidationErrors,
    UpsertMechanicBankPayload,
} from "@/types/mechanic/mechanicBank";

const HOLDER_NAME_REGEX = /^[a-zA-Z\s.'-]{2,100}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export interface BankStatusDisplayMeta {
    label: string;
    mechanicMessage: string;
    badgeClassName: string;
    bannerClassName: string;
}

export const BANK_STATUS_META: Record<
    BankVerificationStatus,
    BankStatusDisplayMeta
> = {
    pending: {
        label: "Pending Review",
        mechanicMessage:
            "Your bank details have been submitted and are waiting for Admin review.",
        badgeClassName:
            "border-amber-500/30 bg-amber-500/15 text-amber-300",
        bannerClassName:
            "border-amber-500/30 bg-amber-500/10 text-amber-200",
    },
    approved: {
        label: "Approved",
        mechanicMessage:
            "Your bank details have been approved for future payout eligibility. Note: this reflects internal RoadAssist review rather than independent bank account verification.",
        badgeClassName:
            "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
        bannerClassName:
            "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
    },
    rejected: {
        label: "Rejected",
        mechanicMessage:
            "Your bank details were rejected. Please review the Admin's feedback and submit corrected details.",
        badgeClassName:
            "border-destructive/40 bg-destructive/15 text-red-300",
        bannerClassName:
            "border-destructive/40 bg-destructive/10 text-red-200",
    },
    changes_requested: {
        label: "Changes Requested",
        mechanicMessage:
            "Admin has requested corrections. Please update your bank details and resubmit for verification.",
        badgeClassName:
            "border-orange-500/30 bg-orange-500/15 text-orange-300",
        bannerClassName:
            "border-orange-500/30 bg-orange-500/10 text-orange-200",
    },
};

export function validateMechanicBankForm(
    values: MechanicBankFormValues
): {
    isValid: boolean;
    errors: MechanicBankValidationErrors;
    normalizedPayload: UpsertMechanicBankPayload;
} {
    const errors: MechanicBankValidationErrors = {};

    const accountHolderName = values.accountHolderName
        .trim()
        .replace(/\s+/g, " ");
    if (!HOLDER_NAME_REGEX.test(accountHolderName)) {
        errors.accountHolderName =
            "Enter 2 to 100 valid characters (letters, spaces, dots, hyphens, or apostrophes).";
    }

    const bankName = values.bankName.trim().replace(/\s+/g, " ");
    if (bankName.length < 2 || bankName.length > 100) {
        errors.bankName = "Bank name must be between 2 and 100 characters.";
    }

    const accountNumber = values.accountNumber.replace(/\s+/g, "");
    if (!ACCOUNT_NUMBER_REGEX.test(accountNumber)) {
        errors.accountNumber =
            "Account number must contain 9 to 18 numeric digits.";
    }

    const confirmAccountNumber = values.confirmAccountNumber.replace(/\s+/g, "");
    if (!confirmAccountNumber) {
        errors.confirmAccountNumber = "Please re-enter your account number.";
    } else if (confirmAccountNumber !== accountNumber) {
        errors.confirmAccountNumber =
            "Account number and confirmation account number do not match.";
    }

    const ifscCode = values.ifscCode.trim().toUpperCase();
    if (!IFSC_REGEX.test(ifscCode)) {
        errors.ifscCode =
            "Enter a valid 11-character IFSC code (e.g., SBIN0001234).";
    }

    const upiTrimmed = values.upiId.trim();
    if (upiTrimmed.length > 0 && !UPI_REGEX.test(upiTrimmed)) {
        errors.upiId = "Enter a valid UPI handle (e.g., mechanic@oksbi).";
    }

    const normalizedPayload: UpsertMechanicBankPayload = {
        accountHolderName,
        bankName,
        accountNumber,
        ifscCode,
        ...(upiTrimmed.length > 0 ? { upiId: upiTrimmed } : {}),
    };

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
        normalizedPayload,
    };
}

export function validateAdminBankReason(
    reason: string,
    actionLabel: "reject" | "request corrections"
): string | null {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
        return `Please provide at least 5 characters explaining why you want to ${actionLabel}.`;
    }
    if (trimmed.length > 500) {
        return "Reason cannot exceed 500 characters.";
    }
    return null;
}

export function formatBankDateTime(isoValue?: string): string {
    if (!isoValue) return "—";
    const parsed = new Date(isoValue);
    if (Number.isNaN(parsed.getTime())) return "—";
    return parsed.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

