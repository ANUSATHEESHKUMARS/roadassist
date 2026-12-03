import { Types } from "mongoose";
import { Wallet } from "../../domain/User/entities/Wallet.js";
import { WalletTransaction } from "../../domain/User/entities/WalletTransaction.js";
import type { IWalletDocument } from "../../infrastructure/databases/models/WalletModel.js";
import type { IWalletTransactionDocument } from "../../infrastructure/databases/models/WalletTransactionModel.js";

export class WalletMapper {
    static toWalletDomain(doc: IWalletDocument): Wallet {
        return Wallet.create({
            id: doc._id.toString(),
            ownerType: doc.ownerType,
            ownerRole: doc.ownerRole,
            ownerKey: doc.ownerKey,
            currency: doc.currency,
            isWithdrawable: doc.isWithdrawable,
            pendingBalancePaise: doc.pendingBalancePaise,
            availableBalancePaise: doc.availableBalancePaise,
            reservedBalancePaise: doc.reservedBalancePaise,
            totalWithdrawnPaise: doc.totalWithdrawnPaise,
            totalEarningsPaise: doc.totalEarningsPaise,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            ...(doc.ownerId !== undefined
                ? { ownerId: doc.ownerId.toString() }
                : {}),
        });
    }

    static toTransactionDomain(
        doc: IWalletTransactionDocument
    ): WalletTransaction {
        const metadataRecord = doc.metadata
            ? Object.fromEntries(doc.metadata.entries())
            : undefined;

        return WalletTransaction.create({
            id: doc._id.toString(),
            walletId: doc.walletId.toString(),
            ownerType: doc.ownerType,
            ownerRole: doc.ownerRole,
            ownerKey: doc.ownerKey,
            type: doc.type,
            direction: doc.direction,
            balanceBucket: doc.balanceBucket,
            amountPaise: doc.amountPaise,
            currency: doc.currency,
            previousBalancePaise: doc.previousBalancePaise,
            newBalancePaise: doc.newBalancePaise,
            status: doc.status,
            referenceType: doc.referenceType,
            referenceId: doc.referenceId,
            idempotencyKey: doc.idempotencyKey,
            description: doc.description,
            createdAt: doc.createdAt,
            ...(doc.ownerId !== undefined
                ? { ownerId: doc.ownerId.toString() }
                : {}),
            ...(doc.bookingId !== undefined
                ? { bookingId: doc.bookingId.toString() }
                : {}),
            ...(doc.paymentId !== undefined
                ? { paymentId: doc.paymentId.toString() }
                : {}),
            ...(doc.allocationId !== undefined
                ? { allocationId: doc.allocationId.toString() }
                : {}),
            ...(doc.emergencyRequestId !== undefined
                ? { emergencyRequestId: doc.emergencyRequestId.toString() }
                : {}),
            ...(doc.emergencyPaymentId !== undefined
                ? { emergencyPaymentId: doc.emergencyPaymentId.toString() }
                : {}),
            ...(doc.emergencyAllocationId !== undefined
                ? { emergencyAllocationId: doc.emergencyAllocationId.toString() }
                : {}),
            ...(doc.withdrawalId !== undefined
                ? { withdrawalId: doc.withdrawalId.toString() }
                : {}),
            ...(doc.payoutId !== undefined
                ? { payoutId: doc.payoutId.toString() }
                : {}),
            ...(doc.reversedTransactionId !== undefined
                ? {
                      reversedTransactionId:
                          doc.reversedTransactionId.toString(),
                  }
                : {}),
            ...(metadataRecord !== undefined ? { metadata: metadataRecord } : {}),
        });
    }

    static toTransactionPersistence(entry: WalletTransaction) {
        return {
            walletId: new Types.ObjectId(entry.walletId),
            ownerType: entry.ownerType,
            ownerRole: entry.ownerRole,
            ownerKey: entry.ownerKey,
            type: entry.type,
            direction: entry.direction,
            balanceBucket: entry.balanceBucket,
            amountPaise: entry.amountPaise,
            currency: entry.currency,
            previousBalancePaise: entry.previousBalancePaise,
            newBalancePaise: entry.newBalancePaise,
            status: entry.status,
            referenceType: entry.referenceType,
            referenceId: entry.referenceId,
            idempotencyKey: entry.idempotencyKey,
            description: entry.description,
            ...(entry.ownerId !== undefined && Types.ObjectId.isValid(entry.ownerId)
                ? { ownerId: new Types.ObjectId(entry.ownerId) }
                : {}),
            ...(entry.bookingId !== undefined &&
            Types.ObjectId.isValid(entry.bookingId)
                ? { bookingId: new Types.ObjectId(entry.bookingId) }
                : {}),
            ...(entry.paymentId !== undefined &&
            Types.ObjectId.isValid(entry.paymentId)
                ? { paymentId: new Types.ObjectId(entry.paymentId) }
                : {}),
            ...(entry.allocationId !== undefined &&
            Types.ObjectId.isValid(entry.allocationId)
                ? { allocationId: new Types.ObjectId(entry.allocationId) }
                : {}),
            ...(entry.emergencyRequestId !== undefined &&
            Types.ObjectId.isValid(entry.emergencyRequestId)
                ? {
                      emergencyRequestId: new Types.ObjectId(
                          entry.emergencyRequestId
                      ),
                  }
                : {}),
            ...(entry.emergencyPaymentId !== undefined &&
            Types.ObjectId.isValid(entry.emergencyPaymentId)
                ? {
                      emergencyPaymentId: new Types.ObjectId(
                          entry.emergencyPaymentId
                      ),
                  }
                : {}),
            ...(entry.emergencyAllocationId !== undefined &&
            Types.ObjectId.isValid(entry.emergencyAllocationId)
                ? {
                      emergencyAllocationId: new Types.ObjectId(
                          entry.emergencyAllocationId
                      ),
                  }
                : {}),
            ...(entry.withdrawalId !== undefined &&
            Types.ObjectId.isValid(entry.withdrawalId)
                ? { withdrawalId: new Types.ObjectId(entry.withdrawalId) }
                : {}),
            ...(entry.payoutId !== undefined &&
            Types.ObjectId.isValid(entry.payoutId)
                ? { payoutId: new Types.ObjectId(entry.payoutId) }
                : {}),
            ...(entry.reversedTransactionId !== undefined &&
            Types.ObjectId.isValid(entry.reversedTransactionId)
                ? {
                      reversedTransactionId: new Types.ObjectId(
                          entry.reversedTransactionId
                      ),
                  }
                : {}),
            ...(entry.metadata !== undefined
                ? { metadata: entry.metadata }
                : {}),
        };
    }
}

