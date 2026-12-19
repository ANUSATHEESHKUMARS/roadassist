import type { BookingSlot, BookingStatus } from "./user/scheduledBooking";

export type WalletOwnerType = "user" | "system";
export type WalletOwnerRole = "mechanic" | "admin" | "platform_revenue";
export type WalletBalanceBucket = "pending" | "available" | "reserved";
export type WalletTransactionDirection = "credit" | "debit";
export type WalletTransactionStatus = "posted" | "reversed";
export type WalletReferenceType =
    | "payment_allocation"
    | "emergency_payment_allocation"
    | "booking"
    | "withdrawal_request"
    | "payout"
    | "manual_adjustment"
    | "admin_subscription_payment"
    | "user_subscription_payment";

export type WalletTransactionType =
    | "BOOKING_EARNING_PENDING"
    | "BOOKING_EARNING_RELEASED"
    | "EMERGENCY_EARNING_PENDING"
    | "EMERGENCY_EARNING_RELEASED"
    | "PLATFORM_REVENUE_CREDITED"
    | "EMERGENCY_PLATFORM_REVENUE_CREDITED"
    | "ADMIN_SUBSCRIPTION_REVENUE_CREDITED"
    | "USER_SUBSCRIPTION_REVENUE_CREDITED"
    | "WITHDRAWAL_REQUESTED"
    | "WITHDRAWAL_RESERVED"
    | "WITHDRAWAL_APPROVED"
    | "WITHDRAWAL_REJECTED"
    | "PAYOUT_SUCCESS"
    | "PAYOUT_FAILED"
    | "REFUND_ADJUSTMENT"
    | "REVERSAL_ADJUSTMENT";

export interface WalletTransactionsQuery {
    page?: number;
    limit?: number;
    type?: WalletTransactionType | "";
    direction?: WalletTransactionDirection | "";
    balanceBucket?: WalletBalanceBucket | "";
    fromDate?: string;
    toDate?: string;
}

export interface WalletBookingSummary {
    bookingId: string;
    bookingReference: string;
    serviceType: string;
    status: BookingStatus;
    slot: BookingSlot;
    scheduledDate: string;
    completedAt?: string;
}

export interface WalletTransactionItem {
    id: string;
    type: WalletTransactionType;
    direction: WalletTransactionDirection;
    balanceBucket: WalletBalanceBucket;
    amountPaise: number;
    amountInr: number;
    currency: "INR";
    previousBalancePaise: number;
    previousBalanceInr: number;
    newBalancePaise: number;
    newBalanceInr: number;
    status: WalletTransactionStatus;
    referenceType: WalletReferenceType;
    referenceId: string;
    description: string;
    createdAt: string;
    booking?: WalletBookingSummary;
}

export interface WalletBalanceSummary {
    walletId: string | null;
    ownerType: WalletOwnerType;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    currency: "INR";
    isWithdrawable: boolean;
    availableBalancePaise: number;
    availableBalanceInr: number;
    pendingBalancePaise: number;
    pendingBalanceInr: number;
    totalEarningsPaise: number;
    totalEarningsInr: number;
    completedEarningsPaise: number;
    completedEarningsInr: number;
    completedBookingsCount: number;
}

export interface PaginatedWalletTransactions {
    items: WalletTransactionItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface WalletDashboardResponse {
    summary: WalletBalanceSummary;
    transactions: PaginatedWalletTransactions;
}

export interface WalletApiResponse<T> {
    success: boolean;
    message: string;
    data: T;
}

