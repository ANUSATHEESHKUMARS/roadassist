import { Types } from "mongoose";
import { WalletMapper } from "../../application/mappers/WalletMapper.js";
import type {
    FindWalletTransactionsCriteria,
    IWalletEarningsSummaryRepository,
    IWalletTransactionRepository,
    SubscriptionRevenueSummary,
    WalletBucketReconciliationTotals,
    WalletCompletedEarningsSummary,
} from "../../domain/repositories/IWalletTransactionRepository.js";
import type { WalletTransaction } from "../../domain/User/entities/WalletTransaction.js";
import {
    COMPLETED_EARNING_TRANSACTION_TYPES,
    type WalletBalanceBucket,
    type WalletReferenceType,
} from "../../domain/User/Types/WalletTypes.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { WalletTransactionModel } from "../databases/models/WalletTransactionModel.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";

function isDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
    );
}

export class MongoWalletTransactionRepository
    implements IWalletTransactionRepository, IWalletEarningsSummaryRepository {
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async createEntry(
        entry: WalletTransaction,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction> {
        const payload = WalletMapper.toTransactionPersistence(entry);
        const session = this.getSession(transaction);

        try {
            if (session) {
                const [created] = await WalletTransactionModel.create(
                    [payload],
                    { session }
                );
                if (!created) {
                    throw new Error("Failed to create wallet ledger entry");
                }
                return WalletMapper.toTransactionDomain(created);
            }

            const created = await WalletTransactionModel.create(payload);
            return WalletMapper.toTransactionDomain(created);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ConflictError(
                    "Duplicate wallet transaction idempotency key",
                    "DUPLICATE_WALLET_TRANSACTION"
                );
            }
            throw error;
        }
    }

    async findByIdempotencyKey(
        idempotencyKey: string,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction | null> {
        const session = this.getSession(transaction);
        const query = WalletTransactionModel.findOne({
            idempotencyKey: idempotencyKey.trim(),
        });
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? WalletMapper.toTransactionDomain(doc) : null;
    }

    async findByWalletId(
        criteria: FindWalletTransactionsCriteria
    ): Promise<{ items: WalletTransaction[]; total: number }> {
        if (!Types.ObjectId.isValid(criteria.walletId)) {
            return { items: [], total: 0 };
        }

        const filter: Record<string, unknown> = {
            walletId: new Types.ObjectId(criteria.walletId),
        };

        if (criteria.type !== undefined) {
            filter.type = criteria.type;
        }
        if (criteria.direction !== undefined) {
            filter.direction = criteria.direction;
        }
        if (criteria.balanceBucket !== undefined) {
            filter.balanceBucket = criteria.balanceBucket;
        }
        if (criteria.referenceType !== undefined) {
            filter.referenceType = criteria.referenceType;
        }
        if (criteria.fromDate !== undefined || criteria.toDate !== undefined) {
            filter.createdAt = {
                ...(criteria.fromDate !== undefined
                    ? { $gte: criteria.fromDate }
                    : {}),
                ...(criteria.toDate !== undefined
                    ? { $lte: criteria.toDate }
                    : {}),
            };
        }

        const safePage = Math.max(1, Math.floor(criteria.page));
        const safeLimit = Math.min(100, Math.max(1, Math.floor(criteria.limit)));
        const skip = (safePage - 1) * safeLimit;

        const [docs, total] = await Promise.all([
            WalletTransactionModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(safeLimit)
                .exec(),
            WalletTransactionModel.countDocuments(filter).exec(),
        ]);

        return {
            items: docs.map((doc) => WalletMapper.toTransactionDomain(doc)),
            total,
        };
    }

    async findByReference(
        referenceType: WalletReferenceType,
        referenceId: string,
        transaction?: ITransactionContext
    ): Promise<WalletTransaction[]> {
        const session = this.getSession(transaction);
        const query = WalletTransactionModel.find({
            referenceType,
            referenceId: referenceId.trim(),
        }).sort({ createdAt: 1, _id: 1 });

        if (session) {
            query.session(session);
        }

        const docs = await query.exec();
        return docs.map((doc) => WalletMapper.toTransactionDomain(doc));
    }

    async summarizeByWalletId(
        walletId: string,
        transaction?: ITransactionContext
    ): Promise<WalletBucketReconciliationTotals> {
        if (!Types.ObjectId.isValid(walletId)) {
            return {
                pendingNetPaise: 0,
                availableNetPaise: 0,
                reservedNetPaise: 0,
            };
        }

        const session = this.getSession(transaction);
        const pipeline = WalletTransactionModel.aggregate<{
            _id: WalletBalanceBucket;
            netPaise: number;
        }>([
            {
                $match: {
                    walletId: new Types.ObjectId(walletId),
                    status: "posted",
                },
            },
            {
                $group: {
                    _id: "$balanceBucket",
                    netPaise: {
                        $sum: {
                            $cond: [
                                { $eq: ["$direction", "credit"] },
                                "$amountPaise",
                                { $multiply: ["$amountPaise", -1] },
                            ],
                        },
                    },
                },
            },
        ]);

        if (session) {
            pipeline.session(session);
        }

        const rows = await pipeline.exec();
        const totals: WalletBucketReconciliationTotals = {
            pendingNetPaise: 0,
            availableNetPaise: 0,
            reservedNetPaise: 0,
        };

        for (const row of rows) {
            if (row._id === "pending") {
                totals.pendingNetPaise = row.netPaise;
            } else if (row._id === "available") {
                totals.availableNetPaise = row.netPaise;
            } else if (row._id === "reserved") {
                totals.reservedNetPaise = row.netPaise;
            }
        }

        return totals;
    }

    async getCompletedEarningsSummary(
        walletId: string
    ): Promise<WalletCompletedEarningsSummary> {
        if (!Types.ObjectId.isValid(walletId)) {
            return {
                completedEarningsPaise: 0,
                completedBookingsCount: 0,
            };
        }

        const rows = await WalletTransactionModel.aggregate<{
            completedEarningsPaise: number;
            distinctBookingIds: Types.ObjectId[];
        }>([
            {
                $match: {
                    walletId: new Types.ObjectId(walletId),
                    status: "posted",
                    direction: "credit",
                    balanceBucket: "available",
                    type: {
                        $in: [...COMPLETED_EARNING_TRANSACTION_TYPES],
                    },
                },
            },
            {
                $group: {
                    _id: null,
                    completedEarningsPaise: { $sum: "$amountPaise" },
                    distinctBookingIds: { $addToSet: "$bookingId" },
                },
            },
        ]).exec();

        const first = rows[0];
        if (!first) {
            return {
                completedEarningsPaise: 0,
                completedBookingsCount: 0,
            };
        }

        const validBookingCount = first.distinctBookingIds.filter(
            (id) => id !== null && id !== undefined
        ).length;

        return {
            completedEarningsPaise: first.completedEarningsPaise,
            completedBookingsCount: validBookingCount,
        };
    }

    async getSubscriptionRevenueSummary(
        walletId: string
    ): Promise<SubscriptionRevenueSummary> {
        if (!Types.ObjectId.isValid(walletId)) {
            return { grossRevenuePaise: 0, entriesCount: 0 };
        }

        const rows = await WalletTransactionModel.aggregate<{
            grossRevenuePaise: number;
            entriesCount: number;
        }>([
            {
                $match: {
                    walletId: new Types.ObjectId(walletId),
                    status: "posted",
                    direction: "credit",
                    balanceBucket: "available",
                    type: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
                },
            },
            {
                $group: {
                    _id: null,
                    grossRevenuePaise: { $sum: "$amountPaise" },
                    entriesCount: { $sum: 1 },
                },
            },
        ]).exec();

        const first = rows[0];
        return {
            grossRevenuePaise: first?.grossRevenuePaise ?? 0,
            entriesCount: first?.entriesCount ?? 0,
        };
    }
}

