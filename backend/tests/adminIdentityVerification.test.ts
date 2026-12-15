import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { AdminApplication } from "../src/domain/adminApplication/AdminApplication.ts";
import { AdminIdentityDocument } from "../src/domain/adminApplication/AdminIdentityDocument.ts";
import { calculateApprovalExpiresAt } from "../src/domain/adminApplication/AdminApplicationStatus.ts";
import type {
    AdminApplicationStatsCounts,
    ApprovePendingApplicationParams,
    IAdminApplicationRepository,
    ListAdminApplicationsForReviewParams,
    PaginatedAdminApplicationsResult,
    RejectPendingApplicationParams,
} from "../src/domain/repositories/IAdminApplicationRepository.ts";
import type {
    IAdminIdentityDocumentRepository,
    MarkIdentityVerifiedParams,
    RecordIdentityDocumentScanParams,
    ResetIdentityDocumentRescanParams,
} from "../src/domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.ts";
import { User, type UserRole } from "../src/domain/User/entities/User.ts";
import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.ts";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.ts";
import type { TokenPayload } from "../src/application/types/TokenPayload.ts";
import { UploadAdminIdentityDocumentUseCase } from "../src/application/useCase/adminApplication/UploadAdminIdentityDocumentUseCase.ts";
import { GetAdminIdentityDocumentAccessUseCase } from "../src/application/useCase/adminApplication/GetAdminIdentityDocumentAccessUseCase.ts";
import { ApproveAdminApplicationUseCase } from "../src/application/useCase/superadmin/adminApplication/ApproveAdminApplicationUseCase.ts";
import { GetSuperAdminApplicationDetailsUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDetailsUseCase.ts";
import { GetSuperAdminApplicationDocumentAccessUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDocumentAccessUseCase.ts";
import { ProcessGuardDutyScanResultUseCase } from "../src/application/useCase/superadmin/adminApplication/ProcessGuardDutyScanResultUseCase.ts";
import { RescanAdminApplicationDocumentUseCase } from "../src/application/useCase/superadmin/adminApplication/RescanAdminApplicationDocumentUseCase.ts";
import { VerifyAdminApplicationIdentityUseCase } from "../src/application/useCase/superadmin/adminApplication/VerifyAdminApplicationIdentityUseCase.ts";
import { AdminApplicationMapper } from "../src/application/mappers/AdminApplicationMapper.ts";
import { resolveAdminApplicationTermsVersion, resolveAdminIdentityScanConfig } from "../src/application/constants/adminApplicationConfig.ts";
import { RejectAdminApplicationUseCase } from "../src/application/useCase/superadmin/adminApplication/RejectAdminApplicationUseCase.ts";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.ts";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { FailClosedIdentityDocumentVerificationService } from "../src/infrastructure/services/FailClosedIdentityDocumentVerificationService.ts";
import { GuardDutyIdentityDocumentVerificationService } from "../src/infrastructure/services/GuardDutyIdentityDocumentVerificationService.ts";
import { ManualIdentityDocumentVerificationService } from "../src/infrastructure/services/ManualIdentityDocumentVerificationService.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
import { GuardDutyWebhookController } from "../src/presentation/controllers/GuardDutyWebhookController.ts";
import { SuperAdminApplicationController } from "../src/presentation/controllers/superadmin/SuperAdminApplicationController.ts";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.ts";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.ts";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.ts";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";
import { AppError } from "../src/shared/errors/AppError.ts";

function oid(suffix: string): string {
    return suffix.padStart(24, "a");
}

function makeUser(params: {
    id: string;
    roles: UserRole[];
    activeRole: UserRole;
    status?: "active" | "blocked";
}): User {
    return new User(
        `User ${params.id.slice(-4)}`,
        `user-${params.id.slice(-4)}@roadassist.test`,
        "9876543210",
        "hashed",
        params.roles,
        params.id,
        undefined,
        "LOCAL",
        params.status ?? "active",
        params.activeRole
    );
}

function makeApplication(params: {
    id: string;
    userId: string;
    docId: string;
    status?: "pending" | "approved" | "rejected" | "withdrawn" | "expired";
}): AdminApplication {
    const now = new Date("2026-04-01T10:00:00.000Z");
    return new AdminApplication({
        id: params.id,
        userId: params.userId,
        applicantFullName: "Priya Menon",
        applicantEmail: "priya@roadassist.test",
        applicantPhoneNumber: "9876543210",
        address: "42 Park Avenue, Ernakulam, Kerala",
        occupation: "Operations Lead",
        motivation: "Expanding reliable emergency roadside support across Kerala.",
        identityDocumentId: params.docId,
        identityDocumentType: "passport",
        termsAccepted: true,
        termsAcceptedAt: now,
        termsVersion: resolveAdminApplicationTermsVersion(),
        status: params.status ?? "pending",
        createdAt: now,
        updatedAt: now,
    });
}

class InMemoryIdentityDocumentRepository implements IAdminIdentityDocumentRepository {
    public readonly records = new Map<string, AdminIdentityDocument>();
    private seq = 1;

    seed(doc: AdminIdentityDocument): void {
        if (!doc.id) throw new Error("Seed doc requires id");
        this.records.set(doc.id, doc);
    }

    async create(doc: AdminIdentityDocument): Promise<AdminIdentityDocument> {
        const id = oid(String(this.seq++));
        const created = new AdminIdentityDocument({
            id,
            userId: doc.userId,
            documentType: doc.documentType,
            storageKey: doc.storageKey,
            originalFileName: doc.originalFileName,
            verifiedMimeType: doc.verifiedMimeType,
            fileSizeBytes: doc.fileSizeBytes,
            uploadStatus: doc.uploadStatus,
            attachedApplicationId: doc.attachedApplicationId,
            uploadedAt: doc.uploadedAt,
            scanStatus: doc.scanStatus,
            ...(doc.scanProvider ? { scanProvider: doc.scanProvider } : {}),
            ...(doc.scanReference ? { scanReference: doc.scanReference } : {}),
            ...(doc.scanFailureReason ? { scanFailureReason: doc.scanFailureReason } : {}),
            ...(doc.scannedAt ? { scannedAt: doc.scannedAt } : {}),
            ...(doc.objectVersionId ? { objectVersionId: doc.objectVersionId } : {}),
            ...(doc.objectETag ? { objectETag: doc.objectETag } : {}),
            identityVerificationStatus: doc.identityVerificationStatus,
        });
        this.records.set(id, created);
        return created;
    }

    async findById(id: string): Promise<AdminIdentityDocument | null> {
        return this.records.get(id) ?? null;
    }

    async findOwnedDocument(documentId: string, userId: string): Promise<AdminIdentityDocument | null> {
        const doc = this.records.get(documentId);
        if (!doc || doc.userId !== userId) return null;
        return doc;
    }

    async findByStorageKey(storageKey: string): Promise<AdminIdentityDocument | null> {
        for (const doc of this.records.values()) {
            if (doc.storageKey === storageKey) {
                return doc;
            }
        }
        return null;
    }

    async attachToApplication(
        documentId: string,
        userId: string,
        applicationId: string,
        transaction?: ITransactionContext
    ): Promise<AdminIdentityDocument | null> {
        void transaction;
        const doc = this.records.get(documentId);
        if (!doc || doc.userId !== userId || doc.uploadStatus !== "uploaded" || doc.attachedApplicationId) {
            return null;
        }
        const updated = doc.markAttached(applicationId);
        this.records.set(documentId, updated);
        return updated;
    }

    async updateUploadState(
        documentId: string,
        userId: string,
        uploadStatus: AdminIdentityDocument["uploadStatus"]
    ): Promise<AdminIdentityDocument | null> {
        const doc = this.records.get(documentId);
        if (!doc || doc.userId !== userId) return null;
        const updated = new AdminIdentityDocument({
            ...this.copyProps(doc),
            uploadStatus,
        });
        this.records.set(documentId, updated);
        return updated;
    }

    async countRecentUploadsByUser(userId: string, since: Date): Promise<number> {
        let count = 0;
        for (const doc of this.records.values()) {
            if (doc.userId === userId && doc.uploadedAt >= since) {
                count += 1;
            }
        }
        return count;
    }

    async recordScanResult(params: RecordIdentityDocumentScanParams): Promise<AdminIdentityDocument | null> {
        const doc = this.records.get(params.documentId);
        if (!doc) return null;

        if (params.expectedObjectVersionId && doc.objectVersionId !== params.expectedObjectVersionId) {
            return null;
        }
        if (params.expectedObjectETag && doc.objectETag && doc.objectETag !== params.expectedObjectETag) {
            return null;
        }
        if (doc.scanStatus === "infected" && params.scanStatus !== "infected") {
            return null;
        }
        if (doc.scannedAt && params.scannedAt.getTime() < doc.scannedAt.getTime()) {
            return null;
        }

        const nextIdentityStatus =
            params.scanStatus === "infected"
                ? "failed"
                : params.scanStatus === "clean"
                  ? doc.identityVerificationStatus
                  : "pending";

        const baseProps = this.copyProps(doc);
        delete baseProps.scanFailureReason;
        if (params.scanStatus !== "clean") {
            delete baseProps.identityVerifiedBy;
            delete baseProps.identityVerifiedAt;
        }

        const updated = new AdminIdentityDocument({
            ...baseProps,
            scanStatus: params.scanStatus,
            scanProvider: params.scanProvider,
            scanReference: params.scanReference,
            scannedAt: params.scannedAt,
            ...(params.scanFailureReason ? { scanFailureReason: params.scanFailureReason } : {}),
            identityVerificationStatus: nextIdentityStatus,
        });
        this.records.set(params.documentId, updated);
        return updated;
    }

    async markIdentityVerified(params: MarkIdentityVerifiedParams): Promise<AdminIdentityDocument | null> {
        const doc = this.records.get(params.documentId);
        const scanAllowed =
            params.requireCleanScan === false
                ? doc?.scanStatus !== "infected"
                : doc?.scanStatus === "clean";
        if (
            !doc ||
            doc.uploadStatus !== "attached" ||
            doc.attachedApplicationId !== params.applicationId ||
            !scanAllowed
        ) {
            return null;
        }
        if (params.expectedObjectVersionId && doc.objectVersionId !== params.expectedObjectVersionId) {
            return null;
        }
        const verified = doc.markIdentityVerified(params.reviewerId, params.verifiedAt, {
            requireCleanScan: params.requireCleanScan !== false,
        });
        this.records.set(params.documentId, verified);
        return verified;
    }

    async resetForRescan(params: ResetIdentityDocumentRescanParams): Promise<AdminIdentityDocument | null> {
        const doc = this.records.get(params.documentId);
        if (!doc || doc.scanStatus === "infected") return null;
        const baseProps = this.copyProps(doc);
        delete baseProps.scanReference;
        delete baseProps.scanFailureReason;
        delete baseProps.scannedAt;
        delete baseProps.identityVerifiedBy;
        delete baseProps.identityVerifiedAt;

        const nextVersion = params.newObjectVersionId ?? doc.objectVersionId;
        const nextETag = params.newObjectETag ?? doc.objectETag;

        const reset = new AdminIdentityDocument({
            ...baseProps,
            scanStatus: "scanning",
            scanProvider: "guardduty",
            ...(nextVersion ? { objectVersionId: nextVersion } : {}),
            ...(nextETag ? { objectETag: nextETag } : {}),
            identityVerificationStatus: "pending",
        });
        this.records.set(params.documentId, reset);
        return reset;
    }

    private copyProps(doc: AdminIdentityDocument) {
        return {
            ...(doc.id ? { id: doc.id } : {}),
            userId: doc.userId,
            documentType: doc.documentType,
            storageKey: doc.storageKey,
            originalFileName: doc.originalFileName,
            verifiedMimeType: doc.verifiedMimeType,
            fileSizeBytes: doc.fileSizeBytes,
            uploadStatus: doc.uploadStatus,
            attachedApplicationId: doc.attachedApplicationId,
            uploadedAt: doc.uploadedAt,
            scanStatus: doc.scanStatus,
            ...(doc.scanProvider !== undefined ? { scanProvider: doc.scanProvider } : {}),
            ...(doc.scanReference !== undefined ? { scanReference: doc.scanReference } : {}),
            ...(doc.scanFailureReason !== undefined ? { scanFailureReason: doc.scanFailureReason } : {}),
            ...(doc.scannedAt !== undefined ? { scannedAt: doc.scannedAt } : {}),
            ...(doc.objectVersionId !== undefined ? { objectVersionId: doc.objectVersionId } : {}),
            ...(doc.objectETag !== undefined ? { objectETag: doc.objectETag } : {}),
            identityVerificationStatus: doc.identityVerificationStatus,
            ...(doc.identityVerifiedBy !== undefined ? { identityVerifiedBy: doc.identityVerifiedBy } : {}),
            ...(doc.identityVerifiedAt !== undefined ? { identityVerifiedAt: doc.identityVerifiedAt } : {}),
        };
    }
}

class InMemoryVerificationAppRepository implements IAdminApplicationRepository {
    public readonly records = new Map<string, AdminApplication>();

    seed(app: AdminApplication): void {
        if (!app.id) throw new Error("Seed app requires id");
        this.records.set(app.id, app);
    }

    async create(app: AdminApplication): Promise<AdminApplication> {
        this.records.set(app.id!, app);
        return app;
    }
    async findById(id: string): Promise<AdminApplication | null> {
        return this.records.get(id) ?? null;
    }
    async findByIdAndUserId(id: string, userId: string): Promise<AdminApplication | null> {
        const app = this.records.get(id);
        return app && app.userId === userId ? app : null;
    }
    async findLatestByUserId(userId: string): Promise<AdminApplication | null> {
        const list = [...this.records.values()].filter((a) => a.userId === userId);
        return list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))[0] ?? null;
    }
    async findHistoryByUserId(): Promise<PaginatedAdminApplicationsResult> {
        const rows = [...this.records.values()];
        return { applications: rows, total: rows.length };
    }
    async findActiveByUserId(): Promise<AdminApplication | null> {
        return null;
    }
    async findLatestRejectedByUserId(): Promise<AdminApplication | null> {
        return null;
    }
    async withdrawPendingByOwner(): Promise<AdminApplication | null> {
        return null;
    }
    async listApplicationsForReview(
        params: ListAdminApplicationsForReviewParams
    ): Promise<PaginatedAdminApplicationsResult> {
        void params;
        const rows = [...this.records.values()];
        return { applications: rows, total: rows.length };
    }
    async getApplicationStats(): Promise<AdminApplicationStatsCounts> {
        return { total: this.records.size, pending: this.records.size, approved: 0, rejected: 0, withdrawn: 0, expired: 0 };
    }
    async approvePending(params: ApprovePendingApplicationParams): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") return null;
        const approved = existing.approve(params.reviewerId, params.reviewedAt);
        this.records.set(params.applicationId, approved);
        return approved;
    }
    async rejectPending(params: RejectPendingApplicationParams): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") return null;
        const rejected = existing.reject(params.reviewerId, params.rejectionReason, params.reviewedAt);
        this.records.set(params.applicationId, rejected);
        return rejected;
    }
    async expireElapsedApprovalById(): Promise<AdminApplication | null> {
        return null;
    }
    async expireElapsedApprovedForUser(): Promise<number> {
        return 0;
    }
}

