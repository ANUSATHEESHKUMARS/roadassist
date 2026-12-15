import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.ts";
import type { ILogger } from "../src/application/contracts/ILogger.ts";
import type { ITokenService } from "../src/application/contracts/ITokenService.ts";
import { resolveAdminApplicationTermsVersion } from "../src/application/constants/adminApplicationConfig.ts";
import { HttpStatusCode } from "../src/application/enum/httpCodes.ts";
import { GetAdminApplicationHistoryUseCase } from "../src/application/useCase/adminApplication/GetAdminApplicationHistoryUseCase.ts";
import { GetAdminIdentityDocumentAccessUseCase } from "../src/application/useCase/adminApplication/GetAdminIdentityDocumentAccessUseCase.ts";
import { GetMyAdminApplicationUseCase } from "../src/application/useCase/adminApplication/GetMyAdminApplicationUseCase.ts";
import { SubmitAdminApplicationUseCase } from "../src/application/useCase/adminApplication/SubmitAdminApplicationUseCase.ts";
import { UploadAdminIdentityDocumentUseCase } from "../src/application/useCase/adminApplication/UploadAdminIdentityDocumentUseCase.ts";
import { WithdrawAdminApplicationUseCase } from "../src/application/useCase/adminApplication/WithdrawAdminApplicationUseCase.ts";
import { AdminApplication } from "../src/domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityUploadStatus } from "../src/domain/adminApplication/AdminApplicationStatus.ts";
import {
    ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
    AdminIdentityDocument,
} from "../src/domain/adminApplication/AdminIdentityDocument.ts";
import { DomainError } from "../src/domain/errors/DomainError.ts";
import type {
    AdminApplicationStatsCounts,
    ApprovePendingApplicationParams,
    IAdminApplicationRepository,
    ListAdminApplicationsForReviewParams,
    PaginatedAdminApplicationsResult,
    RejectPendingApplicationParams,
} from "../src/domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../src/domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.ts";
import { User, type UserRole } from "../src/domain/User/entities/User.ts";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.ts";
import { AdminApplicationModel } from "../src/infrastructure/databases/models/AdminApplicationModel.ts";
import { AdminIdentityDocumentModel } from "../src/infrastructure/databases/models/AdminIdentityDocumentModel.ts";
import { MongoAdminApplicationRepository } from "../src/infrastructure/repositories/MongoAdminApplicationRepository.ts";
import { MongoAdminIdentityDocumentRepository } from "../src/infrastructure/repositories/MongoAdminIdentityDocumentRepository.ts";
import {
    RedisAdminDocumentUploadRateLimiter,
    type RedisEvalClient,
} from "../src/infrastructure/services/RedisAdminDocumentUploadRateLimiter.ts";
import { AdminApplicationController } from "../src/presentation/controllers/AdminApplicationController.ts";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.ts";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.ts";
import { uploadAdminIdentityDocumentMiddleware } from "../src/presentation/middlewares/uploadAdminIdentityDocument.ts";
import { AppError } from "../src/shared/errors/AppError.ts";
import { BadRequest } from "../src/shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.ts";
import { NotfoundError } from "../src/shared/errors/NotFoundError.ts";

const PDF_SAMPLE = Buffer.concat([
    Buffer.from("%PDF-1.4\n1 0 obj\n"),
    Buffer.alloc(64, 0x20),
]);
const JPEG_SAMPLE = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.alloc(64, 0x11),
]);
const PNG_SAMPLE = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(64, 0x22),
]);
const EXE_SAMPLE = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(64)]);
const ZIP_SAMPLE = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.alloc(64),
]);

function oid(suffix: string): string {
    return suffix.padStart(24, "b");
}

class InMemoryAdminApplicationRepository
    implements IAdminApplicationRepository
{
    public readonly records = new Map<string, AdminApplication>();
    private seq = 1;

    constructor(seed: AdminApplication[] = []) {
        for (const app of seed) {
            const id = app.id ?? new Types.ObjectId().toString();
            this.records.set(id, this.cloneWithId(app, id));
        }
    }

    private cloneWithId(app: AdminApplication, id: string): AdminApplication {
        return new AdminApplication({
            id,
            userId: app.userId,
            applicantFullName: app.applicantFullName,
            applicantEmail: app.applicantEmail,
            applicantPhoneNumber: app.applicantPhoneNumber,
            address: app.address,
            occupation: app.occupation,
            ...(app.managementExperience !== undefined
                ? { managementExperience: app.managementExperience }
                : {}),
            motivation: app.motivation,
            identityDocumentId: app.identityDocumentId,
            identityDocumentType: app.identityDocumentType,
            termsAccepted: app.termsAccepted,
            termsAcceptedAt: app.termsAcceptedAt,
            termsVersion: app.termsVersion,
            status: app.status,
            ...(app.rejectionReason !== undefined
                ? { rejectionReason: app.rejectionReason }
                : {}),
            ...(app.reviewedBy !== undefined ? { reviewedBy: app.reviewedBy } : {}),
            ...(app.reviewedAt !== undefined ? { reviewedAt: app.reviewedAt } : {}),
            ...(app.approvalExpiresAt !== undefined
                ? { approvalExpiresAt: app.approvalExpiresAt }
                : {}),
            ...(app.withdrawnAt !== undefined
                ? { withdrawnAt: app.withdrawnAt }
                : {}),
            createdAt: app.createdAt ?? new Date(1_700_000_000_000 + this.seq * 1000),
            updatedAt: app.updatedAt ?? new Date(1_700_000_000_000 + this.seq * 1000),
        });
    }

    snapshot(): Map<string, AdminApplication> {
        return new Map(this.records);
    }

    restore(snap: Map<string, AdminApplication>): void {
        this.records.clear();
        for (const [k, v] of snap.entries()) {
            this.records.set(k, v);
        }
    }

    async create(
        application: AdminApplication
    ): Promise<AdminApplication> {
        // Mirror partial unique index { userId: 1 } for status pending/approved
        for (const existing of this.records.values()) {
            if (
                existing.userId === application.userId &&
                (existing.status === "pending" || existing.status === "approved")
            ) {
                throw new AppError(
                    "An active Admin application already exists for this account",
                    HttpStatusCode.CONFILCT,
                    "ADMIN_APPLICATION_ALREADY_EXISTS"
                );
            }
            if (existing.identityDocumentId === application.identityDocumentId) {
                throw new AppError(
                    "Identity document is already attached to another application",
                    HttpStatusCode.CONFILCT,
                    "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
                );
            }
        }

        const id = new Types.ObjectId().toString();
        const now = new Date(1_700_000_000_000 + this.seq++ * 1000);
        const created = new AdminApplication({
            id,
            userId: application.userId,
            applicantFullName: application.applicantFullName,
            applicantEmail: application.applicantEmail,
            applicantPhoneNumber: application.applicantPhoneNumber,
            address: application.address,
            occupation: application.occupation,
            ...(application.managementExperience !== undefined
                ? { managementExperience: application.managementExperience }
                : {}),
            motivation: application.motivation,
            identityDocumentId: application.identityDocumentId,
            identityDocumentType: application.identityDocumentType,
            termsAccepted: application.termsAccepted,
            termsAcceptedAt: application.termsAcceptedAt,
            termsVersion: application.termsVersion,
            status: application.status,
            createdAt: application.createdAt ?? now,
            updatedAt: application.updatedAt ?? now,
        });
        this.records.set(id, created);
        return created;
    }

    async findById(id: string): Promise<AdminApplication | null> {
        return this.records.get(id) ?? null;
    }

    async findByIdAndUserId(
        id: string,
        userId: string
    ): Promise<AdminApplication | null> {
        const found = this.records.get(id);
        return found && found.userId === userId ? found : null;
    }

    async findActiveByUserId(userId: string): Promise<AdminApplication | null> {
        for (const app of this.records.values()) {
            if (
                app.userId === userId &&
                (app.status === "pending" || app.status === "approved")
            ) {
                return app;
            }
        }
        return null;
    }

    async findLatestByUserId(userId: string): Promise<AdminApplication | null> {
        const list = Array.from(this.records.values())
            .filter((a) => a.userId === userId)
            .sort(
                (a, b) =>
                    (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
            );
        return list[0] ?? null;
    }

    async findLatestRejectedByUserId(
        userId: string
    ): Promise<AdminApplication | null> {
        const list = Array.from(this.records.values())
            .filter((a) => a.userId === userId && a.status === "rejected")
            .sort((a, b) => {
                const bTime =
                    b.getEffectiveRejectionTimestamp()?.getTime() ?? 0;
                const aTime =
                    a.getEffectiveRejectionTimestamp()?.getTime() ?? 0;
                return bTime - aTime;
            });
        return list[0] ?? null;
    }

    async findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedAdminApplicationsResult> {
        const owned = Array.from(this.records.values())
            .filter((a) => a.userId === userId)
            .sort(
                (a, b) =>
                    (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
            );
        const start = (page - 1) * limit;
        return {
            applications: owned.slice(start, start + limit),
            total: owned.length,
        };
    }

    async withdrawPendingByOwner(
        applicationId: string,
        userId: string,
        withdrawnAt: Date
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(applicationId);
        if (
            !existing ||
            existing.userId !== userId ||
            existing.status !== "pending"
        ) {
            return null;
        }
        const withdrawn = existing.withdraw(withdrawnAt);
        const stored = this.cloneWithId(withdrawn, applicationId);
        this.records.set(applicationId, stored);
        return stored;
    }

    async listApplicationsForReview(
        params: ListAdminApplicationsForReviewParams
    ): Promise<PaginatedAdminApplicationsResult> {
        const searchLower = params.search?.trim().toLowerCase();
        const filtered = Array.from(this.records.values()).filter((app) => {
            const effectiveStatus = app.getEffectiveStatus(params.now);
            if (params.status !== "all" && effectiveStatus !== params.status) {
                return false;
            }
            if (searchLower) {
                const hay = `${app.applicantFullName} ${app.applicantEmail} ${app.applicantPhoneNumber}`.toLowerCase();
                if (!hay.includes(searchLower)) {
                    return false;
                }
            }
            return true;
        });
        const start = (params.page - 1) * params.limit;
        return {
            applications: filtered.slice(start, start + params.limit),
            total: filtered.length,
        };
    }

    async getApplicationStats(now: Date): Promise<AdminApplicationStatsCounts> {
        const stats: AdminApplicationStatsCounts = {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
            withdrawn: 0,
            expired: 0,
        };
        for (const app of this.records.values()) {
            stats.total += 1;
            const effective = app.getEffectiveStatus(now);
            stats[effective] += 1;
        }
        return stats;
    }

    async approvePending(
        params: ApprovePendingApplicationParams
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") {
            return null;
        }
        const approved = existing.approve(params.reviewerId, params.reviewedAt);
        const stored = this.cloneWithId(approved, params.applicationId);
        this.records.set(params.applicationId, stored);
        return stored;
    }

    async rejectPending(
        params: RejectPendingApplicationParams
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") {
            return null;
        }
        const rejected = existing.reject(
            params.reviewerId,
            params.rejectionReason,
            params.reviewedAt
        );
        const stored = this.cloneWithId(rejected, params.applicationId);
        this.records.set(params.applicationId, stored);
        return stored;
    }

    async expireElapsedApprovalById(
        applicationId: string,
        now: Date
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(applicationId);
        if (
            !existing ||
            existing.status !== "approved" ||
            !existing.isApprovalExpired(now)
        ) {
            return null;
        }
        const expired = existing.markExpired();
        const stored = this.cloneWithId(expired, applicationId);
        this.records.set(applicationId, stored);
        return stored;
    }

    async expireElapsedApprovedForUser(
        userId: string,
        now: Date
    ): Promise<number> {
        let count = 0;
        for (const [id, app] of this.records.entries()) {
            if (
                app.userId === userId &&
                app.status === "approved" &&
                app.isApprovalExpired(now)
            ) {
                this.records.set(id, this.cloneWithId(app.markExpired(), id));
                count += 1;
            }
        }
        return count;
    }
}

