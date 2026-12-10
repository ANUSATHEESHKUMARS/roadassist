import { paiseToInr } from "../constants/walletConfig.js";
import { BookingEnrichmentHelper } from "../services/BookingEnrichmentHelper.js";
import type { Booking } from "../../domain/User/entities/Booking.js";
import type { Wallet } from "../../domain/User/entities/Wallet.js";
import type { WalletTransaction } from "../../domain/User/entities/WalletTransaction.js";
import type { WalletCompletedEarningsSummary } from "../../domain/repositories/IWalletTransactionRepository.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
} from "../../domain/User/Types/WalletTypes.js";
import type {
    PaginatedWalletTransactionsDto,
    WalletBalanceSummaryDto,
    WalletBookingSummaryDto,
    WalletDashboardResponseDto,
    WalletTransactionItemDto,
} from "../dtos/wallet/WalletDtos.js";

export interface ExpectedWalletSummaryIdentity {
    ownerType: WalletOwnerType;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    isWithdrawable: boolean;
}

export class WalletDashboardMapper {
    static toBookingSummary(booking: Booking): WalletBookingSummaryDto {
        return {
            bookingId: booking.id ?? "",
            bookingReference: BookingEnrichmentHelper.formatBookingReference(
                booking.id ?? ""
            ),
            serviceType: booking.serviceType,
            status: booking.status,
            slot: booking.slot,
            scheduledDate: booking.scheduledDate.toISOString(),
            ...(booking.completedAt !== undefined
                ? { completedAt: booking.completedAt.toISOString() }
                : {}),
        };
    }

    static toSummaryDto(
        wallet: Wallet | null,
        identity: ExpectedWalletSummaryIdentity,
        earningsSummary: WalletCompletedEarningsSummary
    ): WalletBalanceSummaryDto {
        const availableBalancePaise = wallet ? wallet.availableBalancePaise : 0;
        const pendingBalancePaise = wallet ? wallet.pendingBalancePaise : 0;
        const totalEarningsPaise = wallet ? wallet.totalEarningsPaise : 0;

        return {
            walletId: wallet?.id ?? null,
            ownerType: wallet?.ownerType ?? identity.ownerType,
            ownerRole: wallet?.ownerRole ?? identity.ownerRole,
            ownerKey: wallet?.ownerKey ?? identity.ownerKey,
            currency: wallet?.currency ?? "INR",
            isWithdrawable: wallet ? wallet.isWithdrawable : identity.isWithdrawable,
            availableBalancePaise,
            availableBalanceInr: paiseToInr(availableBalancePaise),
            pendingBalancePaise,
            pendingBalanceInr: paiseToInr(pendingBalancePaise),
            totalEarningsPaise,
            totalEarningsInr: paiseToInr(totalEarningsPaise),
            completedEarningsPaise: earningsSummary.completedEarningsPaise,
            completedEarningsInr: paiseToInr(
                earningsSummary.completedEarningsPaise
            ),
            completedBookingsCount: earningsSummary.completedBookingsCount,
        };
    }

    static toTransactionItemDto(
        entry: WalletTransaction,
        bookingMap: Map<string, Booking>
    ): WalletTransactionItemDto {
        const booking =
            entry.bookingId !== undefined
                ? bookingMap.get(entry.bookingId)
                : undefined;

        return {
            id: entry.id ?? "",
            type: entry.type,
            direction: entry.direction,
            balanceBucket: entry.balanceBucket,
            amountPaise: entry.amountPaise,
            amountInr: paiseToInr(entry.amountPaise),
            currency: entry.currency,
            previousBalancePaise: entry.previousBalancePaise,
            previousBalanceInr: paiseToInr(entry.previousBalancePaise),
            newBalancePaise: entry.newBalancePaise,
            newBalanceInr: paiseToInr(entry.newBalancePaise),
            status: entry.status,
            referenceType: entry.referenceType,
            referenceId: entry.referenceId,
            description: entry.description,
            createdAt: (entry.createdAt ?? new Date()).toISOString(),
            ...(booking !== undefined
                ? { booking: WalletDashboardMapper.toBookingSummary(booking) }
                : {}),
        };
    }

    static toPaginatedTransactionsDto(
        items: WalletTransaction[],
        total: number,
        page: number,
        limit: number,
        bookingMap: Map<string, Booking>
    ): PaginatedWalletTransactionsDto {
        const totalPages = total === 0 ? 1 : Math.ceil(total / limit);

        return {
            items: items.map((entry) =>
                WalletDashboardMapper.toTransactionItemDto(entry, bookingMap)
            ),
            total,
            page,
            limit,
            totalPages,
        };
    }

    static toDashboardResponseDto(
        summary: WalletBalanceSummaryDto,
        transactions: PaginatedWalletTransactionsDto
    ): WalletDashboardResponseDto {
        return {
            summary,
            transactions,
        };
    }
}