function createFakeUsersRepo(seed: User[]): { users: Map<string, User>; repo: IUserRepository } {
    const users = new Map<string, User>(seed.map((u) => [u.userId!, u]));
    const repo = {
        findById: async (id: string) => users.get(id) ?? null,
    } as unknown as IUserRepository;
    return { users, repo };
}

class MockS3FileStorageService implements IFileStorageService {
    public tagsByKey = new Map<string, Record<string, string>>();
    public versionByKey = new Map<string, string>();
    public etagByKey = new Map<string, string>();
    public lastSignedRequest: {
        fileKey: string;
        expiresInSeconds: number;
        fileName?: string;
        contentType?: string;
        versionId?: string;
    } | null = null;
    public uploadCount = 0;

    async upload(): Promise<string> {
        throw new Error("Standard public upload must not be used for identity proofs");
    }

    async uploadPrivateAttachment(
        _fileBuffer: Buffer,
        folder: string
    ): Promise<{ storageKey: string; versionId?: string; eTag?: string }> {
        this.uploadCount += 1;
        const storageKey = `${folder}/mock-uuid`;
        this.versionByKey.set(storageKey, "v-upload-1");
        this.etagByKey.set(storageKey, "etag-upload-1");
        return {
            storageKey,
            versionId: "v-upload-1",
            eTag: "etag-upload-1",
        };
    }

