import { Types, type QueryFilter } from "mongoose";
import { MechanicReviewMapper } from "../../application/mappers/MechanicReviewMapper.js";
import type {
    AdminReviewReportsFilter,
    IMechanicReviewReportRepository,
    ReporterReviewReportsQuery,
} from "../../domain/repositories/IMechanicReviewReportRepository.js";
import type { MechanicReviewReport } from "../../domain/User/entities/MechanicReviewReport.js";
import type { ReviewReportStatus } from "../../domain/User/Types/ReviewTypes.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import {
    MechanicReviewReportModel,
    type IMechanicReviewReportDocument,
} from "../databases/models/MechanicReviewReportModel.js";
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

export class MongoMechanicReviewReportRepository
    implements IMechanicReviewReportRepository
{
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async create(
        report: MechanicReviewReport,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport> {
        const session = this.getSession(transaction);

        const payload = {
            reviewId: new Types.ObjectId(report.reviewId),
            mechanicId: new Types.ObjectId(report.mechanicId),
            reporterId: new Types.ObjectId(report.reporterId),
            reporterRole: report.reporterRole,
            reason: report.reason,
            ...(report.details !== undefined
                ? { details: report.details }
                : {}),
            status: report.status,
            ...(report.resolvedBy !== undefined
                ? { resolvedBy: new Types.ObjectId(report.resolvedBy) }
                : {}),
            ...(report.resolvedAt !== undefined
                ? { resolvedAt: report.resolvedAt }
                : {}),
            ...(report.resolutionNote !== undefined
                ? { resolutionNote: report.resolutionNote }
                : {}),
        };

        try {
            if (session) {
                const [created] = await MechanicReviewReportModel.create(
                    [payload],
                    { session }
                );
                if (!created) {
                    throw new Error("Failed to create review report");
                }
                return MechanicReviewMapper.toReportDomain(created);
            }

            const created = await MechanicReviewReportModel.create(payload);
            return MechanicReviewMapper.toReportDomain(created);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "You have already reported this review",
                    "DUPLICATE_REVIEW_REPORT"
                );
            }
            throw error;
        }
    }

    async findById(
        reportId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null> {
        if (!Types.ObjectId.isValid(reportId)) {
            return null;
        }

        const session = this.getSession(transaction);
        const query = MechanicReviewReportModel.findById(reportId);
        if (session) {
            query.session(session);
        }

        const doc = await query.exec();
        return doc ? MechanicReviewMapper.toReportDomain(doc) : null;
    }

    async findByReviewAndReporter(
        reviewId: string,
        reporterId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null> {
        if (
            !Types.ObjectId.isValid(reviewId) ||
            !Types.ObjectId.isValid(reporterId)
        ) {
            return null;
        }

        const session = this.getSession(transaction);
        const query = MechanicReviewReportModel.findOne({
            reviewId: new Types.ObjectId(reviewId),
            reporterId: new Types.ObjectId(reporterId),
        });
        if (session) {
            query.session(session);
        }

        const doc = await query.exec();
        return doc ? MechanicReviewMapper.toReportDomain(doc) : null;
    }

    async findByReviewId(
        reviewId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport[]> {
        if (!Types.ObjectId.isValid(reviewId)) {
            return [];
        }

        const session = this.getSession(transaction);
        const query = MechanicReviewReportModel.find({
            reviewId: new Types.ObjectId(reviewId),
        }).sort({ createdAt: -1, _id: -1 });
        if (session) {
            query.session(session);
        }

        const docs = await query.exec();
        return docs.map((doc) => MechanicReviewMapper.toReportDomain(doc));
    }

    async findByReviewIds(
        reviewIds: readonly string[]
    ): Promise<MechanicReviewReport[]> {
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

        const docs = await MechanicReviewReportModel.find({
            reviewId: { $in: validIds },
        })
            .sort({ createdAt: -1, _id: -1 })
            .exec();

        return docs.map((doc) => MechanicReviewMapper.toReportDomain(doc));
    }

    async findReportedReviewIdsByReporter(
        reviewIds: readonly string[],
        reporterId: string
    ): Promise<Set<string>> {
        if (!Types.ObjectId.isValid(reporterId)) {
            return new Set();
        }

        const validReviewIds = Array.from(
            new Set(
                reviewIds
                    .map((id) => id.trim())
                    .filter((id) => Types.ObjectId.isValid(id))
            )
        ).map((id) => new Types.ObjectId(id));

        if (validReviewIds.length === 0) {
            return new Set();
        }

        const docs = await MechanicReviewReportModel.find(
            {
                reviewId: { $in: validReviewIds },
                reporterId: new Types.ObjectId(reporterId),
            },
            { reviewId: 1 }
        ).exec();

        return new Set(docs.map((doc) => doc.reviewId.toString()));
    }

    async findByReporterIdPaginated(
        reporterId: string,
        queryInput: ReporterReviewReportsQuery
    ): Promise<{ reports: MechanicReviewReport[]; total: number }> {
        if (!Types.ObjectId.isValid(reporterId)) {
            return { reports: [], total: 0 };
        }

        const filter: QueryFilter<IMechanicReviewReportDocument> = {
            reporterId: new Types.ObjectId(reporterId),
        };
        if (queryInput.status && queryInput.status !== "all") {
            filter.status = queryInput.status;
        }

        const skip = (queryInput.page - 1) * queryInput.limit;

        const [docs, total] = await Promise.all([
            MechanicReviewReportModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(queryInput.limit)
                .exec(),
            MechanicReviewReportModel.countDocuments(filter).exec(),
        ]);

        return {
            reports: docs.map((doc) => MechanicReviewMapper.toReportDomain(doc)),
            total,
        };
    }

    async countByReporterId(
        reporterId: string
    ): Promise<{ total: number; open: number }> {
        if (!Types.ObjectId.isValid(reporterId)) {
            return { total: 0, open: 0 };
        }

        const reporterObjectId = new Types.ObjectId(reporterId);
        const [total, open] = await Promise.all([
            MechanicReviewReportModel.countDocuments({
                reporterId: reporterObjectId,
            }).exec(),
            MechanicReviewReportModel.countDocuments({
                reporterId: reporterObjectId,
                status: "open",
            }).exec(),
        ]);

        return { total, open };
    }

    async findDistinctReviewIdsWithOpenReports(): Promise<string[]> {
        const ids = await MechanicReviewReportModel.distinct("reviewId", {
            status: "open",
        }).exec();
        return ids.map((id) => id.toString());
    }

    async countOpenReportsByReviewIds(
        reviewIds: readonly string[]
    ): Promise<Map<string, number>> {
        const validIds = Array.from(
            new Set(
                reviewIds
                    .map((id) => id.trim())
                    .filter((id) => Types.ObjectId.isValid(id))
            )
        ).map((id) => new Types.ObjectId(id));

        const counts = new Map<string, number>();
        if (validIds.length === 0) {
            return counts;
        }

        const rows = await MechanicReviewReportModel.aggregate<{
            _id: Types.ObjectId;
            count: number;
        }>([
            {
                $match: {
                    reviewId: { $in: validIds },
                    status: "open",
                },
            },
            {
                $group: {
                    _id: "$reviewId",
                    count: { $sum: 1 },
                },
            },
        ]).exec();

        for (const row of rows) {
            counts.set(row._id.toString(), row.count);
        }
        return counts;
    }

    async findForAdmin(
        filterInput: AdminReviewReportsFilter
    ): Promise<{ reports: MechanicReviewReport[]; total: number }> {
        const filter: QueryFilter<IMechanicReviewReportDocument> = {};

        if (filterInput.status && filterInput.status !== "all") {
            filter.status = filterInput.status;
        }
        if (filterInput.reason && filterInput.reason !== "all") {
            filter.reason = filterInput.reason;
        }
        if (filterInput.reporterRole && filterInput.reporterRole !== "all") {
            filter.reporterRole = filterInput.reporterRole;
        }
        if (filterInput.reviewId) {
            if (!Types.ObjectId.isValid(filterInput.reviewId)) {
                return { reports: [], total: 0 };
            }
            filter.reviewId = new Types.ObjectId(filterInput.reviewId);
        }
        if (filterInput.mechanicId) {
            if (!Types.ObjectId.isValid(filterInput.mechanicId)) {
                return { reports: [], total: 0 };
            }
            filter.mechanicId = new Types.ObjectId(filterInput.mechanicId);
        }
        if (filterInput.fromDate || filterInput.toDate) {
            const createdAtRange: Record<string, Date> = {};
            if (filterInput.fromDate) {
                createdAtRange.$gte = filterInput.fromDate;
            }
            if (filterInput.toDate) {
                createdAtRange.$lt = filterInput.toDate;
            }
            filter.createdAt = createdAtRange;
        }

        const skip = (filterInput.page - 1) * filterInput.limit;

        const [docs, total] = await Promise.all([
            MechanicReviewReportModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(filterInput.limit)
                .exec(),
            MechanicReviewReportModel.countDocuments(filter).exec(),
        ]);

        return {
            reports: docs.map((doc) => MechanicReviewMapper.toReportDomain(doc)),
            total,
        };
    }

    async updateResolution(
        report: MechanicReviewReport,
        expectedStatus?: ReviewReportStatus,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null> {
        if (!report.id || !Types.ObjectId.isValid(report.id)) {
            return null;
        }

        const session = this.getSession(transaction);
        const filter: QueryFilter<IMechanicReviewReportDocument> = {
            _id: new Types.ObjectId(report.id),
            ...(expectedStatus !== undefined ? { status: expectedStatus } : {}),
        };

        const updated = await MechanicReviewReportModel.findOneAndUpdate(
            filter,
            {
                $set: {
                    status: report.status,
                    ...(report.resolvedBy
                        ? { resolvedBy: new Types.ObjectId(report.resolvedBy) }
                        : {}),
                    ...(report.resolvedAt
                        ? { resolvedAt: report.resolvedAt }
                        : {}),
                    ...(report.resolutionNote !== undefined
                        ? { resolutionNote: report.resolutionNote }
                        : {}),
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return updated ? MechanicReviewMapper.toReportDomain(updated) : null;
    }

    async resolveOpenReportsForReview(
        reviewId: string,
        resolvedBy: string,
        resolution: Extract<ReviewReportStatus, "dismissed" | "action_taken">,
        resolutionNote?: string,
        resolvedAt: Date = new Date(),
        transaction?: ITransactionContext
    ): Promise<number> {
        if (
            !Types.ObjectId.isValid(reviewId) ||
            !Types.ObjectId.isValid(resolvedBy)
        ) {
            return 0;
        }

        const session = this.getSession(transaction);
        const result = await MechanicReviewReportModel.updateMany(
            {
                reviewId: new Types.ObjectId(reviewId),
                status: "open",
            },
            {
                $set: {
                    status: resolution,
                    resolvedBy: new Types.ObjectId(resolvedBy),
                    resolvedAt,
                    ...(resolutionNote !== undefined
                        ? { resolutionNote }
                        : {}),
                },
            },
            session ? { session } : undefined
        ).exec();

        return result.modifiedCount;
    }

    async countByStatus(): Promise<{
        open: number;
        dismissed: number;
        actionTaken: number;
    }> {
        const [open, dismissed, actionTaken] = await Promise.all([
            MechanicReviewReportModel.countDocuments({ status: "open" }).exec(),
            MechanicReviewReportModel.countDocuments({
                status: "dismissed",
            }).exec(),
            MechanicReviewReportModel.countDocuments({
                status: "action_taken",
            }).exec(),
        ]);

        return {
            open,
            dismissed,
            actionTaken,
        };
    }
}

