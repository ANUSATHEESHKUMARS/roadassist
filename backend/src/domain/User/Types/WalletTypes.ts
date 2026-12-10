export type WalletOwnerType = "user" | "system";

export type WalletOwnerRole = "mechanic" | "admin" | "platform_revenue";

export type WalletCurrency = "INR";

export type WalletBalanceBucket = "pending" | "available" | "reserved";

export type WalletTransactionDirection = "credit" | "debit";

export type WalletTransactionStatus = "posted" | "reversed";

export type WalletReferenceType =
    | "payment_allocation"
    | "emergency_payment_allocation"
    | "booking"
    | "withdrawal_request"
    | "payout"
    | "manual_adjustment";

export type WalletTransactionType =
    | "BOOKING_EARNING_PENDING"
    | "BOOKING_EARNING_RELEASED"
    | "EMERGENCY_EARNING_PENDING"
    | "EMERGENCY_EARNING_RELEASED"
    | "PLATFORM_REVENUE_CREDITED"
    | "EMERGENCY_PLATFORM_REVENUE_CREDITED"
    | "WITHDRAWAL_REQUESTED"
    | "WITHDRAWAL_RESERVED"
    | "WITHDRAWAL_APPROVED"
    | "WITHDRAWAL_REJECTED"
    | "PAYOUT_SUCCESS"
    | "PAYOUT_FAILED"
    | "REFUND_ADJUSTMENT"
    | "REVERSAL_ADJUSTMENT";

