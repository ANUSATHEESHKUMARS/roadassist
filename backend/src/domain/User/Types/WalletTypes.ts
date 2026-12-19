export const WALLET_OWNER_TYPES = ["user", "system"] as const;
export type WalletOwnerType = (typeof WALLET_OWNER_TYPES)[number];

export const WALLET_OWNER_ROLES = [
    "mechanic",
    "admin",
    "platform_revenue",
] as const;
export type WalletOwnerRole = (typeof WALLET_OWNER_ROLES)[number];

export const WALLET_CURRENCIES = ["INR"] as const;
export type WalletCurrency = (typeof WALLET_CURRENCIES)[number];

export const WALLET_BALANCE_BUCKETS = [
    "pending",
    "available",
    "reserved",
] as const;
export type WalletBalanceBucket = (typeof WALLET_BALANCE_BUCKETS)[number];

export const WALLET_TRANSACTION_DIRECTIONS = ["credit", "debit"] as const;
export type WalletTransactionDirection =
    (typeof WALLET_TRANSACTION_DIRECTIONS)[number];

export const WALLET_TRANSACTION_STATUSES = ["posted", "reversed"] as const;
export type WalletTransactionStatus =
    (typeof WALLET_TRANSACTION_STATUSES)[number];

export const WALLET_REFERENCE_TYPES = [
    "payment_allocation",
    "emergency_payment_allocation",
    "booking",
    "withdrawal_request",
    "payout",
    "manual_adjustment",
    "admin_subscription_payment",
    "user_subscription_payment",
] as const;
export type WalletReferenceType = (typeof WALLET_REFERENCE_TYPES)[number];

export const WALLET_TRANSACTION_TYPES = [
    "BOOKING_EARNING_PENDING",
    "BOOKING_EARNING_RELEASED",
    "EMERGENCY_EARNING_PENDING",
    "EMERGENCY_EARNING_RELEASED",
    "PLATFORM_REVENUE_CREDITED",
    "EMERGENCY_PLATFORM_REVENUE_CREDITED",
    "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
    "USER_SUBSCRIPTION_REVENUE_CREDITED",
    "WITHDRAWAL_REQUESTED",
    "WITHDRAWAL_RESERVED",
    "WITHDRAWAL_APPROVED",
    "WITHDRAWAL_REJECTED",
    "PAYOUT_SUCCESS",
    "PAYOUT_FAILED",
    "REFUND_ADJUSTMENT",
    "REVERSAL_ADJUSTMENT",
] as const;
export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

export const COMPLETED_EARNING_TRANSACTION_TYPES: readonly WalletTransactionType[] =
    [
        "BOOKING_EARNING_RELEASED",
        "PLATFORM_REVENUE_CREDITED",
        "EMERGENCY_EARNING_RELEASED",
        "EMERGENCY_PLATFORM_REVENUE_CREDITED",
        "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
        "USER_SUBSCRIPTION_REVENUE_CREDITED",
    ] as const;

