import { Types } from "mongoose";
import {
    MechanicBankAccount,
    type BankVerificationHistoryEntry,
} from "../../domain/User/entities/MechanicBankAccount.js";
import type {
    AdminBankSubmissionsQuery,
    IMechanicBankAccountRepository,
    PaginatedMechanicBankAccounts,
    UpdateBankReviewPersistenceData,
    UpsertMechanicBankPersistenceData,
} from "../../domain/repositories/IMechanicBankAccountRepository.js";
import {
    MechanicBankAccountModel,
    type MechanicBankAccountDocument,
} from "../databases/models/MechanicBankAccountModel.js";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class MongoMechanicBankAccountRepository
    implements IMechanicBankAccountRepository
{
    private toDomain(doc: MechanicBankAccountDocument): MechanicBankAccount {
        const history: BankVerificationHistoryEntry[] = (
            doc.verificationHistory ?? []
        ).map((entry) => ({
            mechanicId: entry.mechanicId.toString(),
            previousStatus: entry.previousStatus ?? null,
            newStatus: entry.newStatus,
            timestamp: new Date(entry.timestamp),
            ...(entry.adminId !== undefined
                ? { adminId: entry.adminId.toString() }
                : {}),
            ...(entry.reason !== undefined ? { reason: entry.reason } : {}),
        }));

        return new MechanicBankAccount({
            id: doc._id.toString(),
            mechanicId: doc.mechanicId.toString(),
            accountHolderName: doc.accountHolderName,
            bankName: doc.bankName,
            encryptedAccountNumber: doc.encryptedAccountNumber,
            accountLast4: doc.accountLast4,
            maskedAccountNumber: doc.maskedAccountNumber,
            ifscCode: doc.ifscCode,
            status: doc.status,
            verificationHistory: history,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            ...(doc.upiId !== undefined ? { upiId: doc.upiId } : {}),
            ...(doc.rejectionReason !== undefined
                ? { rejectionReason: doc.rejectionReason }
                : {}),
            ...(doc.reviewedBy !== undefined
                ? { reviewedBy: doc.reviewedBy.toString() }
                : {}),
            ...(doc.reviewedAt !== undefined
                ? { reviewedAt: new Date(doc.reviewedAt) }
                : {}),
        });
    }

    async findByMechanicId(
        mechanicId: string
    ): Promise<MechanicBankAccount | null> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return null;
        }
        const doc = await MechanicBankAccountModel.findOne({
            mechanicId: new Types.ObjectId(mechanicId),
        }).exec();
        return doc ? this.toDomain(doc) : null;
    }

    async findById(
        bankAccountId: string
    ): Promise<MechanicBankAccount | null> {
        if (!Types.ObjectId.isValid(bankAccountId)) {
            return null;
        }
        const doc = await MechanicBankAccountModel.findById(bankAccountId).exec();
        return doc ? this.toDomain(doc) : null;
    }

    async upsertByMechanicId(
        data: UpsertMechanicBankPersistenceData
    ): Promise<MechanicBankAccount> {
        const mechanicObjId = new Types.ObjectId(data.mechanicId);
        const setFields: Record<string, unknown> = {
            mechanicId: mechanicObjId,
            accountHolderName: data.accountHolderName,
            bankName: data.bankName,
            encryptedAccountNumber: data.encryptedAccountNumber,
            accountLast4: data.accountLast4,
            maskedAccountNumber: data.maskedAccountNumber,
            ifscCode: data.ifscCode,
            status: data.status,
        };

        const unsetFields: Record<string, ""> = {
            reviewedBy: "",
            reviewedAt: "",
            rejectionReason: "",
        };

        if (data.upiId !== undefined) {
            setFields.upiId = data.upiId;
        } else {
            unsetFields.upiId = "";
        }

        const historySubdoc = {
            mechanicId: new Types.ObjectId(data.historyEntry.mechanicId),
            previousStatus: data.historyEntry.previousStatus,
            newStatus: data.historyEntry.newStatus,
            timestamp: data.historyEntry.timestamp,
            ...(data.historyEntry.reason !== undefined
                ? { reason: data.historyEntry.reason }
                : {}),
        };

        const doc = await MechanicBankAccountModel.findOneAndUpdate(
            { mechanicId: mechanicObjId },
            {
                $set: setFields,
                $unset: unsetFields,
                $push: { verificationHistory: historySubdoc },
            },
            {
                upsert: true,
                new: true,
                setDefaultsOnInsert: true,
            }
        ).exec();

        if (!doc) {
            throw new Error("Failed to persist mechanic bank account details");
        }

        return this.toDomain(doc);
    }

    async updateReviewDecision(
        data: UpdateBankReviewPersistenceData
    ): Promise<MechanicBankAccount | null> {
        if (!Types.ObjectId.isValid(data.bankAccountId)) {
            return null;
        }

        const setFields: Record<string, unknown> = {
            status: data.status,
            reviewedBy: new Types.ObjectId(data.reviewedBy),
            reviewedAt: data.reviewedAt,
        };

        const unsetFields: Record<string, ""> = {};
        if (data.clearRejectionReason) {
            unsetFields.rejectionReason = "";
        } else if (data.rejectionReason !== undefined) {
            setFields.rejectionReason = data.rejectionReason;
        }

        const historySubdoc = {
            mechanicId: new Types.ObjectId(data.historyEntry.mechanicId),
            ...(data.historyEntry.adminId !== undefined
                ? { adminId: new Types.ObjectId(data.historyEntry.adminId) }
                : {}),
            previousStatus: data.historyEntry.previousStatus,
            newStatus: data.historyEntry.newStatus,
            ...(data.historyEntry.reason !== undefined
                ? { reason: data.historyEntry.reason }
                : {}),
            timestamp: data.historyEntry.timestamp,
        };

        const updateQuery: Record<string, unknown> = {
            $set: setFields,
            $push: { verificationHistory: historySubdoc },
        };
        if (Object.keys(unsetFields).length > 0) {
            updateQuery.$unset = unsetFields;
        }

        const doc = await MechanicBankAccountModel.findByIdAndUpdate(
            data.bankAccountId,
            updateQuery,
            { new: true }
        ).exec();

        return doc ? this.toDomain(doc) : null;
    }

    async findAdminSubmissions(
        query: AdminBankSubmissionsQuery
    ): Promise<PaginatedMechanicBankAccounts> {
        const filter: Record<string, unknown> = {};

        if (query.status !== undefined) {
            filter.status = query.status;
        }

        if (query.search && query.search.trim() !== "") {
            const safePattern = new RegExp(escapeRegex(query.search.trim()), "i");
            const orConditions: Record<string, unknown>[] = [
                { accountHolderName: safePattern },
                { bankName: safePattern },
                { ifscCode: safePattern },
                { accountLast4: safePattern },
            ];

            if (query.matchedMechanicIds && query.matchedMechanicIds.length > 0) {
                const validIds = query.matchedMechanicIds
                    .filter((id) => Types.ObjectId.isValid(id))
                    .map((id) => new Types.ObjectId(id));
                if (validIds.length > 0) {
                    orConditions.push({ mechanicId: { $in: validIds } });
                }
            }

            filter.$or = orConditions;
        }

        const safePage = Math.max(1, query.page);
        const safeLimit = Math.min(50, Math.max(1, query.limit));
        const skip = (safePage - 1) * safeLimit;

        const [docs, total] = await Promise.all([
            MechanicBankAccountModel.find(filter)
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(safeLimit)
                .exec(),
            MechanicBankAccountModel.countDocuments(filter).exec(),
        ]);

        return {
            items: docs.map((doc) => this.toDomain(doc)),
            total,
            page: safePage,
            limit: safeLimit,
        };
    }
}
