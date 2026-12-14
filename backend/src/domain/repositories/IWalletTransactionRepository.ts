import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { WalletTransaction } from "../User/entities/WalletTransaction.js";
import type {
    WalletBalanceBucket,
    WalletReferenceType,
    WalletTransactionDirection,
    WalletTransactionType,
} from "../User/Types/WalletTypes.js";

export interface FindWalletTransactionsCriteria {
    walletId: string;
    page: number;
    limit: number;
    type?: WalletTransactionType;
    direction?: WalletTransactionDirection;
    balanceBucket?: WalletBalanceBucket;
    referenceType?: WalletReferenceType;
    fromDate?: Date;
    toDate?: Date;
}

export interface WalletBucketReconciliationTotals {
    pendingNetPaise: number;
    availableNetPaise: number;
    reservedNetPaise: number;
}

export interface WalletCompletedEarningsSummary {
    completedEarningsPaise: number;
    completedBookingsCount: number;
}

export interface SubscriptionRevenueSummary {
    grossRevenuePaise: number;
    entriesCount: number;
}

/**
 * Segregated query contract for completed scheduled-booking wallet summaries (ISP).
 */
export interface IWalletEarningsSummaryRepository {
    getCompletedEarningsSummary(
        walletId: string
    ): Promise<WalletCompletedEarningsSummary>;

    getSubscriptionRevenueSummary?(
        walletId: string
    ): Promise<SubscriptionRevenueSummary>;
}

export interface IWalletTransactionRepository {
    createEntry(
        entry: WalletTransaction,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction>;

    findByIdempotencyKey(
        idempotencyKey: string,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction | null>;

    findByWalletId(
        criteria: FindWalletTransactionsCriteria
    ): Promise<{ items: WalletTransaction[]; total: number }>;

    findByReference(
        referenceType: WalletReferenceType,
        referenceId: string,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction[]>;

    summarizeByWalletId(
        walletId: string,
        transaction?: ITransactionContext
    ): Promise<WalletBucketReconciliationTotals>;
}