class InMemoryAdminIdentityDocumentRepository
    implements IAdminIdentityDocumentRepository
{
    public readonly docs = new Map<string, AdminIdentityDocument>();
    public forceFailCreate = false;
    public forceFailAttach = false;

    constructor(seed: AdminIdentityDocument[] = []) {
        for (const doc of seed) {
            const id = doc.id ?? new Types.ObjectId().toString();
            this.docs.set(id, this.cloneWithId(doc, id));
        }
    }

    private cloneWithId(
        doc: AdminIdentityDocument,
        id: string
    ): AdminIdentityDocument {
        return new AdminIdentityDocument({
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
            ...(doc.scanProvider !== undefined
                ? { scanProvider: doc.scanProvider }
                : {}),
            ...(doc.scanReference !== undefined
                ? { scanReference: doc.scanReference }
                : {}),
            ...(doc.scannedAt !== undefined
                ? { scannedAt: doc.scannedAt }
                : {}),
            identityVerificationStatus: doc.identityVerificationStatus,
            createdAt: doc.createdAt ?? doc.uploadedAt,
            updatedAt: doc.updatedAt ?? doc.uploadedAt,
        });
    }

    snapshot(): Map<string, AdminIdentityDocument> {
        return new Map(this.docs);
    }

    restore(snap: Map<string, AdminIdentityDocument>): void {
        this.docs.clear();
        for (const [k, v] of snap.entries()) {
            this.docs.set(k, v);
        }
    }

    async create(doc: AdminIdentityDocument): Promise<AdminIdentityDocument> {
        if (this.forceFailCreate) {
            throw new Error("Simulated metadata persistence failure");
        }
        const id = doc.id ?? new Types.ObjectId().toString();
        const persisted = this.cloneWithId(doc, id);
        this.docs.set(id, persisted);
        return persisted;
    }

    async findById(id: string): Promise<AdminIdentityDocument | null> {
        return this.docs.get(id) ?? null;
    }

    async findByStorageKey(
        storageKey: string
    ): Promise<AdminIdentityDocument | null> {
        for (const doc of this.docs.values()) {
            if (doc.storageKey === storageKey) {
                return doc;
            }
        }
        return null;
    }

    async findOwnedDocument(
        documentId: string,
        userId: string
    ): Promise<AdminIdentityDocument | null> {
        const doc = this.docs.get(documentId);
        return doc && doc.userId === userId ? doc : null;
    }

    async attachToApplication(
        documentId: string,
        userId: string,
        applicationId: string
    ): Promise<AdminIdentityDocument | null> {
        if (this.forceFailAttach) {
            return null;
        }
        const doc = this.docs.get(documentId);
        if (
            !doc ||
            doc.userId !== userId ||
            doc.uploadStatus !== "uploaded" ||
            doc.attachedApplicationId !== null
        ) {
            return null;
        }
        const attached = doc.markAttached(applicationId);
        this.docs.set(documentId, attached);
        return attached;
    }

    async updateUploadState(
        documentId: string,
        userId: string,
        uploadStatus: AdminIdentityUploadStatus
    ): Promise<AdminIdentityDocument | null> {
        const doc = this.docs.get(documentId);
        if (!doc || doc.userId !== userId || doc.attachedApplicationId !== null) {
            return null;
        }
        const updated = new AdminIdentityDocument({
            ...(doc.id !== undefined ? { id: doc.id } : {}),
            userId: doc.userId,
            documentType: doc.documentType,
            storageKey: doc.storageKey,
            originalFileName: doc.originalFileName,
            verifiedMimeType: doc.verifiedMimeType,
            fileSizeBytes: doc.fileSizeBytes,
            uploadStatus,
            attachedApplicationId: null,
            uploadedAt: doc.uploadedAt,
        });
        this.docs.set(documentId, updated);
        return updated;
    }

    async countRecentUploadsByUser(userId: string, since: Date): Promise<number> {
        let count = 0;
        for (const doc of this.docs.values()) {
            if (doc.userId === userId && doc.uploadedAt >= since) {
                count++;
            }
        }
        return count;
    }

    async recordScanResult(params: {
        documentId: string;
        scanStatus: "pending" | "scanning" | "clean" | "infected" | "failed";
        scanProvider: string;
        scanReference: string;
        scannedAt: Date;
        scanFailureReason?: string;
    }): Promise<AdminIdentityDocument | null> {
        const doc = this.docs.get(params.documentId);
        if (!doc) return null;
        const updated = new AdminIdentityDocument({
            id: doc.id!,
            userId: doc.userId,
            documentType: doc.documentType,
            storageKey: doc.storageKey,
            originalFileName: doc.originalFileName,
            verifiedMimeType: doc.verifiedMimeType,
            fileSizeBytes: doc.fileSizeBytes,
            uploadStatus: doc.uploadStatus,
            attachedApplicationId: doc.attachedApplicationId,
            uploadedAt: doc.uploadedAt,
            scanStatus: params.scanStatus,
            scanProvider: params.scanProvider,
            scanReference: params.scanReference,
            scannedAt: params.scannedAt,
            ...(params.scanFailureReason
                ? { scanFailureReason: params.scanFailureReason }
                : {}),
        });
        this.docs.set(params.documentId, updated);
        return updated;
    }

    async markIdentityVerified(): Promise<AdminIdentityDocument | null> {
        return null;
    }

    async resetForRescan(): Promise<AdminIdentityDocument | null> {
        return null;
    }
}

