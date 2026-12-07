import type { WalletCurrency } from "../../domain/User/Types/WalletTypes.js";
import { DomainError } from "../../domain/errors/DomainError.js";

export const EMERGENCY_MECHANIC_COMMISSION_PERCENT = 90;
export const EMERGENCY_PLATFORM_COMMISSION_PERCENT = 10;
export const EMERGENCY_ADMIN_COMMISSION_PERCENT = 0;

export interface EmergencyPaymentAllocationBreakdown {
    totalAmountPaise: number;
    mechanicSharePaise: number;
    platformSharePaise: number;
    adminSharePaise: 0;
    currency: WalletCurrency;
}


export function calculateEmergencyPaymentAllocation(input: {
    totalAmountPaise: number;
    currency?: string;
}): EmergencyPaymentAllocationBreakdown {
    const normalizedCurrency = (input.currency ?? "INR").trim().toUpperCase();
    if (normalizedCurrency !== "INR") {
        throw new DomainError(
            `Unsupported emergency settlement currency "${input.currency ?? ""}"`,
            "UNSUPPORTED_CURRENCY"
        );
    }

    const { totalAmountPaise } = input;
    if (!Number.isSafeInteger(totalAmountPaise) || totalAmountPaise <= 0) {
        throw new DomainError(
            "Emergency settlement totalAmountPaise must be a positive safe integer",
            "INVALID_SETTLEMENT_AMOUNT"
        );
    }

    const platformSharePaise = Math.floor(
        (totalAmountPaise * EMERGENCY_PLATFORM_COMMISSION_PERCENT) / 100
    );
    const mechanicSharePaise = totalAmountPaise - platformSharePaise;
    const adminSharePaise = 0 as const;

    if (
        !Number.isSafeInteger(platformSharePaise) ||
        !Number.isSafeInteger(mechanicSharePaise) ||
        platformSharePaise < 0 ||
        mechanicSharePaise < 0 ||
        mechanicSharePaise + platformSharePaise + adminSharePaise !== totalAmountPaise
    ) {
        throw new DomainError(
            "Emergency settlement allocation split failed invariant validation",
            "INVALID_ALLOCATION_SPLIT"
        );
    }

    return {
        totalAmountPaise,
        mechanicSharePaise,
        platformSharePaise,
        adminSharePaise,
        currency: "INR",
    };
}

