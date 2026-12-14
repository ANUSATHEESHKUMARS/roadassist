import { Types } from "mongoose";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import {
    AdminApplicationMapper,
    type AdminApplicationPersistenceRecord,
} from "../../application/mappers/AdminApplicationMapper.ts";
import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import { ACTIVE_ADMIN_APPLICATION_STATUSES } from "../../domain/adminApplication/AdminApplicationStatus.ts";
import type {
    AdminApplicationStatsCounts,
    ApprovePendingApplicationParams,
    IAdminApplicationRepository,
    ListAdminApplicationsForReviewParams,
    PaginatedAdminApplicationsResult,
    RejectPendingApplicationParams,
} from "../../domain/repositories/IAdminApplicationRepository.ts";

function escapeRegexLiteral(input: string): string {
    return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.ts";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.ts";
import { AdminApplicationModel } from "../databases/models/AdminApplicationModel.ts";

function isMongoDuplicateKeyError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) {
        return false;
    }

    const record = error as { code?: unknown; cause?: unknown };
    if (record.code === 11000) {
        return true;
    }

    return record.cause ? isMongoDuplicateKeyError(record.cause) : false;
}

function resolveDuplicateKeyConflictError(error: unknown): AppError {
    if (typeof error === "object" && error !== null) {
        const record = error as {
            keyPattern?: Record<string, unknown>;
            message?: unknown;
            cause?: unknown;
        };
        const hasIdentityDocKey =
            (record.keyPattern && "identityDocumentId" in record.keyPattern) ||
            (typeof record.message === "string" &&
                record.message.includes("identityDocumentId"));
        if (hasIdentityDocKey) {
            return new AppError(
                "Identity document is already attached to another application",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
            );
        }
        if (record.cause) {
            return resolveDuplicateKeyConflictError(record.cause);
        }
    }

    return new AppError(
        "An active Admin application already exists for this account",
        HttpStatusCode.CONFILCT,
        "ADMIN_APPLICATION_ALREADY_EXISTS"
    );
}

