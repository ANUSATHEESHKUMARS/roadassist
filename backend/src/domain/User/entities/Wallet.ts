import { DomainError } from "../../errors/DomainError.js";
import type {
    WalletCurrency,
    WalletOwnerRole,
    WalletOwnerType,
} from "../Types/WalletTypes.js";

export interface WalletProps {
    id?: string;
    ownerType: WalletOwnerType;
    ownerId?: string | undefined;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    currency: WalletCurrency;
    isWithdrawable: boolean;
    pendingBalancePaise: number;
    availableBalancePaise: number;
    reservedBalancePaise: number;
    totalWithdrawnPaise: number;
    totalEarningsPaise: number;
    createdAt?: Date;
    updatedAt?: Date;
}

export function assertNonNegativeIntegerPaise(
    amountPaise: number,
    fieldName: string
): void {
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
        throw new DomainError(
            `${fieldName} must be a non-negative integer amount in paise`,
            "INVALID_WALLET_PAISE_AMOUNT"
        );
    }
}

export function assertPositiveIntegerPaise(
    amountPaise: number,
    fieldName: string
): void {
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
        throw new DomainError(
            `${fieldName} must be a positive integer amount in paise`,
            "INVALID_WALLET_PAISE_AMOUNT"
        );
    }
}

export function buildUserWalletOwnerKey(userId: string): string {
    const trimmed = userId.trim();
    if (!trimmed) {
        throw new DomainError(
            "User ID is required to construct wallet owner key",
            "INVALID_WALLET_OWNER"
        );
    }
    return `USER:${trimmed}`;
}

export class Wallet {
    private constructor(private readonly props: WalletProps) {}

    static create(props: WalletProps): Wallet {
        const ownerKey = props.ownerKey.trim();
        if (!ownerKey) {
            throw new DomainError(
                "Wallet ownerKey is required",
                "INVALID_WALLET_OWNER"
            );
        }

        if (props.ownerType === "user") {
            const ownerId = props.ownerId?.trim();
            if (!ownerId) {
                throw new DomainError(
                    "ownerId is required for individual user wallets",
                    "INVALID_WALLET_OWNER"
                );
            }
        } else if (props.ownerId !== undefined && props.ownerId.trim() !== "") {
            throw new DomainError(
                "System pool wallets must not bind to an individual ownerId",
                "INVALID_WALLET_OWNER"
            );
        }

        assertNonNegativeIntegerPaise(
            props.pendingBalancePaise,
            "pendingBalancePaise"
        );
        assertNonNegativeIntegerPaise(
            props.availableBalancePaise,
            "availableBalancePaise"
        );
        assertNonNegativeIntegerPaise(
            props.reservedBalancePaise,
            "reservedBalancePaise"
        );
        assertNonNegativeIntegerPaise(
            props.totalWithdrawnPaise,
            "totalWithdrawnPaise"
        );
        assertNonNegativeIntegerPaise(
            props.totalEarningsPaise,
            "totalEarningsPaise"
        );

        return new Wallet({
            ...props,
            ownerKey,
            currency: props.currency.toUpperCase() as WalletCurrency,
            ...(props.ownerType === "user" && props.ownerId !== undefined
                ? { ownerId: props.ownerId.trim() }
                : { ownerId: undefined }),
        });
    }

    get id(): string | undefined {
        return this.props.id;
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

    get currency(): WalletCurrency {
        return this.props.currency;
    }

    get isWithdrawable(): boolean {
        return this.props.isWithdrawable;
    }

    get pendingBalancePaise(): number {
        return this.props.pendingBalancePaise;
    }

    get availableBalancePaise(): number {
        return this.props.availableBalancePaise;
    }

    get reservedBalancePaise(): number {
        return this.props.reservedBalancePaise;
    }

    get totalWithdrawnPaise(): number {
        return this.props.totalWithdrawnPaise;
    }

    get totalEarningsPaise(): number {
        return this.props.totalEarningsPaise;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    canWithdraw(amountPaise: number): boolean {
        return (
            this.props.isWithdrawable &&
            Number.isSafeInteger(amountPaise) &&
            amountPaise > 0 &&
            this.props.availableBalancePaise >= amountPaise
        );
    }

    assertCanReserveWithdrawal(amountPaise: number): void {
        if (!this.props.isWithdrawable) {
            throw new DomainError(
                "This wallet account is not eligible for external withdrawals",
                "WALLET_NOT_WITHDRAWABLE"
            );
        }
        assertPositiveIntegerPaise(amountPaise, "Withdrawal amount");
        if (this.props.availableBalancePaise < amountPaise) {
            throw new DomainError(
                "Insufficient available wallet balance for withdrawal",
                "INSUFFICIENT_AVAILABLE_BALANCE"
            );
        }
    }

    toObject(): WalletProps {
        return { ...this.props };
    }
}

