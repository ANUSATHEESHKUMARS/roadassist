import type {
    AdminApplicationStatus,
    AdminIdentityDocumentType,
} from "@/types/adminApplication";

export const ADMIN_REJECTION_REASON_MIN_LENGTH = 10;
export const ADMIN_REJECTION_REASON_MAX_LENGTH = 500;
export const ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export function formatPaiseToInr(
    pricePaise: number,
    currency: string = "INR"
): string {
    const amount = pricePaise / 100;
    const isWhole = Number.isInteger(amount);
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency,
        minimumFractionDigits: isWhole ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(amount);
}

export const ALLOWED_IDENTITY_DOCUMENT_TYPES: ReadonlyArray<{
    value: AdminIdentityDocumentType;
    label: string;
}> = [
    { value: "driving_license", label: "Driving License" },
    { value: "voter_id", label: "Voter ID Card" },
    { value: "passport", label: "Passport" },
];

export const ADMIN_APPLICATION_STATUS_META: Record<
    AdminApplicationStatus,
    {
        label: string;
        badgeClassName: string;
        description: string;
    }
> = {
    pending: {
        label: "Pending",
        badgeClassName:
            "bg-amber-500/10 text-amber-400 border border-amber-500/20",
        description: "Your application is under review.",
    },
    approved: {
        label: "Approved",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
        description:
            "Your application has been approved. You are eligible to purchase an Admin subscription before the approval expires.",
    },
    rejected: {
        label: "Rejected",
        badgeClassName:
            "bg-destructive/10 text-destructive border border-destructive/20",
        description:
            "Your previous application was rejected. Review the feedback below and check when reapplication becomes eligible.",
    },
    withdrawn: {
        label: "Withdrawn",
        badgeClassName: "bg-muted text-muted-foreground border border-border",
        description: "You withdrew this application before review.",
    },
    expired: {
        label: "Expired",
        badgeClassName:
            "bg-orange-500/10 text-orange-400 border border-orange-500/20",
        description:
            "Your 30-day approval validity window has ended. Submit a new application to regain eligibility.",
    },
};