    async delete(): Promise<void> {}
    async getUrl(): Promise<string> {
        throw new Error("Use getSignedAttachmentUrl");
    }

    async getSignedAttachmentUrl(params: {
        fileKey: string;
        expiresInSeconds: number;
        fileName?: string;
        contentType?: string;
        versionId?: string;
    }): Promise<string> {
        this.lastSignedRequest = params;
        return `https://private-bucket.s3.ap-south-1.amazonaws.com/${encodeURIComponent(params.fileKey)}?response-content-disposition=attachment&versionId=${params.versionId ?? ""}&X-Amz-Expires=${params.expiresInSeconds}`;
    }

    async getObjectSecurityState(fileKey: string, versionId?: string) {
        const resolvedVersion = this.versionByKey.get(fileKey) ?? versionId;
        return {
            ...(resolvedVersion ? { versionId: resolvedVersion } : {}),
            eTag: this.etagByKey.get(fileKey) ?? "etag-upload-1",
            tags: this.tagsByKey.get(fileKey) ?? {},
        };
    }

    async copyObjectForRescan(fileKey: string) {
        const nextVersion = `v-rescan-${Date.now()}`;
        this.versionByKey.set(fileKey, nextVersion);
        this.etagByKey.set(fileKey, "etag-rescan-2");
        return {
            storageKey: fileKey,
            versionId: nextVersion,
            eTag: "etag-rescan-2",
        };
    }
}

function makePdfBuffer(): Buffer {
    return Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(128, 0x41)]);
}

function makeGuardDutyEvent(overrides?: Partial<{
    id: string;
    source: string;
    detailType: string;
    account: string;
    region: string;
    time: string;
    bucketName: string;
    objectKey: string;
    versionId: string | undefined;
    eTag: string | undefined;
    scanStatus: string;
    scanResultStatus: string;
}>) {
    return {
        id: overrides?.id ?? "gd-evt-1",
        source: overrides?.source ?? "aws.guardduty",
        "detail-type": overrides?.detailType ?? "GuardDuty Malware Protection Object Scan Result",
        account: overrides?.account ?? "123456789012",
        region: overrides?.region ?? "ap-south-1",
        time: overrides?.time ?? "2026-04-02T10:05:00.000Z",
        detail: {
            resourceType: "S3_OBJECT",
            scanStatus: overrides?.scanStatus ?? "COMPLETED",
            s3ObjectDetails: {
                bucketName: overrides?.bucketName ?? "roadassist-private-bucket",
                objectKey: overrides?.objectKey ?? "admin-applications/user-1/doc-1/proof",
                versionId: overrides && "versionId" in overrides ? overrides.versionId : "v-upload-1",
                eTag: overrides && "eTag" in overrides ? overrides.eTag : "\"etag-upload-1\"",
            },
            scanResultDetails: {
                scanResultStatus: overrides?.scanResultStatus ?? "NO_THREATS_FOUND",
            },
        },
    };
}

test("1. Upload initializes pending scan & manual verification; legacy documents without scanStatus fail closed", async () => {
    const userId = oid("10");
    const { repo: userRepo } = createFakeUsersRepo([
        makeUser({ id: userId, roles: ["user"], activeRole: "user" }),
    ]);
    const appRepo = new InMemoryVerificationAppRepository();
    const docRepo = new InMemoryIdentityDocumentRepository();
    const s3 = new MockS3FileStorageService();
    const uploadRateLimiter = {
        consumeAttempt: async () => undefined,
    };

    const uploadUc = new UploadAdminIdentityDocumentUseCase(
        userRepo,
        appRepo,
        docRepo,
        s3,
        uploadRateLimiter
    );
    const uploaded = await uploadUc.execute({
        userId,
        documentType: "passport",
        fileBuffer: makePdfBuffer(),
        mimeType: "application/pdf",
        originalFileName: "passport.pdf",
        sizeBytes: 136,
    });

    assert.equal(s3.uploadCount, 1);
    const stored = await docRepo.findById(uploaded.id);
    assert.ok(stored);
    assert.equal(stored.scanStatus, "pending");
    assert.equal(stored.identityVerificationStatus, "pending");
    assert.equal(stored.objectVersionId, "v-upload-1");
    assert.equal(stored.objectETag, "etag-upload-1");

    // Legacy persistence document lacking scanStatus or identityVerificationStatus defaults strictly to "pending"
    const legacyEntity = AdminApplicationMapper.documentToEntity({
        _id: new Types.ObjectId(oid("20")),
        userId: new Types.ObjectId(userId),
        documentType: "passport",
        storageKey: `admin-applications/${userId}/legacy/doc`,
        originalFileName: "legacy.pdf",
        verifiedMimeType: "application/pdf",
        fileSizeBytes: 1024,
        uploadStatus: "attached",
        attachedApplicationId: new Types.ObjectId(oid("30")),
        uploadedAt: new Date("2025-12-01T00:00:00.000Z"),
    });
    assert.equal(legacyEntity.scanStatus, "pending");
    assert.equal(legacyEntity.identityVerificationStatus, "pending");
    assert.equal(legacyEntity.isScanClean(), false);
    assert.equal(legacyEntity.isIdentityVerified(), false);

    // GuardDuty service blocks access to legacy pending document when no live clean tag exists
    const verifier = new GuardDutyIdentityDocumentVerificationService(docRepo, s3, {
        documentUrlTtlSeconds: 120,
        allowS3TagSync: true,
    });
    const app = makeApplication({ id: oid("30"), userId, docId: legacyEntity.id! });
    const evalResult = await verifier.evaluateReviewerDocumentAccess(legacyEntity, app);
    assert.equal(evalResult.documentReviewAvailable, false);
    assert.equal(evalResult.canApproveApplication, false);
});

