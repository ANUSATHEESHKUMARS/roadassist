import { DomainError } from "../../domain/errors/DomainError.js";
import type { PaymentAllocation } from "../../domain/User/entities/PaymentAllocation.js";
import { buildUserWalletOwnerKey } from "../../domain/User/entities/Wallet.js";

export const SYSTEM_ADMIN_POOL_OWNER_KEY = "SYSTEM:ADMIN_POOL";
export const SYSTEM_PLATFORM_REVENUE_OWNER_KEY = "SYSTEM:PLATFORM_REVENUE";

export const DEFAULT_MIN_WITHDRAWAL_PAISE = 10000; // ₹100
export const DEFAULT_MAX_WITHDRAWAL_PAISE = 5000000; // ₹50,000

/**
 * Converts a rupee amount into integer paise cleanly at the boundary
 * so financial ledgers never perform floating-point arithmetic.
 */
export function inrToPaise(amountInr: number): number {
    if (!Number.isFinite(amountInr) || amountInr < 0) {
        throw new DomainError(
            "INR amount must be a finite non-negative number",
            "INVALID_INR_AMOUNT"
        );
    }
    const paise = Math.round(amountInr * 100);
    if (!Number.isSafeInteger(paise)) {
        throw new DomainError(
            "Converted paise amount exceeds safe integer bounds",
            "INVALID_WALLET_PAISE_AMOUNT"
        );
    }
    return paise;
}

export function paiseToInr(amountPaise: number): number {
    return Number((amountPaise / 100).toFixed(2));
}

export function getWithdrawalLimitsPaise(): {
    minPaise: number;
    maxPaise: number;
} {
    const rawMin = Number(process.env.WALLET_MIN_WITHDRAWAL_PAISE);
    const rawMax = Number(process.env.WALLET_MAX_WITHDRAWAL_PAISE);

    const minPaise =
        Number.isSafeInteger(rawMin) && rawMin > 0
            ? rawMin
            : DEFAULT_MIN_WITHDRAWAL_PAISE;
    const maxPaise =
        Number.isSafeInteger(rawMax) && rawMax >= minPaise
            ? rawMax
            : Math.max(minPaise, DEFAULT_MAX_WITHDRAWAL_PAISE);

    return { minPaise, maxPaise };
}

export function getWalletOwnerKeysForScheduledAllocation(mechanicId: string) {
    return {
        mechanicOwnerKey: buildUserWalletOwnerKey(mechanicId),
        adminPoolOwnerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
        platformRevenueOwnerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
    };
}

export function getScheduledAllocationPaiseBreakdown(
    allocation: PaymentAllocation
) {
    const totalPaise = inrToPaise(allocation.totalAmount);
    const platformRevenuePaise = inrToPaise(allocation.superAdminShare);
    const adminPaise = inrToPaise(allocation.adminShare);
    const mechanicPaise = inrToPaise(allocation.mechanicShare);

    if (
        mechanicPaise + adminPaise + platformRevenuePaise !==
        totalPaise
    ) {
        throw new DomainError(
            "Payment allocation share totals do not match totalAmount",
            "INVALID_ALLOCATION_SPLIT"
        );
    }

    return {
        totalPaise,
        mechanicPaise,
        adminPaise,
        platformRevenuePaise,
    };
}

