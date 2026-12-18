import { Types } from "mongoose";
import { MechanicReviewMapper } from "../../application/mappers/MechanicReviewMapper.js";
import type { IMechanicRatingSummaryRepository } from "../../domain/repositories/IMechanicRatingSummaryRepository.js";
import type { MechanicRatingSummary } from "../../domain/User/entities/MechanicRatingSummary.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { MechanicRatingSummaryModel } from "../databases/models/MechanicRatingSummaryModel.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";

function isDuplicateKeyError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) {
        return false;
    }

    const record = error as { code?: unknown; cause?: unknown };
    if (record.code === 11000) {
        return true;
    }

    return record.cause ? isDuplicateKeyError(record.cause) : false;
}

export class MongoMechanicRatingSummaryRepository
    implements IMechanicRatingSummaryRepository
{
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async findByMechanicId(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicRatingSummary | null> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const query = MechanicRatingSummaryModel.findOne({
            mechanicId: new Types.ObjectId(mechanicId),
        });
        if (session) {
            query.session(session);
        }

        const doc = await query.exec();
        return doc ? MechanicReviewMapper.toSummaryDomain(doc) : null;
    }

    async findByMechanicIds(
        mechanicIds: readonly string[]
    ): Promise<Map<string, MechanicRatingSummary>> {
        const validObjectIds = Array.from(
            new Set(
                mechanicIds
                    .map((id) => id.trim())
                    .filter((id) => Types.ObjectId.isValid(id))
            )
        ).map((id) => new Types.ObjectId(id));

        const summaryMap = new Map<string, MechanicRatingSummary>();
        if (validObjectIds.length === 0) {
            return summaryMap;
        }

        const docs = await MechanicRatingSummaryModel.find({
            mechanicId: { $in: validObjectIds },
        }).exec();

        for (const doc of docs) {
            const entity = MechanicReviewMapper.toSummaryDomain(doc);
            summaryMap.set(entity.mechanicId, entity);
        }

        return summaryMap;
    }

    async upsertSummary(
        summary: MechanicRatingSummary,
        transaction?: ITransactionContext
    ): Promise<MechanicRatingSummary> {
        const mechanicObjectId = new Types.ObjectId(summary.mechanicId);
        const session = this.getSession(transaction);

        const setFields: Record<string, unknown> = {
            ratingSum: summary.ratingSum,
            totalRatings: summary.totalRatings,
            averageRating: summary.averageRating,
            ratingDistribution: summary.ratingDistribution,
            ...(summary.lastReviewAt !== undefined
                ? { lastReviewAt: summary.lastReviewAt }
                : {}),
        };

        const updatePayload: Record<string, unknown> = {
            $set: setFields,
            ...(summary.lastReviewAt === undefined
                ? { $unset: { lastReviewAt: "" } }
                : {}),
        };

        try {
            const updated = await MechanicRatingSummaryModel.findOneAndUpdate(
                { mechanicId: mechanicObjectId },
                updatePayload,
                {
                    upsert: true,
                    new: true,
                    runValidators: true,
                    setDefaultsOnInsert: true,
                    ...(session ? { session } : {}),
                }
            ).exec();

            if (!updated) {
                throw new Error("Failed to upsert mechanic rating summary");
            }

            return MechanicReviewMapper.toSummaryDomain(updated);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                if (!session) {
                    const retried =
                        await MechanicRatingSummaryModel.findOneAndUpdate(
                            { mechanicId: mechanicObjectId },
                            updatePayload,
                            {
                                upsert: false,
                                new: true,
                                runValidators: true,
                            }
                        ).exec();
                    if (retried) {
                        return MechanicReviewMapper.toSummaryDomain(retried);
                    }
                }

                // Distinguish concurrent summary initialization from duplicate service review
                throw new ResourceConflictError(
                    "Concurrent rating summary initialization conflict; retry transaction",
                    "RATING_SUMMARY_UPSERT_CONFLICT"
                );
            }
            throw error;
        }
    }
}