function createFakeTransactionManager(
    appRepo: InMemoryAdminApplicationRepository,
    docRepo: InMemoryAdminIdentityDocumentRepository
): ITransactionManager {
    return {
        async execute<T>(
            operation: (tx: ITransactionContext) => Promise<T>
        ): Promise<T> {
            const appSnap = appRepo.snapshot();
            const docSnap = docRepo.snapshot();
            try {
                return await operation({} as ITransactionContext);
            } catch (error) {
                appRepo.restore(appSnap);
                docRepo.restore(docSnap);
                throw error;
            }
        },
    };
}

function createMockS3() {
    const objects = new Map<string, { buffer: Buffer; mimeType: string }>();
    let failUpload = false;
    let failDelete = false;
    let seq = 1;

    const service: IFileStorageService = {
        async upload(file: Buffer, folder: string, contentType: string) {
            if (failUpload) {
                throw new Error("Simulated S3 upload outage");
            }
            const key = `${folder}/${1700000000000 + seq++}`;
            objects.set(key, { buffer: file, mimeType: contentType });
            return key;
        },
        async getUrl(fileKey: string, expiresInSeconds = 3600) {
            return `https://signed.local/${fileKey}?X-Amz-Expires=${expiresInSeconds}`;
        },
        async delete(fileKey: string) {
            if (failDelete) {
                throw new Error("Simulated S3 delete outage");
            }
            objects.delete(fileKey);
        },
    };

    return {
        service,
        objects,
        setFailUpload: (val: boolean) => {
            failUpload = val;
        },
        setFailDelete: (val: boolean) => {
            failDelete = val;
        },
    };
}

function makeUser(
    id: string,
    overrides: Partial<{
        fullName: string;
        email: string;
        phoneNumber: string;
        roles: UserRole[];
        status: "active" | "blocked";
        activeRole: UserRole;
    }> = {}
): User {
    return new User(
        overrides.fullName !== undefined ? overrides.fullName : "Alice Applicant",
        overrides.email !== undefined ? overrides.email : "alice@roadassist.in",
        overrides.phoneNumber !== undefined ? overrides.phoneNumber : "9876543210",
        "hashed-pw",
        overrides.roles ?? ["user"],
        id,
        undefined,
        "LOCAL",
        overrides.status ?? "active",
        overrides.activeRole ?? "user"
    );
}

function createUserRepo(usersList: User[]): IUserRepository {
    const map = new Map(usersList.map((u) => [u.userId ?? "", u]));
    return {
        async findById(id: string) {
            return map.get(id) ?? null;
        },
    } as unknown as IUserRepository;
}

function createInMemoryRedisRateLimiter(
    maxAttempts = 10,
    windowMs = 60 * 60 * 1000
): {
    limiter: RedisAdminDocumentUploadRateLimiter;
    setReady: (ready: boolean) => void;
    setThrowError: (err: Error | null) => void;
} {
    const zsets = new Map<string, Map<string, number>>();
    const expiries = new Map<string, number>();
    let ready = true;
    let forcedError: Error | null = null;

    const evalClient: RedisEvalClient = {
        get isReady() {
            return ready;
        },
        async eval(
            _script: string,
            options: { keys: string[]; arguments: string[] }
        ): Promise<unknown> {
            if (forcedError) {
                throw forcedError;
            }
            const key = options.keys[0] ?? "";
            const nowMs = Number(options.arguments[0]);
            const winMs = Number(options.arguments[1]);
            const limit = Number(options.arguments[2]);
            const member = options.arguments[3] ?? "";

            const expiryAt = expiries.get(key);
            if (expiryAt !== undefined && nowMs >= expiryAt) {
                zsets.delete(key);
                expiries.delete(key);
            }

            let set = zsets.get(key);
            if (!set) {
                set = new Map<string, number>();
                zsets.set(key, set);
            }

            // ZREMRANGEBYSCORE key -inf (nowMs - winMs)
            const cutoff = nowMs - winMs;
            for (const [m, score] of set.entries()) {
                if (score <= cutoff) {
                    set.delete(m);
                }
            }

            if (set.size >= limit) {
                expiries.set(key, nowMs + winMs);
                return [0, set.size];
            }

            set.set(member, nowMs);
            expiries.set(key, nowMs + winMs);
            return [1, set.size];
        },
    };

    const noopLogger: ILogger = {
        info() {},
        error() {},
        warn() {},
        debug() {},
    };

    return {
        limiter: new RedisAdminDocumentUploadRateLimiter(
            evalClient,
            noopLogger,
            maxAttempts,
            windowMs
        ),
        setReady: (val: boolean) => {
            ready = val;
        },
        setThrowError: (err: Error | null) => {
            forcedError = err;
        },
    };
}

function createMockRes() {
    let statusCode = 200;
    let body: unknown = null;
    const headers = new Map<string, string>();
    const res = {
        setHeader(name: string, value: string) {
            headers.set(name.toLowerCase(), value);
            return res;
        },
        status(code: number) {
            statusCode = code;
            return res;
        },
        json(payload: unknown) {
            body = payload;
            return res;
        },
    } as unknown as Response;

    return {
        res,
        getStatus: () => statusCode,
        getBody: () => body as Record<string, unknown>,
        getHeader: (name: string) => headers.get(name.toLowerCase()),
    };
}

function runMiddleware(
    mw: (req: Request, res: Response, next: NextFunction) => unknown,
    req: Request,
    res: Response
): Promise<unknown> {
    return new Promise((resolve) => {
        const next: NextFunction = (err?: unknown) => resolve(err);
        Promise.resolve(mw(req, res, next)).catch(resolve);
    });
}

const VALID_SUBMIT_BODY = {
    address: "TC 14/2045, Pattom Palace Road, Trivandrum, Kerala",
    occupation: "Operations Manager",
    managementExperience: "Managed 15 technicians across 3 hubs",
    motivation:
        "I want to verify mechanics efficiently and maintain high service standards across RoadAssist.",
    termsAccepted: true,
    termsVersion: "UNAPPROVED_DRAFT_TERMS_V1",
};

// =========================================================================
// 1. Domain Entity Tests
// =========================================================================

test("Phase 2 Domain: validates AdminApplication & AdminIdentityDocument invariants and transitions", () => {
    const userId = oid("1");
    const docId = oid("2");
    const now = new Date("2026-12-12T10:00:00.000Z");

    const doc = new AdminIdentityDocument({
        id: docId,
        userId,
        documentType: "passport",
        storageKey: `admin-applications/${userId}/uuid-1/170000`,
        originalFileName: "../../secret/passport.pdf",
        verifiedMimeType: "application/pdf",
        fileSizeBytes: 2048,
        uploadStatus: "uploaded",
        attachedApplicationId: null,
        uploadedAt: now,
    });
    assert.equal(doc.originalFileName, "passport.pdf");

    // Reject path outside owner namespace
    assert.throws(
        () =>
            new AdminIdentityDocument({
                userId,
                documentType: "passport",
                storageKey: "admin-applications/someone-else/uuid-1",
                originalFileName: "p.pdf",
                verifiedMimeType: "application/pdf",
                fileSizeBytes: 100,
                uploadStatus: "uploaded",
                attachedApplicationId: null,
                uploadedAt: now,
            }),
        DomainError
    );

    const app = AdminApplication.createNew({
        userId,
        applicantFullName: "Alice",
        applicantEmail: "alice@test.com",
        applicantPhoneNumber: "9876543210",
        address: VALID_SUBMIT_BODY.address,
        occupation: VALID_SUBMIT_BODY.occupation,
        motivation: VALID_SUBMIT_BODY.motivation,
        identityDocumentId: docId,
        identityDocumentType: "passport",
        termsAccepted: true,
        termsAcceptedAt: now,
        termsVersion: "V1",
    });

    assert.equal(app.status, "pending");
    assert.equal(app.userId, userId);
    assert.equal(app.identityDocumentId, docId);

    const withdrawn = app.withdraw(new Date("2026-12-12T11:00:00.000Z"));
    assert.equal(withdrawn.status, "withdrawn");
    assert.equal(withdrawn.userId, userId);
    assert.equal(withdrawn.identityDocumentId, docId);

    // Invalid withdrawal from withdrawn / approved
    assert.throws(() => withdrawn.withdraw(now), DomainError);
    assert.throws(
        () =>
            new AdminApplication({
                userId,
                applicantFullName: "Alice",
                applicantEmail: "alice@test.com",
                applicantPhoneNumber: "9876543210",
                address: VALID_SUBMIT_BODY.address,
                occupation: VALID_SUBMIT_BODY.occupation,
                motivation: VALID_SUBMIT_BODY.motivation,
                identityDocumentId: docId,
                identityDocumentType: "passport",
                termsAccepted: true,
                termsAcceptedAt: now,
                termsVersion: "V1",
                status: "approved",
            }).withdraw(now),
        DomainError
    );
});

