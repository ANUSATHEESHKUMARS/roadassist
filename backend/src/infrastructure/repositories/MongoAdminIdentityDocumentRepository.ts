import { Types } from "mongoose";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import {
    AdminApplicationMapper,
    type AdminIdentityDocumentPersistenceRecord,
} from "../../application/mappers/AdminApplicationMapper.ts";
import type { AdminIdentityUploadStatus } from "../../domain/adminApplication/AdminApplicationStatus.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import type {
    IAdminIdentityDocumentRepository,
    MarkIdentityVerifiedParams,
    RecordIdentityDocumentScanParams,
    ResetIdentityDocumentRescanParams,
} from "../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.ts";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.ts";
import { AdminIdentityDocumentModel } from "../databases/models/AdminIdentityDocumentModel.ts";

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

export class MongoAdminIdentityDocumentRepository
    implements IAdminIdentityDocumentRepository
{
    async create(
        document: AdminIdentityDocument
    ): Promise<AdminIdentityDocument> {
        try {
            const created = await AdminIdentityDocumentModel.create({
                userId: new Types.ObjectId(document.userId),
                documentType: document.documentType,
                storageKey: document.storageKey,
                originalFileName: document.originalFileName,
                verifiedMimeType: document.verifiedMimeType,
                fileSizeBytes: document.fileSizeBytes,
                uploadStatus: document.uploadStatus,
                attachedApplicationId: document.attachedApplicationId
                    ? new Types.ObjectId(document.attachedApplicationId)
                    : null,
                uploadedAt: document.uploadedAt,
                scanStatus: document.scanStatus,
                ...(document.scanProvider !== undefined
                    ? { scanProvider: document.scanProvider }
                    : {}),
                ...(document.scanReference !== undefined
                    ? { scanReference: document.scanReference }
                    : {}),
                ...(document.scanFailureReason !== undefined
                    ? { scanFailureReason: document.scanFailureReason }
                    : {}),
                ...(document.scannedAt !== undefined
                    ? { scannedAt: document.scannedAt }
                    : {}),
                ...(document.objectVersionId !== undefined
                    ? { objectVersionId: document.objectVersionId }
                    : {}),
                ...(document.objectETag !== undefined
                    ? { objectETag: document.objectETag }
                    : {}),
                identityVerificationStatus:
                    document.identityVerificationStatus,
            });

            return AdminApplicationMapper.documentToEntity(
                created as AdminIdentityDocumentPersistenceRecord
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new AppError(
                    "Identity document record already exists",
                    HttpStatusCode.CONFILCT,
                    "IDENTITY_DOCUMENT_ALREADY_EXISTS"
                );
            }
            if (
                typeof error === "object" &&
                error !== null &&
                "name" in error &&
                (error as { name?: unknown }).name === "ValidationError"
            ) {
                throw new BadRequest(
                    "Invalid identity document metadata",
                    "INVALID_IDENTITY_DOCUMENT"
                );
            }
            throw error;
        }
    }

    async findById(id: string): Promise<AdminIdentityDocument | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const doc = await AdminIdentityDocumentModel.findById(id).lean().exec();
        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            doc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async findByStorageKey(
        storageKey: string
    ): Promise<AdminIdentityDocument | null> {
        const trimmed = storageKey.trim();
        if (!trimmed) {
            return null;
        }

        const doc = await AdminIdentityDocumentModel.findOne({
            storageKey: trimmed,
        })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            doc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async findOwnedDocument(
        documentId: string,
        userId: string
    ): Promise<AdminIdentityDocument | null> {
        if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminIdentityDocumentModel.findOne({
            _id: new Types.ObjectId(documentId),
            userId: new Types.ObjectId(userId),
        })
            .lean()
            .exec();

        if (!doc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            doc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async attachToApplication(
        documentId: string,
        userId: string,
        applicationId: string,
        transaction?: ITransactionContext
    ): Promise<AdminIdentityDocument | null> {
        if (
            !Types.ObjectId.isValid(documentId) ||
            !Types.ObjectId.isValid(userId) ||
            !Types.ObjectId.isValid(applicationId)
        ) {
            return null;
        }

        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        try {
            const updatedDoc = await AdminIdentityDocumentModel.findOneAndUpdate(
                {
                    _id: new Types.ObjectId(documentId),
                    userId: new Types.ObjectId(userId),
                    uploadStatus: "uploaded",
                    attachedApplicationId: null,
                },
                {
                    $set: {
                        uploadStatus: "attached",
                        attachedApplicationId: new Types.ObjectId(applicationId),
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

            return AdminApplicationMapper.documentToEntity(
                updatedDoc as AdminIdentityDocumentPersistenceRecord
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new AppError(
                    "Identity document is already attached to an application",
                    HttpStatusCode.CONFILCT,
                    "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
                );
            }
            throw error;
        }
    }

    async updateUploadState(
        documentId: string,
        userId: string,
        uploadStatus: AdminIdentityUploadStatus
    ): Promise<AdminIdentityDocument | null> {
        if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(userId)) {
            return null;
        }

        const updatedDoc = await AdminIdentityDocumentModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(documentId),
                userId: new Types.ObjectId(userId),
                attachedApplicationId: null,
            },
            { $set: { uploadStatus } },
            { new: true, runValidators: true }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            updatedDoc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async countRecentUploadsByUser(
        userId: string,
        since: Date
    ): Promise<number> {
        if (!Types.ObjectId.isValid(userId)) {
            return 0;
        }

        return AdminIdentityDocumentModel.countDocuments({
            userId: new Types.ObjectId(userId),
            uploadedAt: { $gte: since },
        }).exec();
    }

    async recordScanResult(
        params: RecordIdentityDocumentScanParams
    ): Promise<AdminIdentityDocument | null> {
        if (!Types.ObjectId.isValid(params.documentId)) {
            return null;
        }

        const filterConditions: Array<Record<string, unknown>> = [
            { _id: new Types.ObjectId(params.documentId) },
            // Reject stale/out-of-order updates if a newer scan timestamp was already persisted
            {
                $or: [
                    { scannedAt: { $exists: false } },
                    { scannedAt: null },
                    { scannedAt: { $lte: params.scannedAt } },
                ],
            },
        ];

        // Never overwrite an infected verdict with clean/pending/failed
        if (params.scanStatus !== "infected") {
            filterConditions.push({ scanStatus: { $ne: "infected" } });
        }

        if (params.expectedObjectVersionId !== undefined) {
            filterConditions.push({
                objectVersionId: params.expectedObjectVersionId,
            });
        }

        if (params.expectedObjectETag !== undefined) {
            filterConditions.push({
                objectETag: params.expectedObjectETag,
            });
        }

        const setFields: Record<string, unknown> = {
            scanStatus: params.scanStatus,
            scanProvider: params.scanProvider,
            scanReference: params.scanReference,
            scannedAt: params.scannedAt,
        };

        const unsetFields: Record<string, 1> = {};
        if (params.scanFailureReason !== undefined) {
            setFields.scanFailureReason = params.scanFailureReason;
        } else {
            unsetFields.scanFailureReason = 1;
        }

        // Non-clean results invalidate prior manual identity confirmation
        if (params.scanStatus !== "clean") {
            setFields.identityVerificationStatus = "pending";
            unsetFields.identityVerifiedBy = 1;
            unsetFields.identityVerifiedAt = 1;
        }

        const updatePipeline: Record<string, unknown> = {
            $set: setFields,
            ...(Object.keys(unsetFields).length > 0
                ? { $unset: unsetFields }
                : {}),
        };

        const updatedDoc = await AdminIdentityDocumentModel.findOneAndUpdate(
            { $and: filterConditions },
            updatePipeline,
            { new: true, runValidators: true }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            updatedDoc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async markIdentityVerified(
        params: MarkIdentityVerifiedParams
    ): Promise<AdminIdentityDocument | null> {
        if (
            !Types.ObjectId.isValid(params.documentId) ||
            !Types.ObjectId.isValid(params.applicationId) ||
            !Types.ObjectId.isValid(params.reviewerId)
        ) {
            return null;
        }

        const filter: Record<string, unknown> = {
            _id: new Types.ObjectId(params.documentId),
            uploadStatus: "attached",
            attachedApplicationId: new Types.ObjectId(params.applicationId),
            scanStatus:
                params.requireCleanScan === false
                    ? { $ne: "infected" }
                    : "clean",
        };

        if (params.expectedObjectVersionId !== undefined) {
            filter.objectVersionId = params.expectedObjectVersionId;
        }

        const updatedDoc = await AdminIdentityDocumentModel.findOneAndUpdate(
            filter,
            {
                $set: {
                    identityVerificationStatus: "verified",
                    identityVerifiedBy: new Types.ObjectId(params.reviewerId),
                    identityVerifiedAt: params.verifiedAt,
                },
            },
            { new: true, runValidators: true }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            updatedDoc as AdminIdentityDocumentPersistenceRecord
        );
    }

    async resetForRescan(
        params: ResetIdentityDocumentRescanParams
    ): Promise<AdminIdentityDocument | null> {
        if (!Types.ObjectId.isValid(params.documentId)) {
            return null;
        }

        const setFields: Record<string, unknown> = {
            scanStatus: "pending",
            identityVerificationStatus: "pending",
        };
        if (params.newObjectVersionId !== undefined) {
            setFields.objectVersionId = params.newObjectVersionId;
        }
        if (params.newObjectETag !== undefined) {
            setFields.objectETag = params.newObjectETag;
        }

        const updatedDoc = await AdminIdentityDocumentModel.findOneAndUpdate(
            { _id: new Types.ObjectId(params.documentId) },
            {
                $set: setFields,
                $unset: {
                    scannedAt: 1,
                    scanReference: 1,
                    scanFailureReason: 1,
                    identityVerifiedBy: 1,
                    identityVerifiedAt: 1,
                },
            },
            { new: true, runValidators: true }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminApplicationMapper.documentToEntity(
            updatedDoc as AdminIdentityDocumentPersistenceRecord
        );
    }
}

