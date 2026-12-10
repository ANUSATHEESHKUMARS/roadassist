import { DomainError } from "../../errors/DomainError.js";
import {
    assertNonNegativeIntegerPaise,
    assertPositiveIntegerPaise,
} from "./Wallet.js";
import type {
    WalletBalanceBucket,
    WalletCurrency,
    WalletOwnerRole,
    WalletOwnerType,
    WalletReferenceType,
    WalletTransactionDirection,
    WalletTransactionStatus,
    WalletTransactionType,
} from "../Types/WalletTypes.js";

export interface WalletTransactionProps {
    id?: string;
    walletId: string;
    ownerType: WalletOwnerType;
    ownerId?: string | undefined;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    type: WalletTransactionType;
    direction: WalletTransactionDirection;
    balanceBucket: WalletBalanceBucket;
    amountPaise: number;
    currency: WalletCurrency;
    previousBalancePaise: number;
    newBalancePaise: number;
    status: WalletTransactionStatus;
    referenceType: WalletReferenceType;
    referenceId: string;
    bookingId?: string | undefined;
    paymentId?: string | undefined;
    allocationId?: string | undefined;
    emergencyRequestId?: string | undefined;
    emergencyPaymentId?: string | undefined;
    emergencyAllocationId?: string | undefined;
    withdrawalId?: string | undefined;
    payoutId?: string | undefined;
    reversedTransactionId?: string | undefined;
    idempotencyKey: string;
    description: string;
    metadata?: Record<string, string> | undefined;
    createdAt?: Date;
}

export class WalletTransaction {
    private constructor(private readonly props: WalletTransactionProps) {}

    static create(props: WalletTransactionProps): WalletTransaction {
        if (!props.walletId.trim()) {
            throw new DomainError(
                "walletId is required for ledger entry",
                "INVALID_LEDGER_ENTRY"
            );
        }
        if (!props.ownerKey.trim()) {
            throw new DomainError(
                "ownerKey is required for ledger entry",
                "INVALID_LEDGER_ENTRY"
            );
        }
        if (!props.referenceId.trim()) {
            throw new DomainError(
                "referenceId is required for ledger entry",
                "INVALID_LEDGER_ENTRY"
            );
        }
        if (!props.idempotencyKey.trim()) {
            throw new DomainError(
                "idempotencyKey is required for ledger entry",
                "INVALID_LEDGER_ENTRY"
            );
        }
        if (!props.description.trim()) {
            throw new DomainError(
                "description is required for ledger entry",
                "INVALID_LEDGER_ENTRY"
            );
        }

        assertPositiveIntegerPaise(props.amountPaise, "Transaction amount");
        assertNonNegativeIntegerPaise(
            props.previousBalancePaise,
            "previousBalancePaise"
        );
        assertNonNegativeIntegerPaise(
            props.newBalancePaise,
            "newBalancePaise"
        );

        const expectedNewBalance =
            props.direction === "credit"
                ? props.previousBalancePaise + props.amountPaise
                : props.previousBalancePaise - props.amountPaise;

        if (props.newBalancePaise !== expectedNewBalance) {
            throw new DomainError(
                `Ledger balance transition mismatch for ${props.balanceBucket}: expected ${expectedNewBalance}, got ${props.newBalancePaise}`,
                "LEDGER_BALANCE_MISMATCH"
            );
        }

        return new WalletTransaction({
            ...props,
            walletId: props.walletId.trim(),
            ownerKey: props.ownerKey.trim(),
            referenceId: props.referenceId.trim(),
            idempotencyKey: props.idempotencyKey.trim(),
            description: props.description.trim(),
            currency: props.currency.toUpperCase() as WalletCurrency,
            ...(props.metadata ? { metadata: { ...props.metadata } } : {}),
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get walletId(): string {
        return this.props.walletId;
    }

    get ownerType(): WalletOwnerType {
        return this.props.ownerType;
    }

    get ownerId(): string | undefined {
        return this.props.ownerId;
    }

    get ownerRole(): WalletOwnerRole {
        return this.props.ownerRole;
    }

    get ownerKey(): string {
        return this.props.ownerKey;
    }

    get type(): WalletTransactionType {
        return this.props.type;
    }

    get direction(): WalletTransactionDirection {
        return this.props.direction;
    }

    get balanceBucket(): WalletBalanceBucket {
        return this.props.balanceBucket;
    }

    get amountPaise(): number {
        return this.props.amountPaise;
    }

    get currency(): WalletCurrency {
        return this.props.currency;
    }

    get previousBalancePaise(): number {
        return this.props.previousBalancePaise;
    }

    get newBalancePaise(): number {
        return this.props.newBalancePaise;
    }

    get status(): WalletTransactionStatus {
        return this.props.status;
    }

    get referenceType(): WalletReferenceType {
        return this.props.referenceType;
    }

    get referenceId(): string {
        return this.props.referenceId;
    }

    get bookingId(): string | undefined {
        return this.props.bookingId;
    }

    get paymentId(): string | undefined {
        return this.props.paymentId;
    }

    get allocationId(): string | undefined {
        return this.props.allocationId;
    }

    get emergencyRequestId(): string | undefined {
        return this.props.emergencyRequestId;
    }

    get emergencyPaymentId(): string | undefined {
        return this.props.emergencyPaymentId;
    }

    get emergencyAllocationId(): string | undefined {
        return this.props.emergencyAllocationId;
    }

    get withdrawalId(): string | undefined {
        return this.props.withdrawalId;
    }

    get payoutId(): string | undefined {
        return this.props.payoutId;
    }

    get reversedTransactionId(): string | undefined {
        return this.props.reversedTransactionId;
    }

    get idempotencyKey(): string {
        return this.props.idempotencyKey;
    }

    get description(): string {
        return this.props.description;
    }

    get metadata(): Record<string, string> | undefined {
        return this.props.metadata ? { ...this.props.metadata } : undefined;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    toObject(): WalletTransactionProps {
        return {
            ...this.props,
            ...(this.props.metadata
                ? { metadata: { ...this.props.metadata } }
                : {}),
        };
    }
}

