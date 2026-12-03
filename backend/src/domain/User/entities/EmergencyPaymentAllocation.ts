import { DomainError } from "../../errors/DomainError.js";
import type {
    AllocationSettlementStatus,
    AllocationStatus,
} from "../Types/BookingTypes.js";
import type { WalletCurrency } from "../Types/WalletTypes.js";
import {
    assertNonNegativeIntegerPaise,
    assertPositiveIntegerPaise,
} from "./Wallet.js";

export interface EmergencyPaymentAllocationProps {
    id?: string;
    emergencyPaymentId: string;
    emergencyRequestId: string;
    estimateId: string;
    mechanicId: string;
    totalAmountPaise: number;
    mechanicSharePaise: number;
    platformSharePaise: number;
    adminSharePaise: number;
    currency: WalletCurrency;
    status: AllocationStatus;
    settlementStatus: AllocationSettlementStatus;
    allocatedAt?: Date | undefined;
    settledAt?: Date | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export class EmergencyPaymentAllocation {
    private constructor(
        private readonly props: EmergencyPaymentAllocationProps
    ) {}

    static create(
        props: EmergencyPaymentAllocationProps
    ): EmergencyPaymentAllocation {
        if (!props.emergencyPaymentId.trim()) {
            throw new DomainError(
                "emergencyPaymentId is required for emergency allocation",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }
        if (!props.emergencyRequestId.trim()) {
            throw new DomainError(
                "emergencyRequestId is required for emergency allocation",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }
        if (!props.estimateId.trim()) {
            throw new DomainError(
                "estimateId is required for emergency allocation",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }
        if (!props.mechanicId.trim()) {
            throw new DomainError(
                "mechanicId is required for emergency allocation",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }
        if (props.currency !== "INR") {
            throw new DomainError(
                "Emergency allocation currency must be INR",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }

        assertPositiveIntegerPaise(
            props.totalAmountPaise,
            "totalAmountPaise"
        );
        assertNonNegativeIntegerPaise(
            props.mechanicSharePaise,
            "mechanicSharePaise"
        );
        assertNonNegativeIntegerPaise(
            props.platformSharePaise,
            "platformSharePaise"
        );
        assertNonNegativeIntegerPaise(
            props.adminSharePaise,
            "adminSharePaise"
        );

        if (props.adminSharePaise !== 0) {
            throw new DomainError(
                "Emergency allocations must have adminSharePaise equal to 0",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }

        if (
            props.mechanicSharePaise +
                props.platformSharePaise +
                props.adminSharePaise !==
            props.totalAmountPaise
        ) {
            throw new DomainError(
                "Emergency allocation shares must sum exactly to totalAmountPaise",
                "INVALID_EMERGENCY_ALLOCATION"
            );
        }

        return new EmergencyPaymentAllocation({
            ...props,
            emergencyPaymentId: props.emergencyPaymentId.trim(),
            emergencyRequestId: props.emergencyRequestId.trim(),
            estimateId: props.estimateId.trim(),
            mechanicId: props.mechanicId.trim(),
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get emergencyPaymentId(): string {
        return this.props.emergencyPaymentId;
    }

    get emergencyRequestId(): string {
        return this.props.emergencyRequestId;
    }

    get estimateId(): string {
        return this.props.estimateId;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get totalAmountPaise(): number {
        return this.props.totalAmountPaise;
    }

    get mechanicSharePaise(): number {
        return this.props.mechanicSharePaise;
    }

    get platformSharePaise(): number {
        return this.props.platformSharePaise;
    }

    get adminSharePaise(): number {
        return this.props.adminSharePaise;
    }

    get currency(): WalletCurrency {
        return this.props.currency;
    }

    get status(): AllocationStatus {
        return this.props.status;
    }

    get settlementStatus(): AllocationSettlementStatus {
        return this.props.settlementStatus;
    }

    get allocatedAt(): Date | undefined {
        return this.props.allocatedAt;
    }

    get settledAt(): Date | undefined {
        return this.props.settledAt;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }
}