// =========================================================================
// 2. Applicant Eligibility & Profile Completeness Tests
// =========================================================================

test("Phase 2 Eligibility: accepts eligible user & mechanic-as-user; blocks invalid roles, admins, blocked & incomplete Google profiles", async () => {
    const uEligible = oid("10");
    const uMechanicAsUser = oid("11");
    const uMechanicActive = oid("12");
    const uAdmin = oid("13");
    const uSuperAdmin = oid("14");
    const uBlocked = oid("15");
    const uIncompleteGoogle = oid("16");

    const users = createUserRepo([
        makeUser(uEligible),
        makeUser(uMechanicAsUser, {
            roles: ["user", "mechanic"],
            activeRole: "user",
        }),
        makeUser(uMechanicActive, {
            roles: ["user", "mechanic"],
            activeRole: "mechanic",
        }),
        makeUser(uAdmin, { roles: ["user", "admin"], activeRole: "user" }),
        makeUser(uSuperAdmin, {
            roles: ["user", "superadmin"],
            activeRole: "user",
        }),
        makeUser(uBlocked, { status: "blocked" }),
        makeUser(uIncompleteGoogle, { phoneNumber: "" }),
    ]);

    const s3 = createMockS3();
    const docRepo = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: oid("101"),
            userId: uEligible,
            documentType: "driving_license",
            storageKey: `admin-applications/${uEligible}/u1/1`,
            originalFileName: "dl.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 500,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
        new AdminIdentityDocument({
            id: oid("102"),
            userId: uMechanicAsUser,
            documentType: "passport",
            storageKey: `admin-applications/${uMechanicAsUser}/u2/1`,
            originalFileName: "p.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 500,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
    ]);

    const appRepo = new InMemoryAdminApplicationRepository();
    const txMgr = createFakeTransactionManager(appRepo, docRepo);
    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        txMgr
    );
    const uploadUseCase = new UploadAdminIdentityDocumentUseCase(
        users,
        appRepo,
        docRepo,
        s3.service,
        createInMemoryRedisRateLimiter().limiter
    );

    const submitted = await submitUseCase.execute(uEligible, {
        ...VALID_SUBMIT_BODY,
        identityDocumentId: oid("101"),
    });
    assert.equal(submitted.status, "pending");

    const mechanicSubmitted = await submitUseCase.execute(uMechanicAsUser, {
        ...VALID_SUBMIT_BODY,
        identityDocumentId: oid("102"),
    });
    assert.equal(mechanicSubmitted.status, "pending");

    // Ineligible accounts rejected cleanly
    for (const [uid, expectedErr] of [
        [uMechanicActive, ForbiddenError],
        [uAdmin, ForbiddenError],
        [uSuperAdmin, ForbiddenError],
        [uBlocked, ForbiddenError],
        [uIncompleteGoogle, BadRequest],
    ] as const) {
        await assert.rejects(
            () =>
                uploadUseCase.execute({
                    userId: uid,
                    documentType: "passport",
                    fileBuffer: PDF_SAMPLE,
                    originalFileName: "doc.pdf",
                    mimeType: "application/pdf",
                    sizeBytes: PDF_SAMPLE.length,
                }),
            expectedErr
        );
    }

    // Duplicate pending rejected
    await assert.rejects(
        () =>
            submitUseCase.execute(uEligible, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: oid("101"),
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === HttpStatusCode.CONFILCT &&
            err.code === "ADMIN_APPLICATION_ALREADY_EXISTS"
    );

    // Approved existing application blocks new submission
    const approvedUserId = oid("17");
    const users2 = createUserRepo([makeUser(approvedUserId)]);
    const appRepoWithApproved = new InMemoryAdminApplicationRepository([
        new AdminApplication({
            id: oid("201"),
            userId: approvedUserId,
            applicantFullName: "Bob",
            applicantEmail: "bob@test.com",
            applicantPhoneNumber: "9000000001",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("103"),
            identityDocumentType: "voter_id",
            termsAccepted: true,
            termsAcceptedAt: new Date(),
            termsVersion: "V1",
            status: "approved",
        }),
    ]);
    await assert.rejects(
        () =>
            new SubmitAdminApplicationUseCase(
                users2,
                appRepoWithApproved,
                docRepo,
                txMgr
            ).execute(approvedUserId, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: oid("101"),
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.code === "ADMIN_APPLICATION_ALREADY_EXISTS"
    );
});

// =========================================================================
// 3. Seven-Day Reapplication Cooldown Policy Tests
// =========================================================================

test("Phase 2 Reapplication Policy: enforces strict 7-day cooldown from latest rejection and prevents withdrawal bypass", async () => {
    const userId = oid("20");
    const users = createUserRepo([makeUser(userId)]);
    const rejectedAt = new Date("2026-12-12T10:00:00.000Z");
    const olderRejectedAt = new Date("2026-11-01T10:00:00.000Z");

    const doc1Id = oid("210");
    const doc2Id = oid("211");
    const docRepo = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: doc1Id,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d1/1`,
            originalFileName: "p1.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: rejectedAt,
        }),
        new AdminIdentityDocument({
            id: doc2Id,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d2/1`,
            originalFileName: "p2.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: rejectedAt,
        }),
    ]);

    const appRepo = new InMemoryAdminApplicationRepository([
        new AdminApplication({
            id: oid("220"),
            userId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("201"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: olderRejectedAt,
            termsVersion: "V1",
            status: "rejected",
            reviewedAt: olderRejectedAt,
            rejectionReason: "Blurry older document",
        }),
        new AdminApplication({
            id: oid("221"),
            userId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("202"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: rejectedAt,
            termsVersion: "V1",
            status: "rejected",
            reviewedAt: rejectedAt,
            rejectionReason: "Document expired",
        }),
        // Even if a withdrawn record exists later, cooldown still hinges on latest rejected
        new AdminApplication({
            id: oid("222"),
            userId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("203"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: new Date("2026-12-13T10:00:00.000Z"),
            termsVersion: "V1",
            status: "withdrawn",
            withdrawnAt: new Date("2026-12-13T10:05:00.000Z"),
        }),
    ]);

    const txMgr = createFakeTransactionManager(appRepo, docRepo);
    let currentClock = new Date("2026-12-19T09:59:59.000Z"); // 1 second before 7 days
    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        txMgr,
        () => currentClock
    );

    await assert.rejects(
        () =>
            submitUseCase.execute(userId, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: doc1Id,
            }),
        (err: unknown) =>
            err instanceof ForbiddenError &&
            err.code === "ADMIN_APPLICATION_REAPPLY_TOO_EARLY" &&
            err.message.includes("2026-12-19T10:00:00.000Z")
    );

    // Exactly 7 full days later -> accepted and preserves historical records
    currentClock = new Date("2026-12-19T10:00:00.000Z");
    const allowedAtBoundary = await submitUseCase.execute(userId, {
        ...VALID_SUBMIT_BODY,
        identityDocumentId: doc1Id,
    });
    assert.equal(allowedAtBoundary.status, "pending");

    // Withdrawing pending allows immediate reapplication when latest rejection was >= 7 days ago
    currentClock = new Date("2026-12-20T10:00:00.000Z");
    await new WithdrawAdminApplicationUseCase(
        users,
        appRepo,
        () => currentClock
    ).execute(userId, allowedAtBoundary.id);

    const resubmitted = await submitUseCase.execute(userId, {
        ...VALID_SUBMIT_BODY,
        identityDocumentId: doc2Id,
    });
    assert.equal(resubmitted.status, "pending");
    assert.equal(appRepo.records.size, 5);
});

// =========================================================================
// 4. Document Upload, Signatures, Compensation & Multer Tests
// =========================================================================

