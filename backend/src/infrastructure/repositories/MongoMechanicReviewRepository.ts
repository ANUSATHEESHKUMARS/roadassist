import { Types, type PipelineStage, type QueryFilter } from "mongoose";
import { MechanicReviewMapper } from "../../application/mappers/MechanicReviewMapper.js";
import type {
    AdminReviewsQuery,
    AggregatedPublishedRatingStats,
    IMechanicReviewRepository,
    MechanicWrittenReviewPreview,
    PublishedMechanicReviewsQuery,
    ReviewServiceReference,
} from "../../domain/repositories/IMechanicReviewRepository.js";
import type { MechanicReview } from "../../domain/User/entities/MechanicReview.js";
import {
    createEmptyRatingDistribution,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../../domain/User/Types/ReviewTypes.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import {
    MechanicReviewModel,
    type IMechanicReviewDocument,
} from "../databases/models/MechanicReviewModel.js";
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

export class MongoMechanicReviewRepository
    implements IMechanicReviewRepository
{
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async create(
        review: MechanicReview,
        transaction?: ITransactionContext
    ): Promise<MechanicReview> {
        const session = this.getSession(transaction);

        const payload = {
            mechanicId: new Types.ObjectId(review.mechanicId),
            customerId: new Types.ObjectId(review.customerId),
            serviceType: review.serviceType,
            serviceId: new Types.ObjectId(review.serviceId),
            rating: review.rating,
            ...(review.comment !== undefined
                ? { comment: review.comment }
                : {}),
            feedbackTags: review.feedbackTags,
            status: review.status,
            ...(review.editedAt !== undefined
                ? { editedAt: review.editedAt }
                : {}),
            ...(review.moderationReason !== undefined
                ? { moderationReason: review.moderationReason }
                : {}),
            ...(review.moderatedBy !== undefined
                ? { moderatedBy: new Types.ObjectId(review.moderatedBy) }
                : {}),
            ...(review.moderatedAt !== undefined
                ? { moderatedAt: review.moderatedAt }
                : {}),
            moderationHistory: review.moderationHistory.map((entry) => ({
                action: entry.action,
                previousStatus: entry.previousStatus,
                newStatus: entry.newStatus,
                moderatedBy: new Types.ObjectId(entry.moderatedBy),
                reason: entry.reason,
                moderatedAt: entry.moderatedAt,
            })),
        };

        try {
            if (session) {
                const [created] = await MechanicReviewModel.create([payload], {
                    session,
                });
                if (!created) {
                    throw new Error("Failed to persist mechanic review");
                }
                return MechanicReviewMapper.toReviewDomain(created);
            }

            const created = await MechanicReviewModel.create(payload);
            return MechanicReviewMapper.toReviewDomain(created);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "A review has already been submitted for this service",
                    "DUPLICATE_SERVICE_REVIEW"
                );
            }
            throw error;
        }
    }

    async findById(
        reviewId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null> {
        if (!Types.ObjectId.isValid(reviewId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const query = MechanicReviewModel.findById(reviewId);
        if (session) {
            query.session(session);
        }

        const doc = await query.exec();
        return doc ? MechanicReviewMapper.toReviewDomain(doc) : null;
    }

    async findByIds(reviewIds: readonly string[]): Promise<MechanicReview[]> {
        const validIds = Array.from(
            new Set(
                reviewIds
                    .map((id) => id.trim())
                    .filter((id) => Types.ObjectId.isValid(id))
            )
        ).map((id) => new Types.ObjectId(id));

        if (validIds.length === 0) {
            return [];
        }

        const docs = await MechanicReviewModel.find({
            _id: { $in: validIds },
        }).exec();

        return docs.map((doc) => MechanicReviewMapper.toReviewDomain(doc));
    }

    async findByServiceReference(
        serviceType: ReviewServiceType,
        serviceId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null> {
        if (!Types.ObjectId.isValid(serviceId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const query = MechanicReviewModel.findOne({
            serviceType,
            serviceId: new Types.ObjectId(serviceId),
        });
        if (session) {
            query.session(session);
        }

        const doc = await query.exec();
        return doc ? MechanicReviewMapper.toReviewDomain(doc) : null;
    }

    async findPublishedByMechanicPaginated(
        queryInput: PublishedMechanicReviewsQuery
    ): Promise<{ reviews: MechanicReview[]; total: number }> {
        if (!Types.ObjectId.isValid(queryInput.mechanicId)) {
            return { reviews: [], total: 0 };
        }

        const filter: QueryFilter<IMechanicReviewDocument> = {
            mechanicId: new Types.ObjectId(queryInput.mechanicId),
            status: "published",
        };

        if (queryInput.rating !== undefined) {
            filter.rating = queryInput.rating;
        }

        if (queryInput.serviceType !== undefined) {
            filter.serviceType = queryInput.serviceType;
        }

        if (queryInput.writtenOnly === true) {
            filter.comment = { $exists: true, $type: "string", $regex: /\S/ };
        }

        const sortSpec: Record<string, 1 | -1> =
            queryInput.sortBy === "highest"
                ? { rating: -1, createdAt: -1, _id: -1 }
                : queryInput.sortBy === "lowest"
                  ? { rating: 1, createdAt: -1, _id: -1 }
                  : { createdAt: -1, _id: -1 };

        const skip = (queryInput.page - 1) * queryInput.limit;

        const [docs, total] = await Promise.all([
            MechanicReviewModel.find(filter)
                .sort(sortSpec)
                .skip(skip)
                .limit(queryInput.limit)
                .exec(),
            MechanicReviewModel.countDocuments(filter).exec(),
        ]);

        return {
            reviews: docs.map((doc) =>
                MechanicReviewMapper.toReviewDomain(doc)
            ),
            total,
        };
    }

    async findByCustomerIdPaginated(
        customerId: string,
        page: number,
        limit: number
    ): Promise<{ reviews: MechanicReview[]; total: number }> {
        if (!Types.ObjectId.isValid(customerId)) {
            return { reviews: [], total: 0 };
        }

        const filter: QueryFilter<IMechanicReviewDocument> = {
            customerId: new Types.ObjectId(customerId),
        };
        const skip = (page - 1) * limit;

        const [docs, total] = await Promise.all([
            MechanicReviewModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .exec(),
            MechanicReviewModel.countDocuments(filter).exec(),
        ]);

        return {
            reviews: docs.map((doc) =>
                MechanicReviewMapper.toReviewDomain(doc)
            ),
            total,
        };
    }

    async findByServiceReferences(
        references: readonly ReviewServiceReference[]
    ): Promise<MechanicReview[]> {
        const validPairs = references
            .filter((ref) => Types.ObjectId.isValid(ref.serviceId))
            .map((ref) => ({
                serviceType: ref.serviceType,
                serviceId: new Types.ObjectId(ref.serviceId),
            }));

        if (validPairs.length === 0) {
            return [];
        }

        const docs = await MechanicReviewModel.find({
            $or: validPairs,
        }).exec();

        return docs.map((doc) => MechanicReviewMapper.toReviewDomain(doc));
    }

    async findLatestPublishedWrittenPreviewsByMechanicIds(
        mechanicIds: readonly string[]
    ): Promise<Map<string, MechanicWrittenReviewPreview>> {
        const validObjectIds = Array.from(
            new Set(
                mechanicIds
                    .map((id) => id.trim())
                    .filter((id) => Types.ObjectId.isValid(id))
            )
        ).map((id) => new Types.ObjectId(id));

        const previews = new Map<string, MechanicWrittenReviewPreview>();
        if (validObjectIds.length === 0) {
            return previews;
        }

        const pipeline: PipelineStage[] = [
            {
                $match: {
                    mechanicId: { $in: validObjectIds },
                    status: "published",
                    comment: { $exists: true, $type: "string", $regex: /\S/ },
                },
            },
            {
                $sort: { createdAt: -1, _id: -1 },
            },
            {
                $group: {
                    _id: "$mechanicId",
                    latest: {
                        $first: {
                            _id: "$_id",
                            mechanicId: "$mechanicId",
                            customerId: "$customerId",
                            serviceType: "$serviceType",
                            rating: "$rating",
                            comment: "$comment",
                            createdAt: "$createdAt",
                            editedAt: "$editedAt",
                        },
                    },
                },
            },
            {
                $replaceRoot: {
                    newRoot: "$latest",
                },
            },
        ];

        const rows = await MechanicReviewModel.aggregate<{
            _id: Types.ObjectId;
            mechanicId: Types.ObjectId;
            customerId: Types.ObjectId;
            serviceType: ReviewServiceType;
            rating: StarValue;
            comment: string;
            createdAt: Date;
            editedAt?: Date;
        }>(pipeline).exec();

        for (const row of rows) {
            const mechanicId = row.mechanicId.toString();
            previews.set(mechanicId, {
                id: row._id.toString(),
                mechanicId,
                customerId: row.customerId.toString(),
                serviceType: row.serviceType,
                rating: row.rating,
                comment: row.comment,
                createdAt: row.createdAt,
                ...(row.editedAt ? { editedAt: row.editedAt } : {}),
            });
        }

        return previews;
    }

    async updateContent(
        review: MechanicReview,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null> {
        if (!review.id || !Types.ObjectId.isValid(review.id)) {
            return null;
        }

        const session = this.getSession(transaction);
        const setPayload: Record<string, unknown> = {
            rating: review.rating,
            feedbackTags: review.feedbackTags,
            ...(review.editedAt !== undefined
                ? { editedAt: review.editedAt }
                : {}),
            ...(review.comment !== undefined
                ? { comment: review.comment }
                : {}),
        };

        const updateQuery: Record<string, unknown> = {
            $set: setPayload,
            ...(review.comment === undefined ? { $unset: { comment: "" } } : {}),
        };

        const updated = await MechanicReviewModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(review.id),
                customerId: new Types.ObjectId(review.customerId),
                status: "published",
            },
            updateQuery,
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return updated ? MechanicReviewMapper.toReviewDomain(updated) : null;
    }

    async updateModerationStatus(
        review: MechanicReview,
        expectedPreviousStatus: ReviewStatus,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null> {
        if (!review.id || !Types.ObjectId.isValid(review.id)) {
            return null;
        }

        const session = this.getSession(transaction);
        const updated = await MechanicReviewModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(review.id),
                status: expectedPreviousStatus,
            },
            {
                $set: {
                    status: review.status,
                    moderationReason: review.moderationReason,
                    moderatedBy: review.moderatedBy
                        ? new Types.ObjectId(review.moderatedBy)
                        : undefined,
                    moderatedAt: review.moderatedAt,
                    moderationHistory: review.moderationHistory.map((entry) => ({
                        action: entry.action,
                        previousStatus: entry.previousStatus,
                        newStatus: entry.newStatus,
                        moderatedBy: new Types.ObjectId(entry.moderatedBy),
                        reason: entry.reason,
                        moderatedAt: entry.moderatedAt,
                        ...(entry.associatedReportId !== undefined
                            ? {
                                  associatedReportId: new Types.ObjectId(
                                      entry.associatedReportId
                                  ),
                              }
                            : {}),
                    })),
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return updated ? MechanicReviewMapper.toReviewDomain(updated) : null;
    }

    async aggregatePublishedStatsByMechanic(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<AggregatedPublishedRatingStats> {
        const emptyDistribution = createEmptyRatingDistribution();

        if (!Types.ObjectId.isValid(mechanicId)) {
            return {
                mechanicId,
                ratingSum: 0,
                totalRatings: 0,
                ratingDistribution: emptyDistribution,
            };
        }

        const session = this.getSession(transaction);
        const pipeline: PipelineStage[] = [
            {
                $match: {
                    mechanicId: new Types.ObjectId(mechanicId),
                    status: "published",
                },
            },
            {
                $group: {
                    _id: "$rating",
                    count: { $sum: 1 },
                    latestCreatedAt: { $max: "$createdAt" },
                },
            },
        ];

        const aggregation = MechanicReviewModel.aggregate<{
            _id: number;
            count: number;
            latestCreatedAt?: Date;
        }>(pipeline);

        if (session) {
            aggregation.session(session);
        }

        const rows = await aggregation.exec();

        let totalRatings = 0;
        let ratingSum = 0;
        let lastReviewAt: Date | undefined;

        for (const row of rows) {
            const star = row._id;
            const count = row.count;
            if (star === 1 || star === 2 || star === 3 || star === 4 || star === 5) {
                emptyDistribution[star] = count;
                totalRatings += count;
                ratingSum += star * count;
            }
            if (
                row.latestCreatedAt instanceof Date &&
                (!lastReviewAt ||
                    row.latestCreatedAt.getTime() > lastReviewAt.getTime())
            ) {
                lastReviewAt = row.latestCreatedAt;
            }
        }

        return {
            mechanicId,
            ratingSum,
            totalRatings,
            ratingDistribution: emptyDistribution,
            ...(lastReviewAt ? { lastReviewAt } : {}),
        };
    }

    async countPublishedWrittenByMechanic(mechanicId: string): Promise<number> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return 0;
        }

        return MechanicReviewModel.countDocuments({
            mechanicId: new Types.ObjectId(mechanicId),
            status: "published",
            comment: { $exists: true, $type: "string", $regex: /\S/ },
        }).exec();
    }

    async findForAdmin(
        queryInput: AdminReviewsQuery
    ): Promise<{ reviews: MechanicReview[]; total: number }> {
        const filter: QueryFilter<IMechanicReviewDocument> = {};
        const andClauses: QueryFilter<IMechanicReviewDocument>[] = [];

        if (queryInput.status && queryInput.status !== "all") {
            filter.status = queryInput.status;
        }

        if (queryInput.serviceType && queryInput.serviceType !== "all") {
            filter.serviceType = queryInput.serviceType;
        }

        if (queryInput.mechanicId) {
            if (!Types.ObjectId.isValid(queryInput.mechanicId)) {
                return { reviews: [], total: 0 };
            }
            filter.mechanicId = new Types.ObjectId(queryInput.mechanicId);
        }

        if (queryInput.customerId) {
            if (!Types.ObjectId.isValid(queryInput.customerId)) {
                return { reviews: [], total: 0 };
            }
            filter.customerId = new Types.ObjectId(queryInput.customerId);
        }

        if (queryInput.matchedUserIds !== undefined) {
            const matchedObjectIds = queryInput.matchedUserIds
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            if (matchedObjectIds.length === 0) {
                return { reviews: [], total: 0 };
            }
            andClauses.push({
                $or: [
                    { mechanicId: { $in: matchedObjectIds } },
                    { customerId: { $in: matchedObjectIds } },
                ],
            });
        }

        if (queryInput.rating !== undefined) {
            filter.rating = queryInput.rating;
        } else if (
            queryInput.minRating !== undefined ||
            queryInput.maxRating !== undefined
        ) {
            const ratingRange: Record<string, number> = {};
            if (queryInput.minRating !== undefined) {
                ratingRange.$gte = queryInput.minRating;
            }
            if (queryInput.maxRating !== undefined) {
                ratingRange.$lte = queryInput.maxRating;
            }
            filter.rating = ratingRange;
        }

        if (queryInput.hasOpenReports === true) {
            const openIds = (queryInput.openReportReviewIds ?? [])
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            if (openIds.length === 0) {
                return { reviews: [], total: 0 };
            }
            andClauses.push({ _id: { $in: openIds } });
        } else if (queryInput.hasOpenReports === false) {
            const openIds = (queryInput.openReportReviewIds ?? [])
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            if (openIds.length > 0) {
                andClauses.push({ _id: { $nin: openIds } });
            }
        }

        if (queryInput.reviewIds !== undefined) {
            const validIds = queryInput.reviewIds
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            andClauses.push({ _id: { $in: validIds } });
        }

        if (queryInput.fromDate || queryInput.toDate) {
            const createdAtRange: Record<string, Date> = {};
            if (queryInput.fromDate) {
                createdAtRange.$gte = queryInput.fromDate;
            }
            if (queryInput.toDate) {
                createdAtRange.$lt = queryInput.toDate;
            }
            filter.createdAt = createdAtRange;
        }

        if (andClauses.length > 0) {
            filter.$and = andClauses;
        }

        const sortSpec: Record<string, 1 | -1> =
            queryInput.sortBy === "oldest"
                ? { createdAt: 1, _id: 1 }
                : queryInput.sortBy === "highest_rating"
                  ? { rating: -1, createdAt: -1, _id: -1 }
                  : queryInput.sortBy === "lowest_rating"
                    ? { rating: 1, createdAt: -1, _id: -1 }
                    : { createdAt: -1, _id: -1 };

        const skip = (queryInput.page - 1) * queryInput.limit;

        const [docs, total] = await Promise.all([
            MechanicReviewModel.find(filter)
                .sort(sortSpec)
                .skip(skip)
                .limit(queryInput.limit)
                .exec(),
            MechanicReviewModel.countDocuments(filter).exec(),
        ]);

        return {
            reviews: docs.map((doc) =>
                MechanicReviewMapper.toReviewDomain(doc)
            ),
            total,
        };
    }

    async countByStatus(): Promise<{
        total: number;
        published: number;
        hidden: number;
    }> {
        const [published, hidden] = await Promise.all([
            MechanicReviewModel.countDocuments({ status: "published" }).exec(),
            MechanicReviewModel.countDocuments({ status: "hidden" }).exec(),
        ]);

        return {
            total: published + hidden,
            published,
            hidden,
        };
    }
}