export function formatApplicationDate(rawDate: string | undefined): string {
    if (!rawDate) return "—";
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return "—";
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

export function formatApplicationDateTime(
    rawDate: string | undefined
): string {
    if (!rawDate) return "—";
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return "—";
    return parsed.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function formatDocumentTypeLabel(
    type: AdminIdentityDocumentType | string | undefined
): string {
    switch (type) {
        case "driving_license":
            return "Driving License";
        case "voter_id":
            return "Voter ID";
        case "passport":
            return "Passport";
        default:
            return "Identity Document";
    }
}

export function formatFileSizeBytes(bytes: number | undefined): string {
    if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
        return "—";
    }
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getApprovalRemainingValidityLabel(
    approvalExpiresAt: string | undefined,
    nowMs = Date.now()
): string | null {
    if (!approvalExpiresAt) return null;
    const expiresMs = new Date(approvalExpiresAt).getTime();
    if (Number.isNaN(expiresMs)) return null;
    const diffMs = expiresMs - nowMs;
    if (diffMs <= 0) return "Expired";
    const totalHours = Math.ceil(diffMs / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    if (days > 0) {
        return `${days} day${days === 1 ? "" : "s"} ${hours > 0 ? `${hours} hr${hours === 1 ? "" : "s"} ` : ""}remaining`;
    }
    return `${totalHours} hour${totalHours === 1 ? "" : "s"} remaining`;
}

export function validateRejectionReasonInput(rawReason: string): string | null {
    const trimmed = rawReason.trim();
    if (!trimmed) {
        return "A rejection reason is required.";
    }
    if (trimmed.length < ADMIN_REJECTION_REASON_MIN_LENGTH) {
        return `Rejection reason must be at least ${ADMIN_REJECTION_REASON_MIN_LENGTH} characters.`;
    }
    if (trimmed.length > ADMIN_REJECTION_REASON_MAX_LENGTH) {
        return `Rejection reason must not exceed ${ADMIN_REJECTION_REASON_MAX_LENGTH} characters.`;
    }
    return null;
}

export const ADMIN_ACTION_REASON_MIN_LENGTH = 5;
export const ADMIN_ACTION_REASON_MAX_LENGTH = 500;
export const PLAN_CODE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLAN_CODE_MIN_LENGTH = 2;
export const PLAN_CODE_MAX_LENGTH = 50;
export const PLAN_NAME_MIN_LENGTH = 2;
export const PLAN_NAME_MAX_LENGTH = 100;
export const PLAN_DESCRIPTION_MAX_LENGTH = 500;
export const PLAN_MAX_DURATION_DAYS = 36500;

export const ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META: Record<
    | "created"
    | "captured"
    | "failed"
    | "requires_reconciliation"
    | "expired"
    | "refunded",
    { label: string; badgeClassName: string }
> = {
    created: {
        label: "Pending Checkout",
        badgeClassName:
            "bg-amber-500/10 text-amber-400 border border-amber-500/20",
    },
    captured: {
        label: "Captured",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
    },
    failed: {
        label: "Failed",
        badgeClassName:
            "bg-destructive/10 text-destructive border border-destructive/20",
    },
    requires_reconciliation: {
        label: "Needs Reconciliation",
        badgeClassName:
            "bg-orange-500/10 text-orange-400 border border-orange-500/20",
    },
    expired: {
        label: "Expired",
        badgeClassName:
            "bg-muted text-muted-foreground border border-border",
    },
    refunded: {
        label: "Refunded",
        badgeClassName:
            "bg-sky-500/10 text-sky-400 border border-sky-500/20",
    },
};

export function formatRemainingDaysLabel(
    remainingDays: number | undefined | null
): string {
    if (
        remainingDays === undefined ||
        remainingDays === null ||
        !Number.isFinite(remainingDays)
    ) {
        return "—";
    }
    if (remainingDays <= 0) {
        return "Expired (0 days)";
    }
    return `${remainingDays} day${remainingDays === 1 ? "" : "s"} remaining`;
}

export function validateAdminSuspensionReasonInput(
    rawReason: string,
    mode: "suspend" | "restore"
): string | null {
    const label = mode === "suspend" ? "Suspension reason" : "Restoration reason";
    const trimmed = rawReason.trim();
    if (!trimmed) {
        return `${label} is required.`;
    }
    if (trimmed.length < ADMIN_ACTION_REASON_MIN_LENGTH) {
        return `${label} must be at least ${ADMIN_ACTION_REASON_MIN_LENGTH} characters.`;
    }
    if (trimmed.length > ADMIN_ACTION_REASON_MAX_LENGTH) {
        return `${label} must not exceed ${ADMIN_ACTION_REASON_MAX_LENGTH} characters.`;
    }
    return null;
}

export interface ParsedSubscriptionPlanForm {
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    durationDays: number;
}

export function validateSubscriptionPlanFormInput(input: {
    isEdit: boolean;
    code: string;
    name: string;
    description: string;
    priceRupees: string;
    durationDays: string;
}): {
    error: string | null;
    parsed: ParsedSubscriptionPlanForm | null;
} {
    const normalizedCode = input.code.trim().toLowerCase();
    if (!input.isEdit) {
        if (
            normalizedCode.length < PLAN_CODE_MIN_LENGTH ||
            normalizedCode.length > PLAN_CODE_MAX_LENGTH ||
            !PLAN_CODE_REGEX.test(normalizedCode)
        ) {
            return {
                error: `Plan code must be ${PLAN_CODE_MIN_LENGTH}-${PLAN_CODE_MAX_LENGTH} characters using lowercase letters, numbers, and single hyphens.`,
                parsed: null,
            };
        }
    }

    const trimmedName = input.name.trim();
    if (
        trimmedName.length < PLAN_NAME_MIN_LENGTH ||
        trimmedName.length > PLAN_NAME_MAX_LENGTH
    ) {
        return {
            error: `Plan name must be between ${PLAN_NAME_MIN_LENGTH} and ${PLAN_NAME_MAX_LENGTH} characters.`,
            parsed: null,
        };
    }

    const trimmedDescription = input.description.trim();
    if (trimmedDescription.length > PLAN_DESCRIPTION_MAX_LENGTH) {
        return {
            error: `Plan description must not exceed ${PLAN_DESCRIPTION_MAX_LENGTH} characters.`,
            parsed: null,
        };
    }

    const rupeesRaw = input.priceRupees.trim();
    const rupeesNum = Number(rupeesRaw);
    if (!rupeesRaw || !Number.isFinite(rupeesNum) || rupeesNum <= 0) {
        return {
            error: "Price (INR) must be greater than 0.",
            parsed: null,
        };
    }
    const pricePaise = Math.round(rupeesNum * 100);
    if (
        !Number.isSafeInteger(pricePaise) ||
        pricePaise <= 0 ||
        Math.abs(pricePaise - rupeesNum * 100) > 1e-6
    ) {
        return {
            error: "Price (INR) supports up to 2 decimal places (integer paise).",
            parsed: null,
        };
    }

    const durationRaw = input.durationDays.trim();
    const durationNum = Number(durationRaw);
    if (
        !durationRaw ||
        !Number.isSafeInteger(durationNum) ||
        durationNum < 1 ||
        durationNum > PLAN_MAX_DURATION_DAYS
    ) {
        return {
            error: `Duration days must be a whole number between 1 and ${PLAN_MAX_DURATION_DAYS}.`,
            parsed: null,
        };
    }

    return {
        error: null,
        parsed: {
            code: normalizedCode,
            name: trimmedName,
            ...(trimmedDescription ? { description: trimmedDescription } : {}),
            pricePaise,
            durationDays: durationNum,
        },
    };
}

