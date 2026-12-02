import { Types } from "mongoose";
import { WalletMapper } from "../../application/mappers/WalletMapper.js";
import type {
    FindOrCreateWalletInput,
    IWalletRepository,
    WalletReleaseMutationResult,
    WalletReserveMutationResult,
    WalletRestoreMutationResult,
    WalletSingleBucketMutationResult,
} from "../../domain/repositories/IWalletRepository.js";
import {
    assertPositiveIntegerPaise,
    Wallet,
} from "../../domain/User/entities/Wallet.js";
import type { WalletOwnerRole } from "../../domain/User/Types/WalletTypes.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { WalletModel } from "../databases/models/WalletModel.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";

function isDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
    );
}

export class MongoWalletRepository implements IWalletRepository {
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async findOrCreateWallet(
        input: FindOrCreateWalletInput,
        transaction?: ITransactionContext
    ): Promise<Wallet> {
        const session = this.getSession(transaction);
        const ownerKey = input.ownerKey.trim();

        const existingQuery = WalletModel.findOne({
            ownerRole: input.ownerRole,
            ownerKey,
        });
        if (session) {
            existingQuery.session(session);
        }
        const existing = await existingQuery.exec();
        if (existing) {
            return WalletMapper.toWalletDomain(existing);
        }

        const createPayload: Record<string, unknown> = {
            ownerType: input.ownerType,
            ownerRole: input.ownerRole,
            ownerKey,
            currency: "INR",
            isWithdrawable: input.isWithdrawable,
            pendingBalancePaise: 0,
            availableBalancePaise: 0,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 0,
            ...(input.ownerType === "user" &&
            input.ownerId !== undefined &&
            Types.ObjectId.isValid(input.ownerId)
                ? { ownerId: new Types.ObjectId(input.ownerId) }
                : {}),
        };

        try {
            if (session) {
                const [created] = await WalletModel.create([createPayload], {
                    session,
                });
                if (!created) {
                    throw new Error("Failed to create wallet");
                }
                return WalletMapper.toWalletDomain(created);
            }

            const created = await WalletModel.create(createPayload);
            return WalletMapper.toWalletDomain(created);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error) && !session) {
                const retry = await WalletModel.findOne({
                    ownerRole: input.ownerRole,
                    ownerKey,
                }).exec();
                if (retry) {
                    return WalletMapper.toWalletDomain(retry);
                }
            }
            throw error;
        }
    }

    async findById(
        walletId: string,
        transaction?: ITransactionContext
    ): Promise<Wallet | null> {
        if (!Types.ObjectId.isValid(walletId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = WalletModel.findById(walletId);
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? WalletMapper.toWalletDomain(doc) : null;
    }

    async findByOwner(
        ownerRole: WalletOwnerRole,
        ownerKey: string,
        transaction?: ITransactionContext
    ): Promise<Wallet | null> {
        const session = this.getSession(transaction);
        const query = WalletModel.findOne({
            ownerRole,
            ownerKey: ownerKey.trim(),
        });
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? WalletMapper.toWalletDomain(doc) : null;
    }

    async creditPendingBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult> {
        assertPositiveIntegerPaise(amountPaise, "Pending credit amount");
        if (!Types.ObjectId.isValid(walletId)) {
            throw new Error("Invalid walletId");
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            { _id: new Types.ObjectId(walletId) },
            {
                $inc: {
                    pendingBalancePaise: amountPaise,
                    totalEarningsPaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            throw new Error("Wallet not found for pending credit");
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            previousBalancePaise: wallet.pendingBalancePaise - amountPaise,
            newBalancePaise: wallet.pendingBalancePaise,
        };
    }

    async releasePendingToAvailable(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletReleaseMutationResult | null> {
        assertPositiveIntegerPaise(amountPaise, "Release amount");
        if (!Types.ObjectId.isValid(walletId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(walletId),
                pendingBalancePaise: { $gte: amountPaise },
            },
            {
                $inc: {
                    pendingBalancePaise: -amountPaise,
                    availableBalancePaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            return null;
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            pendingBeforePaise: wallet.pendingBalancePaise + amountPaise,
            pendingAfterPaise: wallet.pendingBalancePaise,
            availableBeforePaise: wallet.availableBalancePaise - amountPaise,
            availableAfterPaise: wallet.availableBalancePaise,
        };
    }

    async creditAvailableBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult> {
        assertPositiveIntegerPaise(amountPaise, "Available credit amount");
        if (!Types.ObjectId.isValid(walletId)) {
            throw new Error("Invalid walletId");
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            { _id: new Types.ObjectId(walletId) },
            {
                $inc: {
                    availableBalancePaise: amountPaise,
                    totalEarningsPaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            throw new Error("Wallet not found for available credit");
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            previousBalancePaise: wallet.availableBalancePaise - amountPaise,
            newBalancePaise: wallet.availableBalancePaise,
        };
    }

    async reserveAvailableBalance(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletReserveMutationResult | null> {
        assertPositiveIntegerPaise(amountPaise, "Withdrawal reserve amount");
        if (!Types.ObjectId.isValid(walletId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(walletId),
                isWithdrawable: true,
                availableBalancePaise: { $gte: amountPaise },
            },
            {
                $inc: {
                    availableBalancePaise: -amountPaise,
                    reservedBalancePaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            return null;
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            availableBeforePaise: wallet.availableBalancePaise + amountPaise,
            availableAfterPaise: wallet.availableBalancePaise,
            reservedBeforePaise: wallet.reservedBalancePaise - amountPaise,
            reservedAfterPaise: wallet.reservedBalancePaise,
        };
    }

    async releaseReservedToAvailable(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletRestoreMutationResult | null> {
        assertPositiveIntegerPaise(amountPaise, "Release reserved amount");
        if (!Types.ObjectId.isValid(walletId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(walletId),
                reservedBalancePaise: { $gte: amountPaise },
            },
            {
                $inc: {
                    reservedBalancePaise: -amountPaise,
                    availableBalancePaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            return null;
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            reservedBeforePaise: wallet.reservedBalancePaise + amountPaise,
            reservedAfterPaise: wallet.reservedBalancePaise,
            availableBeforePaise: wallet.availableBalancePaise - amountPaise,
            availableAfterPaise: wallet.availableBalancePaise,
        };
    }

    async markReservedAsWithdrawn(
        walletId: string,
        amountPaise: number,
        transaction?: ITransactionContext
    ): Promise<WalletSingleBucketMutationResult | null> {
        assertPositiveIntegerPaise(amountPaise, "Withdrawn finalization amount");
        if (!Types.ObjectId.isValid(walletId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const updated = await WalletModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(walletId),
                reservedBalancePaise: { $gte: amountPaise },
            },
            {
                $inc: {
                    reservedBalancePaise: -amountPaise,
                    totalWithdrawnPaise: amountPaise,
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!updated) {
            return null;
        }

        const wallet = WalletMapper.toWalletDomain(updated);
        return {
            wallet,
            previousBalancePaise: wallet.reservedBalancePaise + amountPaise,
            newBalancePaise: wallet.reservedBalancePaise,
        };
    }
}