test("2. GuardDuty webhook authentication, strict metadata validation, version/ETag binding, idempotency & irreversible infection", async () => {
    const docRepo = new InMemoryIdentityDocumentRepository();
    const userId = oid("10");
    const doc = await docRepo.create(
        new AdminIdentityDocument({
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/doc-1/proof`,
            originalFileName: "proof.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 2048,
            uploadStatus: "attached",
            attachedApplicationId: oid("50"),
            uploadedAt: new Date("2026-04-02T10:00:00.000Z"),
            objectVersionId: "v-upload-1",
            objectETag: "etag-upload-1",
        })
    );
    const key = doc.storageKey;
    const secret = "super-strong-guardduty-webhook-secret-32chars!!";

    // Unconfigured secret fails closed 503
    const unconfiguredUc = new ProcessGuardDutyScanResultUseCase(docRepo, {
        expectedBucketName: "roadassist-private-bucket",
        expectedRegion: "ap-south-1",
    });
    await assert.rejects(
        () =>
            unconfiguredUc.execute({
                authorizationHeader: undefined,
                webhookSecretHeader: secret,
                payload: makeGuardDutyEvent({ objectKey: key }),
            }),
        (err: unknown) => err instanceof AppError && err.statusCode === 503
    );

    const uc = new ProcessGuardDutyScanResultUseCase(docRepo, {
        webhookSecret: secret,
        expectedBucketName: "roadassist-private-bucket",
        expectedRegion: "ap-south-1",
        expectedAwsAccountId: "123456789012",
    });

    // Forged / invalid secret -> 401
    await assert.rejects(
        () =>
            uc.execute({
                authorizationHeader: "Bearer wrong-secret",
                webhookSecretHeader: undefined,
                payload: makeGuardDutyEvent({ objectKey: key }),
            }),
        (err: unknown) => err instanceof AppError && err.statusCode === 401
    );

    // Wrong AWS account / region / bucket / source -> 400
    for (const badBody of [
        makeGuardDutyEvent({ objectKey: key, account: "999999999999" }),
        makeGuardDutyEvent({ objectKey: key, region: "us-east-1" }),
        makeGuardDutyEvent({ objectKey: key, bucketName: "evil-bucket" }),
        makeGuardDutyEvent({ objectKey: key, source: "aws.s3" }),
    ]) {
        await assert.rejects(
            () =>
                uc.execute({
                    authorizationHeader: `Bearer ${secret}`,
                    webhookSecretHeader: undefined,
                    payload: badBody,
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400
        );
    }

    // Object version mismatch -> 409
    await assert.rejects(
        () =>
            uc.execute({
                authorizationHeader: undefined,
                webhookSecretHeader: secret,
                payload: makeGuardDutyEvent({ objectKey: key, versionId: "v-wrong-999" }),
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 409 &&
            err.code === "OBJECT_VERSION_MISMATCH"
    );

    // Object ETag mismatch -> 409
    await assert.rejects(
        () =>
            uc.execute({
                authorizationHeader: undefined,
                webhookSecretHeader: secret,
                payload: makeGuardDutyEvent({ objectKey: key, eTag: "\"wrong-etag\"" }),
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 409 &&
            err.code === "OBJECT_ETAG_MISMATCH"
    );

    // Non-admin-application object prefix safely ignored
    const ignoredPrefix = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({ objectKey: "public/avatar/123.png" }),
    });
    assert.equal(ignoredPrefix.processed, false);
    assert.equal(ignoredPrefix.ignoredReason, "UNRELATED_OBJECT_PREFIX");

    // Failed / unsupported scan status maps to "failed"
    const failedRes = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-failed",
            time: "2026-04-02T10:02:00.000Z",
            scanResultStatus: "UNSUPPORTED",
        }),
    });
    assert.equal(failedRes.processed, true);
    assert.equal(failedRes.scanStatus, "failed");

    // Clean scan verdict marks document clean
    const cleanRes = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-clean",
            time: "2026-04-02T10:05:00.000Z",
            scanResultStatus: "NO_THREATS_FOUND",
        }),
    });
    assert.equal(cleanRes.processed, true);
    assert.equal(cleanRes.scanStatus, "clean");

    // Duplicate event is idempotent
    const dupRes = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-clean",
            time: "2026-04-02T10:05:00.000Z",
            scanResultStatus: "NO_THREATS_FOUND",
        }),
    });
    assert.equal(dupRes.processed, false);
    assert.equal(dupRes.duplicate, true);

    // Out-of-order older timestamp event ignored
    const staleRes = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-stale",
            time: "2026-04-02T10:01:00.000Z",
            scanResultStatus: "FAILED",
        }),
    });
    assert.equal(staleRes.processed, false);
    assert.equal(staleRes.ignoredReason, "STALE_OR_TERMINAL_SCAN_STATE");
    assert.equal((await docRepo.findById(doc.id!))?.scanStatus, "clean");

    // Simulate manual verification, then THREATS_FOUND arrives later -> resets manual verification + locks as infected
    await docRepo.markIdentityVerified({
        documentId: doc.id!,
        applicationId: oid("50"),
        reviewerId: oid("99"),
        verifiedAt: new Date("2026-04-02T10:06:00.000Z"),
        expectedObjectVersionId: "v-upload-1",
    });

    const infectedRes = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-infected",
            time: "2026-04-02T10:07:00.000Z",
            scanResultStatus: "THREATS_FOUND",
        }),
    });
    assert.equal(infectedRes.processed, true);
    assert.equal(infectedRes.scanStatus, "infected");
    const lockedDoc = await docRepo.findById(doc.id!);
    assert.equal(lockedDoc?.identityVerificationStatus, "failed");

    // Later spoofed/delayed clean event cannot overwrite terminal "infected"
    const overwriteInfected = await uc.execute({
        authorizationHeader: undefined,
        webhookSecretHeader: secret,
        payload: makeGuardDutyEvent({
            objectKey: key,
            id: "gd-evt-later-clean",
            time: "2026-04-02T10:10:00.000Z",
            scanResultStatus: "NO_THREATS_FOUND",
        }),
    });
    assert.equal(overwriteInfected.processed, false);
    assert.equal((await docRepo.findById(doc.id!))?.scanStatus, "infected");
});

test("3. Secure document delivery blocks un-clean files, enforces owner quarantine & attachment signing, and handles live S3 tag sync", async () => {
    const reviewerId = oid("99");
    const applicantId = oid("10");
    const otherUserId = oid("11");
    const { repo: userRepo } = createFakeUsersRepo([
        makeUser({ id: reviewerId, roles: ["superadmin"], activeRole: "superadmin" }),
        makeUser({ id: applicantId, roles: ["user"], activeRole: "user" }),
        makeUser({ id: otherUserId, roles: ["user"], activeRole: "user" }),
    ]);

    const appRepo = new InMemoryVerificationAppRepository();
    const docRepo = new InMemoryIdentityDocumentRepository();
    const s3 = new MockS3FileStorageService();

    const doc = await docRepo.create(
        new AdminIdentityDocument({
            userId: applicantId,
            documentType: "passport",
            storageKey: `admin-applications/${applicantId}/doc-1/proof`,
            originalFileName: "proof.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 2048,
            uploadStatus: "attached",
            attachedApplicationId: oid("50"),
            uploadedAt: new Date("2026-04-02T10:00:00.000Z"),
            objectVersionId: "v-upload-1",
            objectETag: "etag-upload-1",
        })
    );
    const app = makeApplication({ id: oid("50"), userId: applicantId, docId: doc.id! });
    appRepo.seed(app);

    const guardDutyService = new GuardDutyIdentityDocumentVerificationService(docRepo, s3, {
        documentUrlTtlSeconds: 120,
        allowS3TagSync: true,
    });
    const reviewerAccessUc = new GetSuperAdminApplicationDocumentAccessUseCase(
        userRepo,
        appRepo,
        docRepo,
        guardDutyService
    );
    const ownerAccessUc = new GetAdminIdentityDocumentAccessUseCase(
        userRepo,
        docRepo,
        s3,
        () => new Date("2026-04-02T10:15:00.000Z"),
        guardDutyService
    );

    // Pending scan blocks BOTH reviewer and applicant owner
    await assert.rejects(
        () => reviewerAccessUc.execute(reviewerId, app.id!),
        (err: unknown) => err instanceof AppError && err.code === "IDENTITY_DOCUMENT_SCAN_PENDING"
    );
    await assert.rejects(
        () => ownerAccessUc.execute(applicantId, doc.id!),
        (err: unknown) => err instanceof AppError && err.code === "IDENTITY_DOCUMENT_SCAN_PENDING"
    );

    // Live S3 GuardDuty tag = NO_THREATS_FOUND with matching VersionId & ETag syncs doc -> "clean" and issues attachment URL
    s3.tagsByKey.set(doc.storageKey, { GuardDutyMalwareScanStatus: "NO_THREATS_FOUND" });
    const reviewerAccess = await reviewerAccessUc.execute(reviewerId, app.id!);
    assert.equal(reviewerAccess.available, true);
    assert.equal(reviewerAccess.deliveryMode, "attachment");
    assert.equal(reviewerAccess.expiresInSeconds, 120);
    assert.ok(reviewerAccess.accessUrl?.includes("response-content-disposition=attachment"));
    assert.ok(reviewerAccess.accessUrl?.includes("versionId=v-upload-1"));
    assert.equal(s3.lastSignedRequest?.versionId, "v-upload-1");

    // Details DTO never leaks signedUrl or storageKey
    const detailsUc = new GetSuperAdminApplicationDetailsUseCase(
        userRepo,
        appRepo,
        docRepo,
        guardDutyService
    );
    const detailsDto = await detailsUc.execute(reviewerId, app.id!);
    const serialized = JSON.stringify(detailsDto);
    assert.equal(serialized.includes("admin-applications/"), false);
    assert.equal(serialized.includes("private-bucket.s3"), false);
    assert.equal(detailsDto.identityDocument.scanStatus, "clean");
    assert.equal(detailsDto.identityDocument.documentReviewAvailable, true);

    // Other user cannot access applicant's document
    await assert.rejects(
        () => ownerAccessUc.execute(otherUserId, doc.id!),
        (err: unknown) => err instanceof AppError && err.statusCode === 404
    );

    // Applicant owner can download once scan is clean
    const ownerAccess = await ownerAccessUc.execute(applicantId, doc.id!);
    assert.equal(ownerAccess.deliveryMode, "attachment");
    assert.ok(ownerAccess.accessUrl.includes("response-content-disposition=attachment"));
});

test("4. Dual-control manual identity verification & approval gate enforce clean scan + manual verification + race protection", async () => {
    const reviewerId = oid("99");
    const applicantId = oid("10");
    const { repo: userRepo } = createFakeUsersRepo([
        makeUser({ id: reviewerId, roles: ["superadmin"], activeRole: "superadmin" }),
        makeUser({ id: applicantId, roles: ["user"], activeRole: "user" }),
    ]);

    const appRepo = new InMemoryVerificationAppRepository();
    const docRepo = new InMemoryIdentityDocumentRepository();
    const s3 = new MockS3FileStorageService();

    const doc = await docRepo.create(
        new AdminIdentityDocument({
            userId: applicantId,
            documentType: "passport",
            storageKey: `admin-applications/${applicantId}/doc-2/proof`,
            originalFileName: "proof.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 2048,
            uploadStatus: "attached",
            attachedApplicationId: oid("60"),
            uploadedAt: new Date("2026-04-02T10:00:00.000Z"),
            objectVersionId: "v-upload-1",
            objectETag: "etag-upload-1",
            scanStatus: "pending",
        })
    );
    const app = makeApplication({ id: oid("60"), userId: applicantId, docId: doc.id! });
    appRepo.seed(app);

    const guardDutyService = new GuardDutyIdentityDocumentVerificationService(docRepo, s3, {
        documentUrlTtlSeconds: 120,
        allowS3TagSync: false,
    });
    const verifyUc = new VerifyAdminApplicationIdentityUseCase(
        userRepo,
        appRepo,
        docRepo,
        guardDutyService,
        () => new Date("2026-04-02T10:20:00.000Z")
    );
    const approveUc = new ApproveAdminApplicationUseCase(
        userRepo,
        appRepo,
        docRepo,
        guardDutyService,
        () => new Date("2026-04-02T10:25:00.000Z")
    );
    const failClosedApproveUc = new ApproveAdminApplicationUseCase(
        userRepo,
        appRepo,
        docRepo,
        new FailClosedIdentityDocumentVerificationService()
    );
    const rescanUc = new RescanAdminApplicationDocumentUseCase(
        userRepo,
        appRepo,
        docRepo,
        s3,
        true
    );

    // FailClosed blocks approval (503)
    await assert.rejects(
        () => failClosedApproveUc.execute(reviewerId, app.id!),
        (err: unknown) => err instanceof AppError && err.statusCode === 503
    );

    // Manual verification blocked while scan is pending
    await assert.rejects(
        () => verifyUc.execute(reviewerId, app.id!, { decision: "verified" }),
        (err: unknown) => err instanceof AppError && err.statusCode === 409
    );

    // Transition scan -> clean
    await docRepo.recordScanResult({
        documentId: doc.id!,
        scanStatus: "clean",
        scanProvider: "guardduty",
        scanReference: "gd-evt-clean-1",
        scannedAt: new Date("2026-04-02T10:10:00.000Z"),
    });

    // Approval blocked BEFORE manual identity verification (clean alone is insufficient!)
    await assert.rejects(
        () => approveUc.execute(reviewerId, app.id!),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 409 &&
            err.code === "IDENTITY_VERIFICATION_INCOMPLETE"
    );

    // Invalid decision payload rejected
    await assert.rejects(
        () => verifyUc.execute(reviewerId, app.id!, { decision: "rejected" }),
        (err: unknown) => err instanceof AppError && err.statusCode === 400
    );

    // Manual confirmation succeeds when clean
    const verifiedRes = await verifyUc.execute(reviewerId, app.id!, { decision: "verified" });
    assert.equal(verifiedRes.identityVerificationStatus, "verified");
    assert.equal(verifiedRes.canApproveApplication, true);

    // Rescan resets scan to "scanning", clears manual verification, updates S3 versionId, and refuses infected docs
    const rescanRes = await rescanUc.execute(reviewerId, app.id!);
    assert.equal(rescanRes.scanStatus, "scanning");
    const docAfterRescan = await docRepo.findById(doc.id!);
    assert.equal(docAfterRescan?.identityVerificationStatus, "pending");

    // After rescan -> clean -> verify -> approve succeeds, setting 30d UTC expiry WITHOUT granting admin role
    await docRepo.recordScanResult({
        documentId: doc.id!,
        scanStatus: "clean",
        scanProvider: "guardduty",
        scanReference: "gd-evt-clean-2",
        scannedAt: new Date("2026-04-02T10:18:00.000Z"),
    });
    await verifyUc.execute(reviewerId, app.id!, { decision: "verified" });

    const approveNow = new Date("2026-04-02T10:25:00.000Z");
    const approved = await approveUc.execute(reviewerId, app.id!);
    assert.equal(approved.application.status, "approved");
    assert.equal(
        approved.application.approvalExpiresAt?.toISOString(),
        calculateApprovalExpiresAt(approveNow).toISOString()
    );
    const applicantAfter = await userRepo.findById(applicantId);
    assert.deepEqual(applicantAfter?.roles, ["user"]);
    assert.equal(applicantAfter?.activeRole, "user");

    // Disabled scanner rescan fails closed 503
    const disabledRescanUc = new RescanAdminApplicationDocumentUseCase(
        userRepo,
        appRepo,
        docRepo,
        s3,
        false
    );
    await assert.rejects(
        () => disabledRescanUc.execute(reviewerId, app.id!),
        (err: unknown) => err instanceof AppError && err.statusCode === 503
    );

    // Infected document refuses rescan 409
    await docRepo.recordScanResult({
        documentId: doc.id!,
        scanStatus: "infected",
        scanProvider: "guardduty",
        scanReference: "gd-evt-infected-rescan-block",
        scannedAt: new Date("2026-04-02T10:26:00.000Z"),
        scanFailureReason: "Threat found",
    });
    await assert.rejects(
        () => rescanUc.execute(reviewerId, app.id!),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 409 &&
            err.code === "IDENTITY_DOCUMENT_INFECTED"
    );
});

test("5. Express HTTP integration enforces CSRF on Super Admin identity/rescan routes while authenticating GuardDuty webhook", async (t) => {
    const jwtSecret = "test-jwt-secret-phase31-1234567890";

    const reviewerId = oid("99");
    const applicantId = oid("10");
    const { repo: userRepo } = createFakeUsersRepo([
        makeUser({ id: reviewerId, roles: ["user", "superadmin"], activeRole: "superadmin" }),
        makeUser({ id: applicantId, roles: ["user"], activeRole: "user" }),
    ]);

    const appRepo = new InMemoryVerificationAppRepository();
    const docRepo = new InMemoryIdentityDocumentRepository();
    const s3 = new MockS3FileStorageService();

    const doc = await docRepo.create(
        new AdminIdentityDocument({
            userId: applicantId,
            documentType: "passport",
            storageKey: `admin-applications/${applicantId}/doc-http/proof`,
            originalFileName: "proof.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 2048,
            uploadStatus: "attached",
            attachedApplicationId: oid("70"),
            uploadedAt: new Date("2026-04-02T10:00:00.000Z"),
            objectVersionId: "v-upload-1",
            objectETag: "etag-upload-1",
            scanStatus: "pending",
        })
    );
    const appRec = makeApplication({ id: oid("70"), userId: applicantId, docId: doc.id! });
    appRepo.seed(appRec);

    const guardDutyService = new GuardDutyIdentityDocumentVerificationService(docRepo, s3, {
        documentUrlTtlSeconds: 120,
        allowS3TagSync: false,
    });
    const webhookSecret = "guardduty-http-webhook-secret-32chars!!";
    const processScanUc = new ProcessGuardDutyScanResultUseCase(docRepo, {
        webhookSecret,
        expectedBucketName: "roadassist-private-bucket",
        expectedRegion: "ap-south-1",
        expectedAwsAccountId: "123456789012",
    });

    const noop = async () => {
        throw new Error("unused");
    };
    const saController = new SuperAdminApplicationController(
        { execute: noop },
        { execute: noop },
        new GetSuperAdminApplicationDetailsUseCase(userRepo, appRepo, docRepo, guardDutyService),
        { execute: noop },
        new GetSuperAdminApplicationDocumentAccessUseCase(userRepo, appRepo, docRepo, guardDutyService),
        new ApproveAdminApplicationUseCase(userRepo, appRepo, docRepo, guardDutyService),
        { execute: noop },
        new VerifyAdminApplicationIdentityUseCase(userRepo, appRepo, docRepo, guardDutyService),
        new RescanAdminApplicationDocumentUseCase(userRepo, appRepo, docRepo, s3, true)
    );
    const webhookController = new GuardDutyWebhookController(processScanUc);

    const allowedOrigins = new Set(["http://localhost:5173"]);
    const tokenService: ITokenService = {
        generateAccessToken: (p: TokenPayload) =>
            jwt.sign(p, jwtSecret, { algorithm: "HS256", expiresIn: "15m" }),
        generateRefreshToken: (p: RefreshTokenPayload) =>
            jwt.sign(p, jwtSecret, { algorithm: "HS256", expiresIn: "7d" }),
        verifyAccessToken: (t) =>
            jwt.verify(t, jwtSecret, { algorithms: ["HS256"] }) as TokenPayload,
        verifyRefreshToken: (t) =>
            jwt.verify(t, jwtSecret, { algorithms: ["HS256"] }) as RefreshTokenPayload,
    };
    const csrfService = new HmacCsrfTokenService("test-csrf-secret-32chars-minimum!!", 3600);
    const sessionResolver = new CsrfSessionContextResolver(tokenService, false);
    const cookieService = new CookieService();
    const csrfController = new CsrfController(
        csrfService,
        sessionResolver,
        cookieService,
        allowedOrigins,
        3600 * 1000,
        false
    );

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(cors({ origin: "http://localhost:5173", credentials: true }));
    app.use(originValidationMiddleware(allowedOrigins));
    app.use(csrfProtectionMiddleware(csrfService, sessionResolver));

    // Exact GuardDuty webhook mount (CSRF/Origin exempted, secret-verified)
    app.post("/api/webhooks/guardduty/s3-scan", asyncHandler(webhookController.handleS3ScanEvent));

    app.get("/api/auth/csrf-token", csrfController.issueToken);
    const saAuth = [authMiddleware(tokenService, userRepo), authorizeRoles("superadmin")];
    app.get("/api/superadmin/admin-applications/:id", ...saAuth, asyncHandler(saController.getApplicationDetails));
    app.get("/api/superadmin/admin-applications/:id/document", ...saAuth, asyncHandler(saController.getDocumentAccess));
    app.patch("/api/superadmin/admin-applications/:id/identity-verification", ...saAuth, asyncHandler(saController.verifyIdentityDocument));
    app.post("/api/superadmin/admin-applications/:id/document/rescan", ...saAuth, asyncHandler(saController.rescanIdentityDocument));
    app.patch("/api/superadmin/admin-applications/:id/approve", ...saAuth, asyncHandler(saController.approveApplication));
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => {
        server.closeAllConnections();
        server.close();
    });
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}/api`;
    const saJwt = tokenService.generateAccessToken({
        userId: reviewerId,
        email: "sa@roadassist.test",
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
        sid: "sa-sid-1",
    });

    // 1. GuardDuty webhook without Browser Origin/CSRF succeeds ONLY with valid webhook secret
    const badWebhookRes = await fetch(`${base}/webhooks/guardduty/s3-scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
        body: JSON.stringify(makeGuardDutyEvent({ objectKey: doc.storageKey })),
    });
    assert.equal(badWebhookRes.status, 401);

    const goodWebhookRes = await fetch(`${base}/webhooks/guardduty/s3-scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-guardduty-webhook-secret": webhookSecret },
        body: JSON.stringify(makeGuardDutyEvent({ objectKey: doc.storageKey })),
    });
    assert.equal(goodWebhookRes.status, 200);

    // 2. Super Admin verification WITHOUT CSRF token fails 403
    const noCsrfVerify = await fetch(`${base}/superadmin/admin-applications/${appRec.id}/identity-verification`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:5173",
            Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${saJwt}`,
        },
        body: JSON.stringify({ decision: "verified" }),
    });
    assert.equal(noCsrfVerify.status, 403);

    // 3. Mint CSRF token -> request document access -> verify identity -> approve!
    const csrfRes = await fetch(`${base}/auth/csrf-token`, {
        headers: { Origin: "http://localhost:5173", Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${saJwt}` },
    });
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

    const docRes = await fetch(`${base}/superadmin/admin-applications/${appRec.id}/document`, {
        headers: { Origin: "http://localhost:5173", Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${saJwt}` },
    });
    assert.equal(docRes.status, 200);
    const docBody = (await docRes.json()) as { data: { accessUrl: string; deliveryMode: string } };
    assert.equal(docBody.data.deliveryMode, "attachment");
    assert.ok(docBody.data.accessUrl.includes("attachment"));

    const verifyRes = await fetch(`${base}/superadmin/admin-applications/${appRec.id}/identity-verification`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:5173",
            "X-CSRF-Token": csrfToken,
            Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${saJwt}`,
        },
        body: JSON.stringify({ decision: "verified" }),
    });
    assert.equal(verifyRes.status, 200);

    const approveRes = await fetch(`${base}/superadmin/admin-applications/${appRec.id}/approve`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:5173",
            "X-CSRF-Token": csrfToken,
            Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${saJwt}`,
        },
    });
    assert.equal(approveRes.status, 200);
    const approveBody = (await approveRes.json()) as { data: { application: { status: string } } };
    assert.equal(approveBody.data.application.status, "approved");
});

test("6. Phase 3.2 Manual review configuration enforces non-production restriction, unknown provider failure, and S3 config gate", async () => {
    // Non-production explicit manual mode succeeds
    const devCfg = resolveAdminIdentityScanConfig({
        NODE_ENV: "development",
        ADMIN_IDENTITY_SCAN_PROVIDER: "manual",
    });
    assert.equal(devCfg.provider, "manual");
    assert.equal(devCfg.documentUrlTtlSeconds, 120);
    assert.equal(devCfg.allowS3TagSync, false);

    // Production explicitly rejects manual unscanned review mode
    assert.throws(
        () =>
            resolveAdminIdentityScanConfig({
                NODE_ENV: "production",
                ADMIN_IDENTITY_SCAN_PROVIDER: "manual",
            }),
        /prohibited|not allowed in production/i
    );

    // Unknown/unapproved provider fails safely
    assert.throws(
        () =>
            resolveAdminIdentityScanConfig({
                NODE_ENV: "development",
                ADMIN_IDENTITY_SCAN_PROVIDER: "clamav",
            }),
        /Unsupported ADMIN_IDENTITY_SCAN_PROVIDER/i
    );

    // Missing S3 config still blocks manual document access & approval
    const s3 = new MockS3FileStorageService();
    const unconfiguredManual = new ManualIdentityDocumentVerificationService(s3, {
        documentUrlTtlSeconds: 120,
        isStorageConfigured: () => false,
    });
    const doc = new AdminIdentityDocument({
        id: oid("81"),
        userId: oid("10"),
        documentType: "passport",
        storageKey: `admin-applications/${oid("10")}/doc-81/proof`,
        originalFileName: "id.jpg",
        verifiedMimeType: "image/jpeg",
        fileSizeBytes: 2048,
        uploadStatus: "attached",
        attachedApplicationId: oid("80"),
        uploadedAt: new Date("2026-04-02T10:00:00.000Z"),
        scanStatus: "pending",
    });
    const app = makeApplication({ id: oid("80"), userId: oid("10"), docId: oid("81") });

    const evalRes = await unconfiguredManual.evaluateReviewerDocumentAccess(doc, app);
    assert.equal(evalRes.documentReviewAvailable, false);
    assert.equal(evalRes.canApproveApplication, false);
    assert.equal(evalRes.statusCode, "DOCUMENT_REVIEW_UNAVAILABLE");

    await assert.rejects(
        () => unconfiguredManual.issueReviewerDocumentAccess(doc, app),
        (err: unknown) => err instanceof AppError && err.statusCode === 503
    );
    await assert.rejects(
        () => unconfiguredManual.assertSafeForApplicationApproval(doc, app),
        (err: unknown) => err instanceof AppError && err.statusCode === 503
    );
});

test("7. Phase 3.2 Manual review allows existing pending/legacy JPEGs, keeps scanStatus authentic, enforces dual-control & blocks infected files", async () => {
    const reviewerId = oid("99");
    const applicantId = oid("10");
    const wrongRoleReviewerId = oid("98");
    const otherUserId = oid("11");
    const { repo: userRepo } = createFakeUsersRepo([
        makeUser({ id: reviewerId, roles: ["user", "superadmin"], activeRole: "superadmin" }),
        makeUser({ id: wrongRoleReviewerId, roles: ["user", "superadmin"], activeRole: "user" }),
        makeUser({ id: applicantId, roles: ["user"], activeRole: "user" }),
        makeUser({ id: otherUserId, roles: ["user"], activeRole: "user" }),
    ]);

    const appRepo = new InMemoryVerificationAppRepository();
    const docRepo = new InMemoryIdentityDocumentRepository();
    const s3 = new MockS3FileStorageService();

    // Existing pending JPEG uploaded before enabling manual mode
    const pendingJpeg = await docRepo.create(
        new AdminIdentityDocument({
            userId: applicantId,
            documentType: "driving_license",
            storageKey: `admin-applications/${applicantId}/doc-jpeg/license`,
            originalFileName: "license.jpg",
            verifiedMimeType: "image/jpeg",
            fileSizeBytes: 4096,
            uploadStatus: "attached",
            attachedApplicationId: oid("91"),
            uploadedAt: new Date("2026-04-02T09:00:00.000Z"),
            objectVersionId: "v-jpeg-1",
            objectETag: "etag-jpeg-1",
            scanStatus: "pending",
        })
    );
    const app = makeApplication({ id: oid("91"), userId: applicantId, docId: pendingJpeg.id! });
    appRepo.seed(app);

    const manualService = new ManualIdentityDocumentVerificationService(s3, {
        documentUrlTtlSeconds: 120,
        isStorageConfigured: () => true,
        clock: () => new Date("2026-04-02T11:00:00.000Z"),
    });

    const detailsUc = new GetSuperAdminApplicationDetailsUseCase(
        userRepo,
        appRepo,
        docRepo,
        manualService
    );
    const reviewerAccessUc = new GetSuperAdminApplicationDocumentAccessUseCase(
        userRepo,
        appRepo,
        docRepo,
        manualService
    );
    const ownerAccessUc = new GetAdminIdentityDocumentAccessUseCase(
        userRepo,
        docRepo,
        s3,
        () => new Date("2026-04-02T11:00:00.000Z"),
        manualService
    );
    const verifyUc = new VerifyAdminApplicationIdentityUseCase(
        userRepo,
        appRepo,
        docRepo,
        manualService,
        () => new Date("2026-04-02T11:05:00.000Z")
    );
    const approveNow = new Date("2026-04-02T11:10:00.000Z");
    const approveUc = new ApproveAdminApplicationUseCase(
        userRepo,
        appRepo,
        docRepo,
        manualService,
        () => approveNow
    );
    const rejectUc = new RejectAdminApplicationUseCase(
        userRepo,
        appRepo,
        () => new Date("2026-04-02T11:10:00.000Z")
    );

    // 1. Wrong active role & wrong applicant blocked
    await assert.rejects(
        () => reviewerAccessUc.execute(wrongRoleReviewerId, app.id!),
        (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
    await assert.rejects(
        () => ownerAccessUc.execute(otherUserId, pendingJpeg.id!),
        (err: unknown) => err instanceof AppError && err.statusCode === 404
    );

    // 2. Existing pending JPEG evaluates available for manual review, approval still blocked until manual verification
    const initialDetails = await detailsUc.execute(reviewerId, app.id!);
    assert.equal(initialDetails.identityDocument.reviewMode, "manual");
    assert.equal(initialDetails.identityDocument.documentReviewAvailable, true);
    assert.equal(initialDetails.identityDocument.canApproveApplication, false);
    assert.equal(initialDetails.identityDocument.scanStatus, "pending");
    assert.ok(
        initialDetails.identityDocument.securityNotice.includes(
            "Manual document review. This document has not undergone automated malware scanning."
        )
    );

    // GuardDuty mode still strictly blocks this same pending document
    const guardDutyService = new GuardDutyIdentityDocumentVerificationService(docRepo, s3, {
        documentUrlTtlSeconds: 120,
        allowS3TagSync: false,
    });
    const gdEval = await guardDutyService.evaluateReviewerDocumentAccess(pendingJpeg, app);
    assert.equal(gdEval.documentReviewAvailable, false);
    assert.equal(gdEval.canApproveApplication, false);

    // 3. Super Admin and owner can generate short-lived attachment signed URLs WITHOUT changing scanStatus or auto-verifying
    const reviewerAccess = await reviewerAccessUc.execute(reviewerId, app.id!);
    assert.equal(reviewerAccess.available, true);
    assert.equal(reviewerAccess.deliveryMode, "attachment");
    assert.equal(reviewerAccess.expiresInSeconds, 120);
    assert.ok(reviewerAccess.accessUrl?.includes("response-content-disposition=attachment"));

    const ownerAccess = await ownerAccessUc.execute(applicantId, pendingJpeg.id!);
    assert.equal(ownerAccess.deliveryMode, "attachment");

    const docAfterDownload = await docRepo.findById(pendingJpeg.id!);
    assert.equal(docAfterDownload?.scanStatus, "pending");
    assert.equal(docAfterDownload?.identityVerificationStatus, "pending");

    // 4. Approval BEFORE manual verification fails 409
    await assert.rejects(
        () => approveUc.execute(reviewerId, app.id!),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 409 &&
            err.code === "IDENTITY_VERIFICATION_INCOMPLETE"
    );

    // 5. Invalid manual decision rejected 400
    await assert.rejects(
        () => verifyUc.execute(reviewerId, app.id!, { decision: "auto" }),
        (err: unknown) => err instanceof AppError && err.statusCode === 400
    );

    // 6. Explicit manual confirmation records reviewerId + timestamp without fabricating scanStatus="clean"
    const verifyRes = await verifyUc.execute(reviewerId, app.id!, { decision: "verified" });
    assert.equal(verifyRes.identityVerificationStatus, "verified");
    assert.equal(verifyRes.identityVerifiedBy, reviewerId);
    assert.equal(verifyRes.canApproveApplication, true);

    const docAfterVerify = await docRepo.findById(pendingJpeg.id!);
    assert.equal(docAfterVerify?.scanStatus, "pending");
    assert.equal(docAfterVerify?.identityVerificationStatus, "verified");

    // 7. Concurrent approve vs reject stays atomic (1 winner, 1 conflict) and sets 30d UTC expiry without granting admin role
    const [approveRes, rejectRes] = await Promise.allSettled([
        approveUc.execute(reviewerId, app.id!),
        rejectUc.execute(reviewerId, app.id!, {
            reason: "Concurrent rejection conflict check during approval.",
        }),
    ]);
    assert.equal([approveRes, rejectRes].filter((r) => r.status === "fulfilled").length, 1);
    assert.equal([approveRes, rejectRes].filter((r) => r.status === "rejected").length, 1);
    if (approveRes.status === "fulfilled") {
        assert.equal(approveRes.value.application.status, "approved");
        assert.equal(
            approveRes.value.application.approvalExpiresAt?.toISOString(),
            calculateApprovalExpiresAt(approveNow).toISOString()
        );
    }
    const applicantUser = await userRepo.findById(applicantId);
    assert.deepEqual(applicantUser?.roles, ["user"]);
    assert.equal(applicantUser?.activeRole, "user");

    // 8. Known infected document remains STRICTLY blocked in manual mode (review, download, verification, approval)
    const infectedDoc = await docRepo.create(
        new AdminIdentityDocument({
            userId: applicantId,
            documentType: "passport",
            storageKey: `admin-applications/${applicantId}/doc-infected/proof`,
            originalFileName: "bad.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 2048,
            uploadStatus: "attached",
            attachedApplicationId: oid("92"),
            uploadedAt: new Date("2026-04-02T12:00:00.000Z"),
            scanStatus: "infected",
            scanFailureReason: "Detected EICAR signature",
        })
    );
    const infectedApp = makeApplication({ id: oid("92"), userId: applicantId, docId: infectedDoc.id! });
    appRepo.seed(infectedApp);

    const infectedEval = await manualService.evaluateReviewerDocumentAccess(infectedDoc, infectedApp);
    assert.equal(infectedEval.documentReviewAvailable, false);
    assert.equal(infectedEval.canApproveApplication, false);
    assert.equal(infectedEval.statusCode, "IDENTITY_DOCUMENT_INFECTED");

    await assert.rejects(
        () => reviewerAccessUc.execute(reviewerId, infectedApp.id!),
        (err: unknown) => err instanceof AppError && err.code === "IDENTITY_DOCUMENT_INFECTED"
    );
    await assert.rejects(
        () => verifyUc.execute(reviewerId, infectedApp.id!, { decision: "verified" }),
        (err: unknown) => err instanceof AppError && err.code === "IDENTITY_DOCUMENT_INFECTED"
    );
    await assert.rejects(
        () => approveUc.execute(reviewerId, infectedApp.id!),
        (err: unknown) => err instanceof AppError && err.code === "IDENTITY_DOCUMENT_INFECTED"
    );
});