test("Phase 2 Document Upload: validates signatures, rejects spoofing/oversized/multi-file/rate-limit, and compensates failed metadata", async () => {
    const userId = oid("30");
    const users = createUserRepo([makeUser(userId)]);
    const appRepo = new InMemoryAdminApplicationRepository();
    const docRepo = new InMemoryAdminIdentityDocumentRepository();
    const s3 = createMockS3();
    const loggedErrors: Array<{ msg: string; meta?: unknown }> = [];
    const logger: ILogger = {
        info() {},
        error(msg: string, meta?: unknown) {
            loggedErrors.push({ msg, meta });
        },
        warn() {},
        debug() {},
    };

    const uploadUseCase = new UploadAdminIdentityDocumentUseCase(
        users,
        appRepo,
        docRepo,
        s3.service,
        createInMemoryRedisRateLimiter(18).limiter,
        logger
    );

    // Valid PDF, JPEG, PNG
    const pdfRes = await uploadUseCase.execute({
        userId,
        documentType: "passport",
        fileBuffer: PDF_SAMPLE,
        originalFileName: "id.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_SAMPLE.length,
    });
    assert.equal(pdfRes.verifiedMimeType, "application/pdf");
    assert.equal("storageKey" in pdfRes, false);

    const jpgRes = await uploadUseCase.execute({
        userId,
        documentType: "driving_license",
        fileBuffer: JPEG_SAMPLE,
        originalFileName: "dl.jpg",
        mimeType: "image/jpeg",
        sizeBytes: JPEG_SAMPLE.length,
    });
    assert.equal(jpgRes.verifiedMimeType, "image/jpeg");

    const pngRes = await uploadUseCase.execute({
        userId,
        documentType: "voter_id",
        fileBuffer: PNG_SAMPLE,
        originalFileName: "voter.png",
        mimeType: "image/png",
        sizeBytes: PNG_SAMPLE.length,
    });
    assert.equal(pngRes.verifiedMimeType, "image/png");

    // Stored keys strictly under admin-applications/<userId>/...
    for (const key of s3.objects.keys()) {
        assert.ok(key.startsWith(`admin-applications/${userId}/`));
    }

    // Empty file
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: Buffer.alloc(0),
                originalFileName: "empty.pdf",
                mimeType: "application/pdf",
                sizeBytes: 0,
            }),
        BadRequest
    );

    // Oversized > 5 MB -> 413
    const oversized = Buffer.alloc(ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES + 1, 0x25);
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: oversized,
                originalFileName: "huge.pdf",
                mimeType: "application/pdf",
                sizeBytes: oversized.length,
            }),
        (err: unknown) => err instanceof AppError && err.statusCode === 413
    );

    // Spoofed EXE / ZIP / mismatched PNG MIME claiming PDF -> 415
    for (const bad of [
        { buf: EXE_SAMPLE, mime: "application/pdf", name: "evil.pdf" },
        { buf: ZIP_SAMPLE, mime: "image/png", name: "archive.png" },
        { buf: PNG_SAMPLE, mime: "application/pdf", name: "spoof.pdf" },
        { buf: PDF_SAMPLE, mime: "application/pdf", name: "bad.exe" },
    ]) {
        await assert.rejects(
            () =>
                uploadUseCase.execute({
                    userId,
                    documentType: "passport",
                    fileBuffer: bad.buf,
                    originalFileName: bad.name,
                    mimeType: bad.mime,
                    sizeBytes: bad.buf.length,
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 415
        );
    }

    // S3 failure leaves 0 metadata created
    const docCountBeforeS3Fail = docRepo.docs.size;
    s3.setFailUpload(true);
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "fail.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        /S3 upload outage/
    );
    assert.equal(docRepo.docs.size, docCountBeforeS3Fail);
    s3.setFailUpload(false);

    // Metadata persistence failure triggers compensating S3 delete
    const s3CountBeforeMetaFail = s3.objects.size;
    docRepo.forceFailCreate = true;
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "orphan.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        /metadata persistence failure/
    );
    assert.equal(s3.objects.size, s3CountBeforeMetaFail);

    // If compensating S3 delete also fails, sanitized error is logged and original error propagates
    s3.setFailDelete(true);
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "orphan2.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        /metadata persistence failure/
    );
    assert.equal(loggedErrors.length, 1);
    docRepo.forceFailCreate = false;
    s3.setFailDelete(false);

    // Rate limit (>10 uploads within 1 hour)
    const rateLimitedUseCase = new UploadAdminIdentityDocumentUseCase(
        users,
        appRepo,
        docRepo,
        s3.service,
        createInMemoryRedisRateLimiter(10).limiter,
        logger
    );
    for (let i = 0; i < 10; i++) {
        await rateLimitedUseCase.execute({
            userId,
            documentType: "passport",
            fileBuffer: PDF_SAMPLE,
            originalFileName: `doc-${i}.pdf`,
            mimeType: "application/pdf",
            sizeBytes: PDF_SAMPLE.length,
        });
    }
    await assert.rejects(
        () =>
            rateLimitedUseCase.execute({
                userId,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "doc-11.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        (err: unknown) => err instanceof AppError && err.statusCode === 429
    );

    // Verify Multer upload wrapper is exported and callable middleware
    assert.equal(typeof uploadAdminIdentityDocumentMiddleware, "function");
});

// =========================================================================
// 5. Ownership, IDOR, Mass Assignment & Signed URL Privacy Tests
// =========================================================================

test("Phase 2 Ownership & Security: prevents cross-user document/application access, key injection, and mass assignment", async () => {
    const ownerA = oid("41");
    const attackerB = oid("42");
    const users = createUserRepo([makeUser(ownerA), makeUser(attackerB)]);
    const docAId = oid("410");

    const docRepo = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: docAId,
            userId: ownerA,
            documentType: "passport",
            storageKey: `admin-applications/${ownerA}/secret-uuid/1`,
            originalFileName: "alice-passport.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 1024,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
    ]);
    const appRepo = new InMemoryAdminApplicationRepository();
    const txMgr = createFakeTransactionManager(appRepo, docRepo);
    const s3 = createMockS3();

    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        txMgr
    );
    const withdrawUseCase = new WithdrawAdminApplicationUseCase(users, appRepo);
    const accessUseCase = new GetAdminIdentityDocumentAccessUseCase(
        users,
        docRepo,
        s3.service
    );

    // Attacker B tries to attach Owner A's document -> 404 concealed
    await assert.rejects(
        () =>
            submitUseCase.execute(attackerB, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: docAId,
            }),
        (err: unknown) =>
            err instanceof NotfoundError &&
            err.code === "IDENTITY_DOCUMENT_NOT_FOUND"
    );

    // Arbitrary S3 key string instead of ObjectId -> 400
    await assert.rejects(
        () =>
            submitUseCase.execute(ownerA, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: "admin-applications/user/arbitrary.pdf",
            }),
        BadRequest
    );

    // Mass assignment attempts rejected
    for (const protectedPayload of [
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, status: "approved" },
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, reviewedBy: attackerB },
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, roles: ["admin"] },
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, userId: attackerB },
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, storageKey: "s3://evil" },
        { ...VALID_SUBMIT_BODY, identityDocumentId: docAId, extraField: "hack" },
    ]) {
        await assert.rejects(
            () => submitUseCase.execute(ownerA, protectedPayload),
            BadRequest
        );
    }

    // Valid owner A submission succeeds
    const created = await submitUseCase.execute(ownerA, {
        ...VALID_SUBMIT_BODY,
        identityDocumentId: docAId,
    });
    assert.equal("storageKey" in created, false);

    // Already attached document cannot be reused
    const attackerA2 = makeUser(oid("43"));
    const users3 = createUserRepo([makeUser(ownerA), attackerA2]);
    // Simulate withdrawn A trying to reuse same document
    await withdrawUseCase.execute(ownerA, created.id);
    await assert.rejects(
        () =>
            new SubmitAdminApplicationUseCase(
                users3,
                appRepo,
                docRepo,
                txMgr
            ).execute(ownerA, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: docAId,
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === HttpStatusCode.CONFILCT &&
            err.code === "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
    );

    // Attacker B cannot view or withdraw Owner A's document or application
    await assert.rejects(
        () => accessUseCase.execute(attackerB, docAId),
        NotfoundError
    );
    await assert.rejects(
        () => withdrawUseCase.execute(attackerB, created.id),
        NotfoundError
    );

    // Quarantine blocks owner access while scanStatus === "pending"
    await assert.rejects(
        () => accessUseCase.execute(ownerA, docAId),
        (err: unknown) =>
            err instanceof AppError && err.code === "IDENTITY_DOCUMENT_SCAN_PENDING"
    );

    // Owner A receives short-lived 300s presigned attachment URL only after clean scan
    await docRepo.recordScanResult({
        documentId: docAId,
        scanStatus: "clean",
        scanProvider: "guardduty",
        scanReference: "evt-clean-1",
        scannedAt: new Date(),
    });
    const access = await accessUseCase.execute(ownerA, docAId);
    assert.equal(access.expiresInSeconds, 300);
    assert.ok(access.signedUrl.includes("X-Amz-Expires=300"));
});

// =========================================================================
// 6. Concurrency, Transaction Rollback & Mongo Schema/Repo Tests
// =========================================================================