export class MongoAdminApplicationRepository
    implements IAdminApplicationRepository
{
    async create(
        application: AdminApplication,
        transaction?: ITransactionContext
    ): Promise<AdminApplication> {
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        try {
            const payload = {
                userId: new Types.ObjectId(application.userId),
                applicantFullName: application.applicantFullName,
                applicantEmail: application.applicantEmail,
                applicantPhoneNumber: application.applicantPhoneNumber,
                address: application.address,
                occupation: application.occupation,
                ...(application.managementExperience !== undefined
                    ? { managementExperience: application.managementExperience }
                    : {}),
                motivation: application.motivation,
                identityDocumentId: new Types.ObjectId(
                    application.identityDocumentId
                ),
                identityDocumentType: application.identityDocumentType,
                termsAccepted: application.termsAccepted,
                termsAcceptedAt: application.termsAcceptedAt,
                termsVersion: application.termsVersion,
                status: application.status,
            };

            const createdDocs = await AdminApplicationModel.create(
                [payload],
                session ? { session } : {}
            );
            const createdDoc = createdDocs[0];
            if (!createdDoc) {
                throw new Error("Failed to persist Admin application");
            }

            return AdminApplicationMapper.applicationToEntity(
                createdDoc as AdminApplicationPersistenceRecord
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw resolveDuplicateKeyConflictError(error);
            }
            if (
                typeof error === "object" &&
                error !== null &&
                "name" in error &&
                (error as { name?: unknown }).name === "ValidationError"
            ) {
                throw new BadRequest(
                    "Invalid Admin application data",
                    "INVALID_APPLICATION_FIELD"
                );
            }
            throw error;
        }
    }

    async findById(id: string): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const doc = await AdminApplicationModel.findById(id).lean().exec();
        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            doc as AdminApplicationPersistenceRecord
        );
    }

    async findByIdAndUserId(
        id: string,
        userId: string
    ): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminApplicationModel.findOne({
            _id: new Types.ObjectId(id),
            userId: new Types.ObjectId(userId),
        })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            doc as AdminApplicationPersistenceRecord
        );
    }

    async findActiveByUserId(userId: string): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminApplicationModel.findOne({
            userId: new Types.ObjectId(userId),
            status: { $in: ACTIVE_ADMIN_APPLICATION_STATUSES },
        })
            .sort({ createdAt: -1, _id: -1 })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            doc as AdminApplicationPersistenceRecord
        );
    }

    async findLatestByUserId(userId: string): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminApplicationModel.findOne({
            userId: new Types.ObjectId(userId),
        })
            .sort({ createdAt: -1, _id: -1 })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            doc as AdminApplicationPersistenceRecord
        );
    }

    async findLatestRejectedByUserId(
        userId: string
    ): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminApplicationModel.findOne({
            userId: new Types.ObjectId(userId),
            status: "rejected",
        })
            .sort({ reviewedAt: -1, _id: -1 })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            doc as AdminApplicationPersistenceRecord
        );
    }

    async findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedAdminApplicationsResult> {
        if (!Types.ObjectId.isValid(userId)) {
            return { applications: [], total: 0 };
        }

        const filter = { userId: new Types.ObjectId(userId) };
        const skip = (page - 1) * limit;

        const [docs, total] = await Promise.all([
            AdminApplicationModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),
            AdminApplicationModel.countDocuments(filter).exec(),
        ]);

        return {
            applications: docs.map((doc) =>
                AdminApplicationMapper.applicationToEntity(
                    doc as AdminApplicationPersistenceRecord
                )
            ),
            total,
        };
    }

    async withdrawPendingByOwner(
        applicationId: string,
        userId: string,
        withdrawnAt: Date
    ): Promise<AdminApplication | null> {
        if (
            !Types.ObjectId.isValid(applicationId) ||
            !Types.ObjectId.isValid(userId)
        ) {
            return null;
        }

        const updatedDoc = await AdminApplicationModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(applicationId),
                userId: new Types.ObjectId(userId),
                status: "pending",
            },
            {
                $set: {
                    status: "withdrawn",
                    withdrawnAt,
                },
            },
            {
                new: true,
                runValidators: true,
            }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            updatedDoc as AdminApplicationPersistenceRecord
        );
    }

    async listApplicationsForReview(
        params: ListAdminApplicationsForReviewParams
    ): Promise<PaginatedAdminApplicationsResult> {
        const conditions: Array<Record<string, unknown>> = [];

        if (params.status === "approved") {
            conditions.push({
                status: "approved",
                approvalExpiresAt: { $gt: params.now },
            });
        } else if (params.status === "expired") {
            conditions.push({
                $or: [
                    { status: "expired" },
                    {
                        status: "approved",
                        approvalExpiresAt: { $lte: params.now },
                    },
                ],
            });
        } else if (params.status !== "all") {
            conditions.push({ status: params.status });
        }

        const trimmedSearch = params.search?.trim();
        if (trimmedSearch) {
            const safePattern = escapeRegexLiteral(trimmedSearch);
            const searchRegex = new RegExp(safePattern, "i");
            conditions.push({
                $or: [
                    { applicantFullName: searchRegex },
                    { applicantEmail: searchRegex },
                    { applicantPhoneNumber: searchRegex },
                ],
            });
        }

        const filter =
            conditions.length === 0
                ? {}
                : conditions.length === 1
                  ? (conditions[0] as Record<string, unknown>)
                  : { $and: conditions };

        const sortDirection = params.sortOrder === "asc" ? 1 : -1;
        const sortSpec: Record<string, 1 | -1> =
            params.sortBy === "reviewedAt"
                ? { reviewedAt: sortDirection, _id: sortDirection }
                : params.sortBy === "status"
                  ? { status: sortDirection, createdAt: -1, _id: -1 }
                  : params.sortBy === "applicantFullName"
                    ? { applicantFullName: sortDirection, _id: sortDirection }
                    : { createdAt: sortDirection, _id: sortDirection };

        const skip = (params.page - 1) * params.limit;

        const [docs, total] = await Promise.all([
            AdminApplicationModel.find(filter)
                .sort(sortSpec)
                .skip(skip)
                .limit(params.limit)
                .lean()
                .exec(),
            AdminApplicationModel.countDocuments(filter).exec(),
        ]);

        return {
            applications: docs.map((doc) =>
                AdminApplicationMapper.applicationToEntity(
                    doc as AdminApplicationPersistenceRecord
                )
            ),
            total,
        };
    }

    async getApplicationStats(now: Date): Promise<AdminApplicationStatsCounts> {
        const rows = await AdminApplicationModel.aggregate<{
            total: number;
            pending: number;
            approved: number;
            rejected: number;
            withdrawn: number;
            expired: number;
        }>([
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    pending: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "pending"] }, 1, 0],
                        },
                    },
                    approved: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "approved"] },
                                        {
                                            $eq: [
                                                { $type: "$approvalExpiresAt" },
                                                "date",
                                            ],
                                        },
                                        { $gt: ["$approvalExpiresAt", now] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    expired: {
                        $sum: {
                            $cond: [
                                {
                                    $or: [
                                        { $eq: ["$status", "expired"] },
                                        {
                                            $and: [
                                                { $eq: ["$status", "approved"] },
                                                {
                                                    $eq: [
                                                        {
                                                            $type: "$approvalExpiresAt",
                                                        },
                                                        "date",
                                                    ],
                                                },
                                                {
                                                    $lte: [
                                                        "$approvalExpiresAt",
                                                        now,
                                                    ],
                                                },
                                            ],
                                        },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    rejected: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "rejected"] }, 1, 0],
                        },
                    },
                    withdrawn: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "withdrawn"] }, 1, 0],
                        },
                    },
                },
            },
        ]).exec();

        const row = rows[0];
        if (!row) {
            return {
                total: 0,
                pending: 0,
                approved: 0,
                rejected: 0,
                withdrawn: 0,
                expired: 0,
            };
        }

        return {
            total: row.total,
            pending: row.pending,
            approved: row.approved,
            rejected: row.rejected,
            withdrawn: row.withdrawn,
            expired: row.expired,
        };
    }

    async approvePending(
        params: ApprovePendingApplicationParams
    ): Promise<AdminApplication | null> {
        if (
            !Types.ObjectId.isValid(params.applicationId) ||
            !Types.ObjectId.isValid(params.reviewerId)
        ) {
            return null;
        }

        const updatedDoc = await AdminApplicationModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.applicationId),
                status: "pending",
            },
            {
                $set: {
                    status: "approved",
                    reviewedBy: new Types.ObjectId(params.reviewerId),
                    reviewedAt: params.reviewedAt,
                    approvalExpiresAt: params.approvalExpiresAt,
                },
            },
            {
                new: true,
                runValidators: true,
            }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            updatedDoc as AdminApplicationPersistenceRecord
        );
    }

    async rejectPending(
        params: RejectPendingApplicationParams
    ): Promise<AdminApplication | null> {
        if (
            !Types.ObjectId.isValid(params.applicationId) ||
            !Types.ObjectId.isValid(params.reviewerId)
        ) {
            return null;
        }

        const updatedDoc = await AdminApplicationModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.applicationId),
                status: "pending",
            },
            {
                $set: {
                    status: "rejected",
                    rejectionReason: params.rejectionReason,
                    reviewedBy: new Types.ObjectId(params.reviewerId),
                    reviewedAt: params.reviewedAt,
                },
            },
            {
                new: true,
                runValidators: true,
            }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            updatedDoc as AdminApplicationPersistenceRecord
        );
    }

    async expireElapsedApprovalById(
        applicationId: string,
        now: Date,
        transaction?: ITransactionContext
    ): Promise<AdminApplication | null> {
        if (!Types.ObjectId.isValid(applicationId)) {
            return null;
        }

        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const updatedDoc = await AdminApplicationModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(applicationId),
                status: "approved",
                approvalExpiresAt: { $lte: now },
            },
            {
                $set: {
                    status: "expired",
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.applicationToEntity(
            updatedDoc as AdminApplicationPersistenceRecord
        );
    }

    async expireElapsedApprovedForUser(
        userId: string,
        now: Date,
        transaction?: ITransactionContext
    ): Promise<number> {
        if (!Types.ObjectId.isValid(userId)) {
            return 0;
        }

        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const result = await AdminApplicationModel.updateMany(
            {
                userId: new Types.ObjectId(userId),
                status: "approved",
                approvalExpiresAt: { $lte: now },
            },
            {
                $set: {
                    status: "expired",
                },
            },
            session ? { session } : {}
        ).exec();

        return result.modifiedCount ?? 0;
    }
}

