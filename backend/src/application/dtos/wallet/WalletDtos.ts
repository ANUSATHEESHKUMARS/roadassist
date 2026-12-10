import type {
    BookingSlot,
    BookingStatus,
} from "../../../domain/User/Types/BookingTypes.js";
import type {
    WalletBalanceBucket,
    WalletCurrency,
    WalletOwnerRole,
    WalletOwnerType,
    WalletReferenceType,
    WalletTransactionDirection,
    WalletTransactionStatus,
    WalletTransactionType,
} from "../../../domain/User/Types/WalletTypes.js";

export interface WalletTransactionsQueryDto {
    page?: number;
    limit?: number;
    type?: WalletTransactionType;
    direction?: WalletTransactionDirection;
    balanceBucket?: WalletBalanceBucket;
    fromDate?: string;
    toDate?: string;
}

export interface WalletBookingSummaryDto {
    bookingId: string;
    bookingReference: string;
    serviceType: string;
    status: BookingStatus;
    slot: BookingSlot;
    scheduledDate: string;
    completedAt?: string;
}

export interface WalletTransactionItemDto {
    id: string;
    type: WalletTransactionType;
    direction: WalletTransactionDirection;
    balanceBucket: WalletBalanceBucket;
    amountPaise: number;
    amountInr: number;
    currency: WalletCurrency;
    previousBalancePaise: number;
    previousBalanceInr: number;
    newBalancePaise: number;
    newBalanceInr: number;
    status: WalletTransactionStatus;
    referenceType: WalletReferenceType;
    referenceId: string;
    description: string;
    createdAt: string;
    booking?: WalletBookingSummaryDto;
}

export interface WalletBalanceSummaryDto {
    walletId: string | null;
    ownerType: WalletOwnerType;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    currency: WalletCurrency;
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

export interface PaginatedWalletTransactionsDto {
    items: WalletTransactionItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface WalletDashboardResponseDto {
    summary: WalletBalanceSummaryDto;
    transactions: PaginatedWalletTransactionsDto;
}

