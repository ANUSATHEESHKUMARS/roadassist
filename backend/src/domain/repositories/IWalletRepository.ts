import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { Wallet } from "../User/entities/Wallet.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
} from "../User/Types/WalletTypes.js";

export interface FindOrCreateWalletInput {
    ownerType: WalletOwnerType;
    ownerId?: string;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    isWithdrawable: boolean;
}

export interface WalletSingleBucketMutationResult {
    wallet: Wallet;
    previousBalancePaise: number;
    newBalancePaise: number;
}

export interface WalletReleaseMutationResult {
    wallet: Wallet;
    pendingBeforePaise: number;
    pendingAfterPaise: number;
    availableBeforePaise: number;
    availableAfterPaise: number;
}

export interface WalletReserveMutationResult {
    wallet: Wallet;
    availableBeforePaise: number;
    availableAfterPaise: number;
    reservedBeforePaise: number;
    reservedAfterPaise: number;
}

export interface WalletRestoreMutationResult {
    wallet: Wallet;
    reservedBeforePaise: number;
    reservedAfterPaise: number;
    availableBeforePaise: number;
    availableAfterPaise: number;
}

export interface IWalletRepository {
    findOrCreateWallet(
        input: FindOrCreateWalletInput,
        transaction?: ITransactionContext
    ): Promise<Wallet>;

    findById(
        walletId: string,
        transaction?: ITransactionContext
    ): Promise<Wallet | null>;

    findByOwner(
        ownerRole: WalletOwnerRole,
        ownerKey: string,
        transaction?: ITransactionContext
    ): Promise<Wallet | null>;

    creditPendingBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult>;

    releasePendingToAvailable(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletReleaseMutationResult | null>;

    creditAvailableBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult>;

    reserveAvailableBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletReserveMutationResult | null>;

    releaseReservedToAvailable(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletRestoreMutationResult | null>;

    markReservedAsWithdrawn(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult | null>;
}