test("Phase 2 Concurrency & Mongo Schema: guards concurrent submissions/withdrawals, rolls back failed attachments, and checks schema indexes", async () => {
    const userId = oid("50");
    const users = createUserRepo([makeUser(userId)]);
    const doc1Id = oid("501");
    const doc2Id = oid("502");

    const docRepo = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: doc1Id,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d1/1`,
            originalFileName: "1.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
        new AdminIdentityDocument({
            id: doc2Id,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d2/1`,
            originalFileName: "2.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
    ]);

    const appRepo = new InMemoryAdminApplicationRepository();
    const txMgr = createFakeTransactionManager(appRepo, docRepo);
    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        txMgr
    );

    // Two concurrent submissions by same user -> strictly 1 succeeds, 1 conflicts
    const [res1, res2] = await Promise.allSettled([
        submitUseCase.execute(userId, {
            ...VALID_SUBMIT_BODY,
            identityDocumentId: doc1Id,
        }),
        submitUseCase.execute(userId, {
            ...VALID_SUBMIT_BODY,
            identityDocumentId: doc2Id,
        }),
    ]);
    assert.equal(
        [res1, res2].filter((r) => r.status === "fulfilled").length,
        1
    );
    assert.equal(
        [res1, res2].filter((r) => r.status === "rejected").length,
        1
    );
    assert.equal(appRepo.records.size, 1);

    const createdId = Array.from(appRepo.records.keys())[0] as string;
    const withdrawUseCase = new WithdrawAdminApplicationUseCase(users, appRepo);
    const [w1, w2] = await Promise.allSettled([
        withdrawUseCase.execute(userId, createdId),
        withdrawUseCase.execute(userId, createdId),
    ]);
    assert.equal([w1, w2].filter((r) => r.status === "fulfilled").length, 1);
    const rejectedW = [w1, w2].find(
        (r): r is PromiseRejectedResult => r.status === "rejected"
    );
    assert.ok(
        rejectedW?.reason instanceof AppError &&
            rejectedW.reason.code === "ADMIN_APPLICATION_NOT_PENDING"
    );

    // Transaction rollback when document attachment fails mid-submit
    docRepo.forceFailAttach = true;
    await assert.rejects(
        () =>
            submitUseCase.execute(userId, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: doc2Id,
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.code === "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
    );
    assert.equal(appRepo.records.size, 1); // No orphaned second pending record created!
    docRepo.forceFailAttach = false;

    // Verify Mongoose schema indexes and immutable fields without touching live DB
    const appIndexes = AdminApplicationModel.schema.indexes();
    assert.ok(
        appIndexes.some(
            ([fields, opts]) =>
                fields.userId === 1 &&
                opts?.unique === true &&
                opts?.partialFilterExpression !== undefined
        )
    );
    assert.ok(
        appIndexes.some(
            ([fields, opts]) =>
                fields.identityDocumentId === 1 && opts?.unique === true
        )
    );
    assert.equal(
        AdminApplicationModel.schema.path("userId").options.immutable,
        true
    );

    const docIndexes = AdminIdentityDocumentModel.schema.indexes();
    assert.ok(
        docIndexes.some(
            ([fields, opts]) => fields.storageKey === 1 && opts?.unique === true
        )
    );
    assert.ok(
        docIndexes.some(
            ([fields, opts]) =>
                fields.attachedApplicationId === 1 && opts?.unique === true
        )
    );

    // Mocked Mongoose repo verifies atomic filters & E11000 translation
    const mongoAppRepo = new MongoAdminApplicationRepository();
    const mongoDocRepo = new MongoAdminIdentityDocumentRepository();
    const origAppCreate = AdminApplicationModel.create;
    const origAppUpdate = AdminApplicationModel.findOneAndUpdate;
    const origDocUpdate = AdminIdentityDocumentModel.findOneAndUpdate;

    (AdminApplicationModel as unknown as Record<string, unknown>).create =
        async () => {
            throw {
                code: 11000,
                message: "E11000 admin_application_active_user_unique secret_db",
            };
        };

    let capturedWithdrawFilter: Record<string, unknown> = {};
    (
        AdminApplicationModel as unknown as Record<string, unknown>
    ).findOneAndUpdate = (filter: Record<string, unknown>) => {
        capturedWithdrawFilter = filter;
        return { lean: () => ({ exec: async () => null }) };
    };

    let capturedAttachFilter: Record<string, unknown> = {};
    (
        AdminIdentityDocumentModel as unknown as Record<string, unknown>
    ).findOneAndUpdate = (filter: Record<string, unknown>) => {
        capturedAttachFilter = filter;
        return { lean: () => ({ exec: async () => null }) };
    };

    try {
        await assert.rejects(
            () =>
                mongoAppRepo.create(
                    AdminApplication.createNew({
                        userId,
                        applicantFullName: "Alice",
                        applicantEmail: "a@test.com",
                        applicantPhoneNumber: "9876543210",
                        address: VALID_SUBMIT_BODY.address,
                        occupation: VALID_SUBMIT_BODY.occupation,
                        motivation: VALID_SUBMIT_BODY.motivation,
                        identityDocumentId: doc2Id,
                        identityDocumentType: "passport",
                        termsAccepted: true,
                        termsAcceptedAt: new Date(),
                        termsVersion: "V1",
                    })
                ),
            (err: unknown) =>
                err instanceof AppError &&
                err.statusCode === HttpStatusCode.CONFILCT &&
                err.code === "ADMIN_APPLICATION_ALREADY_EXISTS" &&
                !err.message.includes("secret_db")
        );

        await mongoAppRepo.withdrawPendingByOwner(
            oid("91"),
            userId,
            new Date()
        );
        assert.equal(capturedWithdrawFilter.status, "pending");

        await mongoDocRepo.attachToApplication(doc2Id, userId, oid("92"));
        assert.equal(capturedAttachFilter.uploadStatus, "uploaded");
        assert.equal(capturedAttachFilter.attachedApplicationId, null);
    } finally {
        (AdminApplicationModel as unknown as Record<string, unknown>).create =
            origAppCreate;
        (
            AdminApplicationModel as unknown as Record<string, unknown>
        ).findOneAndUpdate = origAppUpdate;
        (
            AdminIdentityDocumentModel as unknown as Record<string, unknown>
        ).findOneAndUpdate = origDocUpdate;
    }
});

// =========================================================================
// 7. Retrieval, History Pagination, Auth & Route Verification Tests
// =========================================================================

