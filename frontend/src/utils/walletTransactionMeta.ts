import type {
    WalletBalanceBucket,
    WalletTransactionDirection,
    WalletTransactionStatus,
    WalletTransactionType,
} from "@/types/wallet";

export interface WalletBadgeMeta {
    label: string;
    badgeClassName: string;
}

export interface WalletDirectionMeta {
    label: string;
    sign: "+" | "-" | "";
    textClassName: string;
    isCredit: boolean | null;
}

const UNKNOWN_BADGE_CLASSNAME =
    "bg-muted text-muted-foreground border-border";

const DEFAULT_BUCKET_BADGE_CLASSNAME =
    "border-border bg-secondary text-muted-foreground";

export const WALLET_TRANSACTION_TYPE_META: Record<
    WalletTransactionType,
    WalletBadgeMeta
> = {
    BOOKING_EARNING_PENDING: {
        label: "Pending Credit",
        badgeClassName: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    BOOKING_EARNING_RELEASED: {
        label: "Booking Settlement",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    EMERGENCY_EARNING_PENDING: {
        label: "Emergency Pending Credit",
        badgeClassName: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    EMERGENCY_EARNING_RELEASED: {
        label: "Emergency Settlement",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    PLATFORM_REVENUE_CREDITED: {
        label: "Platform Revenue",
        badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    EMERGENCY_PLATFORM_REVENUE_CREDITED: {
        label: "Emergency Platform Revenue",
        badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    ADMIN_SUBSCRIPTION_REVENUE_CREDITED: {
        label: "Admin Subscription Revenue",
        badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    USER_SUBSCRIPTION_REVENUE_CREDITED: {
        label: "User Subscription Revenue",
        badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    WITHDRAWAL_REQUESTED: {
        label: "Withdrawal Requested",
        badgeClassName: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    WITHDRAWAL_RESERVED: {
        label: "Withdrawal Reserved",
        badgeClassName: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    WITHDRAWAL_APPROVED: {
        label: "Withdrawal Approved",
        badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    WITHDRAWAL_REJECTED: {
        label: "Withdrawal Rejected",
        badgeClassName:
            "bg-destructive/10 text-destructive border-destructive/20",
    },
    PAYOUT_SUCCESS: {
        label: "Payout Completed",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    PAYOUT_FAILED: {
        label: "Payout Failed",
        badgeClassName:
            "bg-destructive/10 text-destructive border-destructive/20",
    },
    REFUND_ADJUSTMENT: {
        label: "Refund Adjustment",
        badgeClassName:
            "bg-destructive/10 text-destructive border-destructive/20",
    },
    REVERSAL_ADJUSTMENT: {
        label: "Reversal",
        badgeClassName: UNKNOWN_BADGE_CLASSNAME,
    },
};

export const WALLET_BALANCE_BUCKET_META: Record<
    WalletBalanceBucket,
    WalletBadgeMeta
> = {
    pending: {
        label: "Pending",
        badgeClassName: DEFAULT_BUCKET_BADGE_CLASSNAME,
    },
    available: {
        label: "Available",
        badgeClassName: DEFAULT_BUCKET_BADGE_CLASSNAME,
    },
    reserved: {
        label: "Reserved",
        badgeClassName: DEFAULT_BUCKET_BADGE_CLASSNAME,
    },
};

export const WALLET_TRANSACTION_STATUS_META: Record<
    WalletTransactionStatus,
    WalletBadgeMeta
> = {
    posted: {
        label: "Posted",
        badgeClassName:
            "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    reversed: {
        label: "Reversed",
        badgeClassName: UNKNOWN_BADGE_CLASSNAME,
    },
};

export const WALLET_TRANSACTION_DIRECTION_META: Record<
    WalletTransactionDirection,
    WalletDirectionMeta
> = {
    credit: {
        label: "Credit",
        sign: "+",
        textClassName: "text-emerald-400",
        isCredit: true,
    },
    debit: {
        label: "Debit",
        sign: "-",
        textClassName: "text-amber-400",
        isCredit: false,
    },
};

function hasOwnKey<T extends Record<string, unknown>>(
    record: T,
    key: string
): key is Extract<keyof T, string> {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function formatFallbackTokenLabel(rawValue: string, emptyFallback: string): string {
    const trimmed = rawValue.trim();
    if (!trimmed) {
        return emptyFallback;
    }
    return trimmed
        .replace(/[_-]+/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function resolveTransactionTypeMeta(
    type?: string | null
): WalletBadgeMeta {
    if (typeof type === "string" && hasOwnKey(WALLET_TRANSACTION_TYPE_META, type)) {
        return WALLET_TRANSACTION_TYPE_META[type];
    }

    return {
        label:
            typeof type === "string"
                ? formatFallbackTokenLabel(type, "Unknown Event")
                : "Unknown Event",
        badgeClassName: UNKNOWN_BADGE_CLASSNAME,
    };
}

export function resolveBalanceBucketMeta(
    bucket?: string | null
): WalletBadgeMeta {
    if (
        typeof bucket === "string" &&
        hasOwnKey(WALLET_BALANCE_BUCKET_META, bucket)
    ) {
        return WALLET_BALANCE_BUCKET_META[bucket];
    }

    return {
        label:
            typeof bucket === "string"
                ? formatFallbackTokenLabel(bucket, "Unknown Bucket")
                : "Unknown Bucket",
        badgeClassName: DEFAULT_BUCKET_BADGE_CLASSNAME,
    };
}

export function resolveTransactionStatusMeta(
    status?: string | null
): WalletBadgeMeta {
    if (
        typeof status === "string" &&
        hasOwnKey(WALLET_TRANSACTION_STATUS_META, status)
    ) {
        return WALLET_TRANSACTION_STATUS_META[status];
    }

    return {
        label:
            typeof status === "string"
                ? formatFallbackTokenLabel(status, "Unknown Status")
                : "Unknown Status",
        badgeClassName: UNKNOWN_BADGE_CLASSNAME,
    };
}

export function resolveTransactionDirectionMeta(
    direction?: string | null
): WalletDirectionMeta {
    if (
        typeof direction === "string" &&
        hasOwnKey(WALLET_TRANSACTION_DIRECTION_META, direction)
    ) {
        return WALLET_TRANSACTION_DIRECTION_META[direction];
    }

    return {
        label:
            typeof direction === "string"
                ? formatFallbackTokenLabel(direction, "Unknown")
                : "Unknown",
        sign: "",
        textClassName: "text-muted-foreground",
        isCredit: null,
    };
}

export function formatBookingStatusLabel(status?: string | null): string {
    if (typeof status !== "string" || !status.trim()) {
        return "unknown";
    }
    return status.replace(/_/g, " ");
}