test("Phase 2 Retrieval, Auth & Routes: supports role-changed history access, bounded pagination, and excludes Super Admin review routes", async () => {
    const userId = oid("60");
    const otherId = oid("61");
    // Simulate user whose activeRole switched to mechanic after applying
    const users = createUserRepo([
        makeUser(userId, { roles: ["user", "mechanic"], activeRole: "mechanic" }),
        makeUser(otherId),
    ]);

    const t1 = new Date("2026-12-01T10:00:00.000Z");
    const t2 = new Date("2026-12-10T10:00:00.000Z");
    const doc1 = new AdminIdentityDocument({
        id: oid("610"),
        userId,
        documentType: "voter_id",
        storageKey: `admin-applications/${userId}/d1/1`,
        originalFileName: "v1.pdf",
        verifiedMimeType: "application/pdf",
        fileSizeBytes: 512,
        uploadStatus: "attached",
        attachedApplicationId: oid("620"),
        uploadedAt: t1,
    });
    const docRepo = new InMemoryAdminIdentityDocumentRepository([doc1]);

    const appRepo = new InMemoryAdminApplicationRepository([
        new AdminApplication({
            id: oid("620"),
            userId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("610"),
            identityDocumentType: "voter_id",
            termsAccepted: true,
            termsAcceptedAt: t1,
            termsVersion: "V1",
            status: "rejected",
            rejectionReason: "Unclear photo",
            reviewedBy: oid("999"),
            reviewedAt: t1,
            createdAt: t1,
            updatedAt: t1,
        }),
        new AdminApplication({
            id: oid("621"),
            userId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("611"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: t2,
            termsVersion: "V1",
            status: "withdrawn",
            withdrawnAt: t2,
            createdAt: t2,
            updatedAt: t2,
        }),
        new AdminApplication({
            id: oid("622"),
            userId: otherId,
            applicantFullName: "Other",
            applicantEmail: "o@test.com",
            applicantPhoneNumber: "9999999999",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("612"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: t2,
            termsVersion: "V1",
            status: "pending",
            createdAt: t2,
            updatedAt: t2,
        }),
    ]);

    const getMyUseCase = new GetMyAdminApplicationUseCase(
        users,
        appRepo,
        docRepo
    );
    const getHistoryUseCase = new GetAdminApplicationHistoryUseCase(
        users,
        appRepo
    );

    assert.equal(
        await new GetMyAdminApplicationUseCase(
            users,
            new InMemoryAdminApplicationRepository(),
            docRepo
        ).execute(userId),
        null
    );

    // Still accessible after switching activeRole
    const latest = await getMyUseCase.execute(userId);
    assert.equal(latest?.id, oid("621"));
    assert.equal(latest?.status, "withdrawn");

    // History sorted newest first, bounded pagination, excludes reviewedBy & other user's docs
    const page1 = await getHistoryUseCase.execute(userId, "1", "1");
    assert.equal(page1.pagination.total, 2);
    assert.equal(page1.pagination.totalPages, 2);
    assert.equal(page1.applications.length, 1);
    assert.equal(page1.applications[0]?.id, oid("621"));

    const page2 = await getHistoryUseCase.execute(userId, "2", "100");
    assert.equal(page2.pagination.limit, 50); // capped at MAX_LIMIT=50

    await assert.rejects(
        () => getHistoryUseCase.execute(userId, "0", "10"),
        BadRequest
    );

    // Controller + Middleware guard verification
    const controller = new AdminApplicationController(
        new UploadAdminIdentityDocumentUseCase(
            users,
            appRepo,
            docRepo,
            createMockS3().service,
            createInMemoryRedisRateLimiter().limiter
        ),
        new SubmitAdminApplicationUseCase(
            users,
            appRepo,
            docRepo,
            createFakeTransactionManager(appRepo, docRepo)
        ),
        getMyUseCase,
        getHistoryUseCase,
        new WithdrawAdminApplicationUseCase(users, appRepo),
        new GetAdminIdentityDocumentAccessUseCase(
            users,
            docRepo,
            createMockS3().service
        )
    );

    const authMw = authMiddleware(
        {
            verifyAccessToken: (t: string) => ({
                userId: t,
                email: "",
                roles: [],
                activeRole: "user" as UserRole,
            }),
        } as unknown as ITokenService,
        users
    );
    const userRoleMw = authorizeRoles("user");
    const mechReq = {
        cookies: { accessToken: userId },
        headers: {},
        query: {},
    } as unknown as Request;

    assert.equal(await runMiddleware(authMw, mechReq, createMockRes().res), undefined);
    // Active mechanic role cannot submit/upload on authorizeRoles("user")
    const submitForbidden = await runMiddleware(
        userRoleMw,
        mechReq,
        createMockRes().res
    );
    assert.ok(submitForbidden instanceof ForbiddenError);

    // Same user CAN still view their own application history
    const histRes = createMockRes();
    await controller.getApplicationHistory(mechReq, histRes.res);
    assert.equal(histRes.getStatus(), HttpStatusCode.OK);

    // Verify route registration without triggering container env checks
    const testDir = path.dirname(fileURLToPath(import.meta.url));
    const srcRoot = path.resolve(testDir, "../src");
    const appSrc = fs.readFileSync(path.join(srcRoot, "app.ts"), "utf8");
    const routeSrc = fs.readFileSync(
        path.join(srcRoot, "presentation/routes/adminApplicationRoutes.ts"),
        "utf8"
    );

    assert.match(
        appSrc,
        /app\.use\(['"]\/api\/admin-applications['"],\s*adminApplicationRouter\)/
    );
    assert.match(routeSrc, /["']\/documents["'],\s*auth,\s*authorizeRoles\(["']user["']\)/);
    assert.match(routeSrc, /["']\/["'],\s*auth,\s*authorizeRoles\(["']user["']\)/);
    assert.match(routeSrc, /["']\/me["'],\s*auth,/);
    assert.match(routeSrc, /["']\/history["'],\s*auth,/);
    assert.match(routeSrc, /["']\/:id\/withdraw["'],\s*auth,/);
    assert.match(routeSrc, /["']\/documents\/:id\/access["'],\s*auth,/);
    assert.doesNotMatch(routeSrc, /approve|reject|review/i);
});

// =========================================================================
// 8. Phase 2.1 Hardening Tests: Redis Rate Limiting, Terms, Cooldown Integrity & Cache Headers
// =========================================================================

test("Phase 2.1 Redis Rate Limiter: enforces 10/hr rolling window atomically, isolates users, expires old entries, and fails closed on Redis outage", async () => {
    const userA = oid("81");
    const userB = oid("82");
    const users = createUserRepo([makeUser(userA), makeUser(userB)]);
    const appRepo = new InMemoryAdminApplicationRepository();
    const docRepo = new InMemoryAdminIdentityDocumentRepository();
    const s3 = createMockS3();
    const redisSim = createInMemoryRedisRateLimiter(10, 60 * 60 * 1000);
    let currentTime = new Date("2026-12-12T10:00:00.000Z");

    const uploadUseCase = new UploadAdminIdentityDocumentUseCase(
        users,
        appRepo,
        docRepo,
        s3.service,
        redisSim.limiter,
        undefined,
        () => currentTime
    );

    // 1st..9th uploads succeed
    for (let i = 1; i <= 9; i++) {
        const res = await uploadUseCase.execute({
            userId: userA,
            documentType: "passport",
            fileBuffer: PDF_SAMPLE,
            originalFileName: `doc-${i}.pdf`,
            mimeType: "application/pdf",
            sizeBytes: PDF_SAMPLE.length,
        });
        assert.equal(res.uploadStatus, "uploaded");
    }

    // 5 concurrent uploads when user already has 9 -> strictly 1 succeeds (10th), 4 rejected with 429
    const concurrentResults = await Promise.allSettled(
        Array.from({ length: 5 }, (_, idx) =>
            uploadUseCase.execute({
                userId: userA,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: `race-${idx}.pdf`,
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            })
        )
    );
    const fulfilledCount = concurrentResults.filter(
        (r) => r.status === "fulfilled"
    ).length;
    const rejected429Count = concurrentResults.filter(
        (r): r is PromiseRejectedResult =>
            r.status === "rejected" &&
            r.reason instanceof AppError &&
            r.reason.statusCode === 429
    ).length;
    assert.equal(fulfilledCount, 1);
    assert.equal(rejected429Count, 4);

    // 11th sequential upload fails cleanly with 429
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId: userA,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "eleventh.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        (err: unknown) => err instanceof AppError && err.statusCode === 429
    );

    // Isolation between users: User B can immediately upload 1st document
    const userBRes = await uploadUseCase.execute({
        userId: userB,
        documentType: "driving_license",
        fileBuffer: JPEG_SAMPLE,
        originalFileName: "userb.jpg",
        mimeType: "image/jpeg",
        sizeBytes: JPEG_SAMPLE.length,
    });
    assert.equal(userBRes.documentType, "driving_license");

    // Rate-limit expiration after > 60 minutes allows User A to upload again
    currentTime = new Date("2026-12-12T11:00:01.000Z");
    const afterExpiryRes = await uploadUseCase.execute({
        userId: userA,
        documentType: "passport",
        fileBuffer: PDF_SAMPLE,
        originalFileName: "after-expiry.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_SAMPLE.length,
    });
    assert.equal(afterExpiryRes.uploadStatus, "uploaded");

    // Redis disconnected -> fail closed (503) without bypass
    redisSim.setReady(false);
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId: userB,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "redis-down.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 503 &&
            err.code === "RATE_LIMITER_UNAVAILABLE"
    );

    // Redis eval error -> fail closed (503) and does not expose Redis internals
    redisSim.setReady(true);
    redisSim.setThrowError(new Error("redis://secret-password@internal:6379"));
    await assert.rejects(
        () =>
            uploadUseCase.execute({
                userId: userB,
                documentType: "passport",
                fileBuffer: PDF_SAMPLE,
                originalFileName: "redis-err.pdf",
                mimeType: "application/pdf",
                sizeBytes: PDF_SAMPLE.length,
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 503 &&
            !err.message.includes("secret-password")
    );
});

test("Phase 2.1 Terms & Conditions Safety: blocks unapproved/missing prod terms and stale client versions", async () => {
    const userId = oid("83");
    const users = createUserRepo([makeUser(userId)]);
    const docId = oid("831");
    const docRepo = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: docId,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d1/1`,
            originalFileName: "p.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
    ]);
    const appRepo = new InMemoryAdminApplicationRepository();
    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        createFakeTransactionManager(appRepo, docRepo)
    );

    const prevNodeEnv = process.env.NODE_ENV;
    const prevTermsVer = process.env.ADMIN_APPLICATION_TERMS_VERSION;

    try {
        // Missing or false acceptance rejected
        await assert.rejects(
            () =>
                submitUseCase.execute(userId, {
                    address: VALID_SUBMIT_BODY.address,
                    occupation: VALID_SUBMIT_BODY.occupation,
                    motivation: VALID_SUBMIT_BODY.motivation,
                    identityDocumentId: docId,
                    termsVersion: "UNAPPROVED_DRAFT_TERMS_V1",
                }),
            (err: unknown) =>
                err instanceof BadRequest &&
                err.code === "ADMIN_TERMS_NOT_ACCEPTED"
        );
        await assert.rejects(
            () =>
                submitUseCase.execute(userId, {
                    ...VALID_SUBMIT_BODY,
                    identityDocumentId: docId,
                    termsAccepted: false,
                }),
            BadRequest
        );

        // Production with missing terms config -> fail closed 503
        process.env.NODE_ENV = "production";
        delete process.env.ADMIN_APPLICATION_TERMS_VERSION;
        assert.throws(
            () => resolveAdminApplicationTermsVersion(),
            (err: unknown) =>
                err instanceof AppError &&
                err.statusCode === 503 &&
                err.code === "ADMIN_TERMS_NOT_CONFIGURED"
        );
        await assert.rejects(
            () =>
                submitUseCase.execute(userId, {
                    ...VALID_SUBMIT_BODY,
                    identityDocumentId: docId,
                }),
            (err: unknown) =>
                err instanceof AppError &&
                err.statusCode === 503 &&
                err.code === "ADMIN_TERMS_NOT_CONFIGURED"
        );

        // Production with draft terms -> fail closed 503
        process.env.ADMIN_APPLICATION_TERMS_VERSION = "UNAPPROVED_DRAFT_TERMS_V1";
        assert.throws(
            () => resolveAdminApplicationTermsVersion(),
            (err: unknown) =>
                err instanceof AppError &&
                err.code === "ADMIN_TERMS_NOT_CONFIGURED"
        );

        // Production with approved version -> stale client version fails with 409; matching succeeds
        process.env.ADMIN_APPLICATION_TERMS_VERSION = "APPROVED_ADMIN_TERMS_2026_V2";
        assert.equal(
            resolveAdminApplicationTermsVersion(),
            "APPROVED_ADMIN_TERMS_2026_V2"
        );

        await assert.rejects(
            () =>
                submitUseCase.execute(userId, {
                    ...VALID_SUBMIT_BODY,
                    identityDocumentId: docId,
                    termsVersion: "APPROVED_ADMIN_TERMS_2025_V1",
                }),
            (err: unknown) =>
                err instanceof AppError &&
                err.statusCode === HttpStatusCode.CONFILCT &&
                err.code === "ADMIN_TERMS_VERSION_MISMATCH"
        );

        const submitted = await submitUseCase.execute(userId, {
            ...VALID_SUBMIT_BODY,
            identityDocumentId: docId,
            termsVersion: "APPROVED_ADMIN_TERMS_2026_V2",
        });
        assert.equal(submitted.termsVersion, "APPROVED_ADMIN_TERMS_2026_V2");
    } finally {
        if (prevNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = prevNodeEnv;
        }
        if (prevTermsVer === undefined) {
            delete process.env.ADMIN_APPLICATION_TERMS_VERSION;
        } else {
            process.env.ADMIN_APPLICATION_TERMS_VERSION = prevTermsVer;
        }
    }
});

test("Phase 2.1 Rejection Cooldown Integrity, Profile Field Guidance & Cache Headers", async () => {
    // 1. Unrelated updatedAt does NOT affect cooldown; missing reviewedAt fails closed
    const userId = oid("84");
    const docId = oid("841");
    const rejectedAt = new Date("2026-12-12T10:00:00.000Z");
    const unrelatedUpdatedAt = new Date("2026-12-18T10:00:00.000Z");

    const rejectedWithMutatedUpdatedAt = new AdminApplication({
        id: oid("842"),
        userId,
        applicantFullName: "Alice",
        applicantEmail: "a@test.com",
        applicantPhoneNumber: "9876543210",
        address: VALID_SUBMIT_BODY.address,
        occupation: VALID_SUBMIT_BODY.occupation,
        motivation: VALID_SUBMIT_BODY.motivation,
        identityDocumentId: oid("840"),
        identityDocumentType: "passport",
        termsAccepted: true,
        termsAcceptedAt: new Date("2026-12-11T10:00:00.000Z"),
        termsVersion: "UNAPPROVED_DRAFT_TERMS_V1",
        status: "rejected",
        reviewedAt: rejectedAt,
        updatedAt: unrelatedUpdatedAt,
        createdAt: new Date("2026-12-11T10:00:00.000Z"),
    });

    // At Dec 19 10:00:00 (exactly 7 days after reviewedAt, even though updatedAt was Dec 18!) -> ALLOWED!
    const evalAllowed = AdminApplication.evaluateReapplicationCooldown(
        rejectedWithMutatedUpdatedAt,
        new Date("2026-12-19T10:00:00.000Z")
    );
    assert.equal(evalAllowed.allowed, true);

    // Rejected application missing reviewedAt -> FAIL CLOSED
    const missingTsUserId = oid("85");
    const corruptedRejectedRepo = new InMemoryAdminApplicationRepository([
        new AdminApplication({
            id: oid("852"),
            userId: missingTsUserId,
            applicantFullName: "Alice",
            applicantEmail: "a@test.com",
            applicantPhoneNumber: "9876543210",
            address: VALID_SUBMIT_BODY.address,
            occupation: VALID_SUBMIT_BODY.occupation,
            motivation: VALID_SUBMIT_BODY.motivation,
            identityDocumentId: oid("850"),
            identityDocumentType: "passport",
            termsAccepted: true,
            termsAcceptedAt: new Date("2026-12-01T10:00:00.000Z"),
            termsVersion: "UNAPPROVED_DRAFT_TERMS_V1",
            status: "rejected",
            // reviewedAt intentionally omitted
            createdAt: new Date("2026-12-01T10:00:00.000Z"),
            updatedAt: new Date("2026-12-01T10:00:00.000Z"),
        }),
    ]);
    const docRepo85 = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: docId,
            userId: missingTsUserId,
            documentType: "passport",
            storageKey: `admin-applications/${missingTsUserId}/d1/1`,
            originalFileName: "p.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
        }),
    ]);
    await assert.rejects(
        () =>
            new SubmitAdminApplicationUseCase(
                createUserRepo([makeUser(missingTsUserId)]),
                corruptedRejectedRepo,
                docRepo85,
                createFakeTransactionManager(corruptedRejectedRepo, docRepo85)
            ).execute(missingTsUserId, {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: docId,
            }),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === HttpStatusCode.CONFILCT &&
            err.code === "ADMIN_REJECTION_METADATA_INVALID"
    );

    // 2. Profile guidance lists missing field without exposing sensitive data
    const googleUserNoPhone = makeUser(oid("86"), { phoneNumber: "" });
    const appRepo86 = new InMemoryAdminApplicationRepository();
    const docRepo86 = new InMemoryAdminIdentityDocumentRepository();
    await assert.rejects(
        () =>
            new SubmitAdminApplicationUseCase(
                createUserRepo([googleUserNoPhone]),
                appRepo86,
                docRepo86,
                createFakeTransactionManager(appRepo86, docRepo86)
            ).execute(oid("86"), {
                ...VALID_SUBMIT_BODY,
                identityDocumentId: oid("861"),
            }),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "ADMIN_PROFILE_INCOMPLETE" &&
            err.message.includes("phoneNumber") &&
            !err.message.includes("alice@roadassist.in")
    );

    // 3. Cache-Control: no-store on sensitive Admin application controller responses
    const docOwnedId = oid("871");
    const docRepo87 = new InMemoryAdminIdentityDocumentRepository([
        new AdminIdentityDocument({
            id: docOwnedId,
            userId,
            documentType: "passport",
            storageKey: `admin-applications/${userId}/d87/1`,
            originalFileName: "p.pdf",
            verifiedMimeType: "application/pdf",
            fileSizeBytes: 512,
            uploadStatus: "uploaded",
            attachedApplicationId: null,
            uploadedAt: new Date(),
            scanStatus: "clean",
            scanProvider: "guardduty",
            scanReference: "evt-clean-cache-check",
            scannedAt: new Date(),
        }),
    ]);
    const users87 = createUserRepo([makeUser(userId)]);
    const appRepo87 = new InMemoryAdminApplicationRepository();
    const s3_87 = createMockS3();
    const controller = new AdminApplicationController(
        new UploadAdminIdentityDocumentUseCase(
            users87,
            appRepo87,
            docRepo87,
            s3_87.service,
            createInMemoryRedisRateLimiter().limiter
        ),
        new SubmitAdminApplicationUseCase(
            users87,
            appRepo87,
            docRepo87,
            createFakeTransactionManager(appRepo87, docRepo87)
        ),
        new GetMyAdminApplicationUseCase(users87, appRepo87, docRepo87),
        new GetAdminApplicationHistoryUseCase(users87, appRepo87),
        new WithdrawAdminApplicationUseCase(users87, appRepo87),
        new GetAdminIdentityDocumentAccessUseCase(users87, docRepo87, s3_87.service)
    );

    const accessRes = createMockRes();
    await controller.getDocumentAccessUrl(
        {
            user: { userId },
            params: { id: docOwnedId },
        } as unknown as Request,
        accessRes.res
    );
    assert.equal(accessRes.getStatus(), 200);
    assert.match(accessRes.getHeader("cache-control") ?? "", /no-store/);
    assert.equal(accessRes.getHeader("pragma"), "no-cache");

    const meRes = createMockRes();
    await controller.getMyApplication(
        { user: { userId } } as unknown as Request,
        meRes.res
    );
    assert.match(meRes.getHeader("cache-control") ?? "", /no-store/);
});
