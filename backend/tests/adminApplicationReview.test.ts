import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import {
    AdminApplication,
} from "../src/domain/adminApplication/AdminApplication.ts";
import {
    ADMIN_APPROVAL_VALIDITY_DAYS,
    ADMIN_REAPPLICATION_COOLDOWN_DAYS,
    calculateApprovalExpiresAt,
} from "../src/domain/adminApplication/AdminApplicationStatus.ts";
import { AdminIdentityDocument } from "../src/domain/adminApplication/AdminIdentityDocument.ts";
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
import type { IIdentityDocumentVerificationService } from "../src/application/contracts/IIdentityDocumentVerificationService.ts";
import type { ITokenService } from "../src/application/contracts/ITokenService.ts";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.ts";
import type { TokenPayload } from "../src/application/types/TokenPayload.ts";
import { SubmitAdminApplicationUseCase } from "../src/application/useCase/adminApplication/SubmitAdminApplicationUseCase.ts";
import { GetMyAdminApplicationUseCase } from "../src/application/useCase/adminApplication/GetMyAdminApplicationUseCase.ts";
import { WithdrawAdminApplicationUseCase } from "../src/application/useCase/adminApplication/WithdrawAdminApplicationUseCase.ts";
import { ApproveAdminApplicationUseCase } from "../src/application/useCase/superadmin/adminApplication/ApproveAdminApplicationUseCase.ts";
import { GetSuperAdminApplicationDetailsUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDetailsUseCase.ts";
import { GetSuperAdminApplicationDocumentAccessUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDocumentAccessUseCase.ts";
import { GetSuperAdminApplicationHistoryUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationHistoryUseCase.ts";
import { GetSuperAdminApplicationsUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationsUseCase.ts";
import { GetSuperAdminApplicationStatsUseCase } from "../src/application/useCase/superadmin/adminApplication/GetSuperAdminApplicationStatsUseCase.ts";
import { RejectAdminApplicationUseCase } from "../src/application/useCase/superadmin/adminApplication/RejectAdminApplicationUseCase.ts";
import { validateSuperAdminApplicationListQuery } from "../src/application/validators/SuperAdminApplicationValidator.ts";
import { resolveAdminApplicationTermsVersion } from "../src/application/constants/adminApplicationConfig.ts";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.ts";
import { HttpStatusCode } from "../src/application/enum/httpCodes.ts";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.ts";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import { AdminApplicationModel } from "../src/infrastructure/databases/models/AdminApplicationModel.ts";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { FailClosedIdentityDocumentVerificationService } from "../src/infrastructure/services/FailClosedIdentityDocumentVerificationService.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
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
    email?: string;
    fullName?: string;
    phoneNumber?: string;
    roles: UserRole[];
    activeRole: UserRole;
    status?: "active" | "blocked";
}): User {
    return new User(
        params.fullName ?? `User ${params.id.slice(-4)}`,
        params.email ?? `user-${params.id.slice(-4)}@roadassist.test`,
        params.phoneNumber ?? "9876543210",
        "hashed",
        params.roles,
        params.id,
        undefined,
        "LOCAL",
        params.status ?? "active",
        params.activeRole
    );
}

function makeDoc(params: {
    id: string;
    userId: string;
    applicationId: string | null;
    status?: "uploaded" | "attached" | "failed";
}): AdminIdentityDocument {
    return new AdminIdentityDocument({
        id: params.id,
        userId: params.userId,
        documentType: "passport",
        storageKey: `admin-applications/${params.userId}/doc-${params.id}/1234`,
        originalFileName: "id-proof.pdf",
        verifiedMimeType: "application/pdf",
        fileSizeBytes: 2048,
        uploadStatus: params.status ?? (params.applicationId ? "attached" : "uploaded"),
        attachedApplicationId: params.applicationId,
        uploadedAt: new Date("2026-01-01T10:00:00.000Z"),
    });
}

function makeApplication(params: {
    id: string;
    userId: string;
    docId: string;
    status?: "pending" | "approved" | "rejected" | "withdrawn" | "expired";
    fullName?: string;
    email?: string;
    phone?: string;
    createdAt?: Date;
    reviewedBy?: string;
    reviewedAt?: Date;
    approvalExpiresAt?: Date;
    rejectionReason?: string;
    withdrawnAt?: Date;
}): AdminApplication {
    const createdAt = params.createdAt ?? new Date("2026-01-01T10:00:00.000Z");
    return new AdminApplication({
        id: params.id,
        userId: params.userId,
        applicantFullName: params.fullName ?? "Applicant User",
        applicantEmail: params.email ?? "applicant@roadassist.test",
        applicantPhoneNumber: params.phone ?? "9876500001",
        address: "12 MG Road, Thiruvananthapuram, Kerala",
        occupation: "Fleet Operations Lead",
        managementExperience: "5 years managing service centers",
        motivation: "Want to expand reliable roadside support operations responsibly.",
        identityDocumentId: params.docId,
        identityDocumentType: "passport",
        termsAccepted: true,
        termsAcceptedAt: createdAt,
        termsVersion: resolveAdminApplicationTermsVersion(),
        status: params.status ?? "pending",
        ...(params.reviewedBy ? { reviewedBy: params.reviewedBy } : {}),
        ...(params.reviewedAt ? { reviewedAt: params.reviewedAt } : {}),
        ...(params.approvalExpiresAt
            ? { approvalExpiresAt: params.approvalExpiresAt }
            : {}),
        ...(params.rejectionReason
            ? { rejectionReason: params.rejectionReason }
            : {}),
        ...(params.withdrawnAt ? { withdrawnAt: params.withdrawnAt } : {}),
        createdAt,
        updatedAt: params.reviewedAt ?? createdAt,
    });
}

class InMemoryReviewAppRepository implements IAdminApplicationRepository {
    public readonly records = new Map<string, AdminApplication>();
    private seq = 1;

    seed(app: AdminApplication): void {
        if (!app.id) throw new Error("Seed app requires id");
        this.records.set(app.id, app);
    }

    async create(application: AdminApplication): Promise<AdminApplication> {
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
        }
        const id = new Types.ObjectId().toString();
        const now = new Date(1_700_000_000_000 + this.seq++ * 1000);
        const persisted = new AdminApplication({
            id,
            userId: application.userId,
            applicantFullName: application.applicantFullName,
            applicantEmail: application.applicantEmail,
            applicantPhoneNumber: application.applicantPhoneNumber,
            address: application.address,
            occupation: application.occupation,
            ...(application.managementExperience
                ? { managementExperience: application.managementExperience }
                : {}),
            motivation: application.motivation,
            identityDocumentId: application.identityDocumentId,
            identityDocumentType: application.identityDocumentType,
            termsAccepted: application.termsAccepted,
            termsAcceptedAt: application.termsAcceptedAt,
            termsVersion: application.termsVersion,
            status: application.status,
            createdAt: now,
            updatedAt: now,
        });
        this.records.set(id, persisted);
        return persisted;
    }

    async findById(id: string): Promise<AdminApplication | null> {
        return this.records.get(id) ?? null;
    }

    async findByIdAndUserId(id: string, userId: string): Promise<AdminApplication | null> {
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
        const owned = Array.from(this.records.values())
            .filter((a) => a.userId === userId)
            .sort(
                (a, b) =>
                    (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
            );
        return owned[0] ?? null;
    }

    async findLatestRejectedByUserId(userId: string): Promise<AdminApplication | null> {
        const rejected = Array.from(this.records.values())
            .filter((a) => a.userId === userId && a.status === "rejected")
            .sort(
                (a, b) =>
                    (b.reviewedAt?.getTime() ?? 0) - (a.reviewedAt?.getTime() ?? 0)
            );
        return rejected[0] ?? null;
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
        if (!existing || existing.userId !== userId || existing.status !== "pending") {
            return null;
        }
        const withdrawn = existing.withdraw(withdrawnAt);
        const stored = new AdminApplication({
            ...this.extractProps(withdrawn),
            status: "withdrawn",
            withdrawnAt,
            updatedAt: withdrawnAt,
        });
        this.records.set(applicationId, stored);
        return stored;
    }

    async listApplicationsForReview(
        params: ListAdminApplicationsForReviewParams
    ): Promise<PaginatedAdminApplicationsResult> {
        const searchLower = params.search?.trim().toLowerCase();
        const filtered = Array.from(this.records.values()).filter((app) => {
            const effective = app.getEffectiveStatus(params.now);
            if (params.status !== "all" && effective !== params.status) {
                return false;
            }
            if (searchLower) {
                const haystack = `${app.applicantFullName} ${app.applicantEmail} ${app.applicantPhoneNumber}`.toLowerCase();
                if (!haystack.includes(searchLower)) {
                    return false;
                }
            }
            return true;
        });

        const dir = params.sortOrder === "asc" ? 1 : -1;
        filtered.sort((a, b) => {
            if (params.sortBy === "applicantFullName") {
                return a.applicantFullName.localeCompare(b.applicantFullName) * dir;
            }
            if (params.sortBy === "status") {
                return a.getEffectiveStatus(params.now).localeCompare(b.getEffectiveStatus(params.now)) * dir;
            }
            if (params.sortBy === "reviewedAt") {
                return ((a.reviewedAt?.getTime() ?? 0) - (b.reviewedAt?.getTime() ?? 0)) * dir;
            }
            return ((a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0)) * dir;
        });

        const start = (params.page - 1) * params.limit;
        return {
            applications: filtered.slice(start, start + params.limit),
            total: filtered.length,
        };
    }

    async getApplicationStats(now: Date): Promise<AdminApplicationStatsCounts> {
        const counts: AdminApplicationStatsCounts = {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
            withdrawn: 0,
            expired: 0,
        };
        for (const app of this.records.values()) {
            counts.total += 1;
            const effective = app.getEffectiveStatus(now);
            if (
                effective === "approved" &&
                app.hasMissingApprovalExpiryMetadata()
            ) {
                continue;
            }
            counts[effective] += 1;
        }
        return counts;
    }

    async approvePending(
        params: ApprovePendingApplicationParams
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") {
            return null;
        }
        const approved = new AdminApplication({
            ...this.extractProps(existing),
            status: "approved",
            reviewedBy: params.reviewerId,
            reviewedAt: params.reviewedAt,
            approvalExpiresAt: params.approvalExpiresAt,
            updatedAt: params.reviewedAt,
        });
        this.records.set(params.applicationId, approved);
        return approved;
    }

    async rejectPending(
        params: RejectPendingApplicationParams
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(params.applicationId);
        if (!existing || existing.status !== "pending") {
            return null;
        }
        const rejected = new AdminApplication({
            ...this.extractProps(existing),
            status: "rejected",
            rejectionReason: params.rejectionReason,
            reviewedBy: params.reviewerId,
            reviewedAt: params.reviewedAt,
            updatedAt: params.reviewedAt,
        });
        this.records.set(params.applicationId, rejected);
        return rejected;
    }

    async expireElapsedApprovalById(
        applicationId: string,
        now: Date
    ): Promise<AdminApplication | null> {
        const existing = this.records.get(applicationId);
        if (!existing || existing.status !== "approved" || !existing.isApprovalExpired(now)) {
            return null;
        }
        const expired = new AdminApplication({
            ...this.extractProps(existing),
            status: "expired",
            updatedAt: now,
        });
        this.records.set(applicationId, expired);
        return expired;
    }

    async expireElapsedApprovedForUser(userId: string, now: Date): Promise<number> {
        let count = 0;
        for (const [id, app] of this.records.entries()) {
            if (app.userId === userId && app.status === "approved" && app.isApprovalExpired(now)) {
                this.records.set(
                    id,
                    new AdminApplication({
                        ...this.extractProps(app),
                        status: "expired",
                        updatedAt: now,
                    })
                );
                count += 1;
            }
        }
        return count;
    }

    private extractProps(app: AdminApplication) {
        return {
            id: app.id!,
            userId: app.userId,
            applicantFullName: app.applicantFullName,
            applicantEmail: app.applicantEmail,
            applicantPhoneNumber: app.applicantPhoneNumber,
            address: app.address,
            occupation: app.occupation,
            ...(app.managementExperience
                ? { managementExperience: app.managementExperience }
                : {}),
            motivation: app.motivation,
            identityDocumentId: app.identityDocumentId,
            identityDocumentType: app.identityDocumentType,
            termsAccepted: app.termsAccepted,
            termsAcceptedAt: app.termsAcceptedAt,
            termsVersion: app.termsVersion,
            createdAt: app.createdAt!,
            updatedAt: app.updatedAt!,
        };
    }
}

class InMemoryDocRepo implements IAdminIdentityDocumentRepository {
    public readonly docs = new Map<string, AdminIdentityDocument>();

    constructor(seed: AdminIdentityDocument[] = []) {
        for (const doc of seed) {
            this.docs.set(doc.id!, doc);
        }
    }

    async create(document: AdminIdentityDocument): Promise<AdminIdentityDocument> {
        const id = document.id ?? new Types.ObjectId().toString();
        this.docs.set(id, document);
        return document;
    }

    async findById(id: string): Promise<AdminIdentityDocument | null> {
        return this.docs.get(id) ?? null;
    }

    async findByStorageKey(storageKey: string): Promise<AdminIdentityDocument | null> {
        for (const doc of this.docs.values()) {
            if (doc.storageKey === storageKey) return doc;
        }
        return null;
    }

    async findOwnedDocument(documentId: string, userId: string): Promise<AdminIdentityDocument | null> {
        const doc = this.docs.get(documentId);
        return doc && doc.userId === userId ? doc : null;
    }

    async attachToApplication(
        documentId: string,
        userId: string,
        applicationId: string
    ): Promise<AdminIdentityDocument | null> {
        const doc = this.docs.get(documentId);
        if (!doc || doc.userId !== userId || doc.uploadStatus !== "uploaded") {
            return null;
        }
        const attached = doc.markAttached(applicationId);
        this.docs.set(documentId, attached);
        return attached;
    }

    async updateUploadState(): Promise<AdminIdentityDocument | null> {
        return null;
    }

    async countRecentUploadsByUser(): Promise<number> {
        return 0;
    }

    async recordScanResult(): Promise<AdminIdentityDocument | null> {
        return null;
    }

    async markIdentityVerified(): Promise<AdminIdentityDocument | null> {
        return null;
    }

    async resetForRescan(): Promise<AdminIdentityDocument | null> {
        return null;
    }
}

function createFakeUsersRepo(seed: User[]): IUserRepository {
    const map = new Map<string, User>(seed.map((u) => [u.userId!, u]));
    return {
        findById: async (id: string) => map.get(id) ?? null,
    } as unknown as IUserRepository;
}

function createNoopTxManager(): ITransactionManager {
    return {
        execute: async <T>(fn: (tx: ITransactionContext) => Promise<T>) =>
            fn({} as ITransactionContext),
    };
}

// Isolated test-only verification stub (never used outside automated tests)
class TestOnlyApprovedVerificationStub implements IIdentityDocumentVerificationService {
    async evaluateReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ) {
        if (!document || document.attachedApplicationId !== application.id) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                statusCode: "INVALID_IDENTITY_DOCUMENT",
                reason: "Missing document",
            };
        }
        return {
            documentReviewAvailable: true,
            canApproveApplication: true,
            statusCode: "VERIFIED_CLEAN_TEST_STUB",
            reason: "Verified test fixture",
            signedUrl: "https://signed.test.local/isolated/doc",
            expiresInSeconds: 120,
            expiresAt: new Date("2026-02-01T00:02:00.000Z"),
        };
    }

    async assertSafeForApplicationApproval(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<void> {
        if (!document || document.attachedApplicationId !== application.id) {
            throw new AppError("Missing attached document", 409, "INVALID_IDENTITY_DOCUMENT");
        }
    }
}

test("Phase 3 Domain & Validators: status transitions, UTC 30-day expiry boundary, rejection reason bounds, and query allowlists", () => {
    const reviewerId = oid("99");
    const app = makeApplication({
        id: oid("100"),
        userId: oid("1"),
        docId: oid("200"),
        status: "pending",
    });

    const approvedAt = new Date("2026-03-01T10:15:30.000Z");
    const approved = app.approve(reviewerId, approvedAt);
    assert.equal(approved.status, "approved");
    assert.equal(approved.reviewedBy, reviewerId);
    assert.equal(approved.reviewedAt?.toISOString(), "2026-03-01T10:15:30.000Z");

    const expectedExpiry = new Date(
        approvedAt.getTime() + ADMIN_APPROVAL_VALIDITY_DAYS * 24 * 60 * 60 * 1000
    );
    assert.equal(approved.approvalExpiresAt?.toISOString(), expectedExpiry.toISOString());
    assert.equal(
        calculateApprovalExpiresAt(approvedAt).toISOString(),
        expectedExpiry.toISOString()
    );

    // Exact expiration boundary: 1ms before -> approved; exact instant -> expired
    const beforeBoundary = new Date(expectedExpiry.getTime() - 1);
    assert.equal(approved.isApprovalExpired(beforeBoundary), false);
    assert.equal(approved.isApprovalCurrentlyValid(beforeBoundary), true);
    assert.equal(approved.getEffectiveStatus(beforeBoundary), "approved");

    assert.equal(approved.isApprovalExpired(expectedExpiry), true);
    assert.equal(approved.isApprovalCurrentlyValid(expectedExpiry), false);
    assert.equal(approved.getEffectiveStatus(expectedExpiry), "expired");

    // Legacy approved without approvalExpiresAt never silently grants indefinite approval
    const missingExpiryApp = makeApplication({
        id: oid("101"),
        userId: oid("2"),
        docId: oid("201"),
        status: "approved",
        reviewedBy: reviewerId,
        reviewedAt: approvedAt,
    });
    assert.equal(missingExpiryApp.hasMissingApprovalExpiryMetadata(), true);
    assert.equal(missingExpiryApp.isApprovalCurrentlyValid(approvedAt), false);

    // Invalid transitions throw DomainError
    assert.throws(() => approved.approve(reviewerId, new Date()), DomainError);
    assert.throws(
        () => approved.reject(reviewerId, "Attempting invalid rejection", new Date()),
        DomainError
    );

    // Rejection reason bounds: whitespace / <10 / >500 chars fail cleanly
    assert.throws(() => app.reject(reviewerId, "   ", new Date()), DomainError);
    assert.throws(() => app.reject(reviewerId, "Too short", new Date()), DomainError);
    assert.throws(() => app.reject(reviewerId, "x".repeat(501), new Date()), DomainError);

    const rejected = app.reject(
        reviewerId,
        "  Submitted document details could not be verified.  ",
        approvedAt
    );
    assert.equal(rejected.status, "rejected");
    assert.equal(
        rejected.rejectionReason,
        "Submitted document details could not be verified."
    );
    assert.throws(() => rejected.approve(reviewerId, new Date()), DomainError);

    // Validator allowlists & bounds
    const validQuery = validateSuperAdminApplicationListQuery({
        page: "2",
        limit: "25",
        status: "expired",
        sortBy: "reviewedAt",
        sortOrder: "asc",
        search: "  john@test.com  ",
    });
    assert.deepEqual(validQuery, {
        page: 2,
        limit: 25,
        status: "expired",
        sortBy: "reviewedAt",
        sortOrder: "asc",
        search: "john@test.com",
    });
    assert.throws(() => validateSuperAdminApplicationListQuery({ limit: "101" }));
    assert.throws(() => validateSuperAdminApplicationListQuery({ sortBy: "$where" }));
    assert.throws(() => validateSuperAdminApplicationListQuery({ status: "bogus" }));
});

test("Phase 3 Fail-Closed Identity Verification blocks /document & /approve in default production configuration while allowing rejection", async () => {
    const superAdmin = makeUser({
        id: oid("99"),
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const applicant = makeUser({
        id: oid("1"),
        roles: ["user"],
        activeRole: "user",
    });
    const appId = oid("100");
    const docId = oid("200");

    const users = createFakeUsersRepo([superAdmin, applicant]);
    const appRepo = new InMemoryReviewAppRepository();
    appRepo.seed(makeApplication({ id: appId, userId: oid("1"), docId, status: "pending" }));
    const docRepo = new InMemoryDocRepo([
        makeDoc({ id: docId, userId: oid("1"), applicationId: appId, status: "attached" }),
    ]);

    const failClosedService = new FailClosedIdentityDocumentVerificationService();

    const detailsUseCase = new GetSuperAdminApplicationDetailsUseCase(
        users,
        appRepo,
        docRepo,
        failClosedService
    );
    const details = await detailsUseCase.execute(oid("99"), appId);
    assert.equal(details.identityDocument.documentReviewAvailable, false);
    assert.equal(details.identityDocument.canApproveApplication, false);
    assert.equal("storageKey" in details.identityDocument, false);

    const docAccessUseCase = new GetSuperAdminApplicationDocumentAccessUseCase(
        users,
        appRepo,
        docRepo,
        failClosedService
    );
    await assert.rejects(
        () => docAccessUseCase.execute(oid("99"), appId),
        (err: AppError) =>
            err.statusCode === 503 && err.code === "DOCUMENT_REVIEW_UNAVAILABLE"
    );

    const approveUseCase = new ApproveAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        failClosedService
    );
    await assert.rejects(
        () => approveUseCase.execute(oid("99"), appId),
        (err: AppError) =>
            err.statusCode === 503 && err.code === "IDENTITY_VERIFICATION_UNAVAILABLE"
    );
    assert.equal((await appRepo.findById(appId))?.status, "pending");

    // Rejection works without opening unsafe documents
    const rejectUseCase = new RejectAdminApplicationUseCase(users, appRepo);
    const rejectRes = await rejectUseCase.execute(oid("99"), appId, {
        reason: "Document scan could not be completed and details were inconsistent.",
    });
    assert.equal(rejectRes.application.status, "rejected");
});

test("Phase 3 Isolated Test-Fixture Approval, Effective Expiration, Stats, History & 7-day Rejection Cooldown", async () => {
    const superAdminId = oid("99");
    const user1Id = oid("1");
    const user2Id = oid("2");

    const superAdmin = makeUser({
        id: superAdminId,
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const user1 = makeUser({
        id: user1Id,
        fullName: "Alice Kumar",
        email: "alice@test.com",
        roles: ["user"],
        activeRole: "user",
    });
    const user2 = makeUser({
        id: user2Id,
        fullName: "Bob Nair",
        email: "bob@test.com",
        roles: ["user"],
        activeRole: "user",
    });

    const app1Id = oid("101");
    const doc1Id = oid("201");
    const doc1NewId = oid("202");
    const app2Id = oid("102");
    const doc2Id = oid("203");

    const users = createFakeUsersRepo([superAdmin, user1, user2]);
    const appRepo = new InMemoryReviewAppRepository();
    appRepo.seed(
        makeApplication({
            id: app1Id,
            userId: user1Id,
            docId: doc1Id,
            fullName: "Alice Kumar",
            email: "alice@test.com",
            status: "pending",
        })
    );
    appRepo.seed(
        makeApplication({
            id: app2Id,
            userId: user2Id,
            docId: doc2Id,
            fullName: "Bob Nair",
            email: "bob@test.com",
            status: "rejected",
            reviewedBy: superAdminId,
            reviewedAt: new Date("2026-03-01T12:00:00.000Z"),
            rejectionReason: "Address verification document did not match account details.",
        })
    );

    const docRepo = new InMemoryDocRepo([
        makeDoc({ id: doc1Id, userId: user1Id, applicationId: app1Id, status: "attached" }),
        makeDoc({ id: doc1NewId, userId: user1Id, applicationId: null, status: "uploaded" }),
        makeDoc({ id: doc2Id, userId: user2Id, applicationId: app2Id, status: "attached" }),
    ]);

    let nowMs = new Date("2026-03-05T10:00:00.000Z").getTime();
    const clock = () => new Date(nowMs);

    const testStub = new TestOnlyApprovedVerificationStub();
    const approveUseCase = new ApproveAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        testStub,
        clock
    );
    const approved = await approveUseCase.execute(superAdminId, app1Id);
    assert.equal(approved.application.status, "approved");
    assert.equal(
        approved.application.approvalExpiresAt?.toISOString(),
        new Date(nowMs + ADMIN_APPROVAL_VALIDITY_DAYS * 86_400_000).toISOString()
    );

    // Approval must NEVER grant Admin role or activate subscription
    const storedApplicant = await users.findById(user1Id);
    assert.deepEqual(storedApplicant?.roles, ["user"]);
    assert.equal(storedApplicant?.activeRole, "user");

    // Advance time 31 days -> effective status becomes expired automatically across reads & stats
    nowMs += 31 * 86_400_000;
    const statsUseCase = new GetSuperAdminApplicationStatsUseCase(users, appRepo, clock);
    const stats = await statsUseCase.execute(superAdminId);
    assert.deepEqual(stats, {
        total: 2,
        pending: 0,
        approved: 0,
        rejected: 1,
        withdrawn: 0,
        expired: 1,
    });

    const listUseCase = new GetSuperAdminApplicationsUseCase(users, appRepo, clock);
    const expiredList = await listUseCase.execute(superAdminId, { status: "expired" });
    assert.equal(expiredList.applications.length, 1);
    assert.equal(expiredList.applications[0]?.id, app1Id);

    const getMyUseCase = new GetMyAdminApplicationUseCase(users, appRepo, docRepo, clock);
    const myLatest = await getMyUseCase.execute(user1Id);
    assert.equal(myLatest?.status, "expired");

    // Expired applicant can submit a fresh application smoothly!
    const submitUseCase = new SubmitAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        createNoopTxManager(),
        clock
    );
    const resubmitted = await submitUseCase.execute(user1Id, {
        address: "44 Marine Drive, Kochi, Kerala",
        occupation: "Regional Coordinator",
        motivation: "Reapplying cleanly after 30-day approval window expired.",
        identityDocumentId: doc1NewId,
        identityDocumentType: "passport",
        termsAccepted: true,
        termsVersion: resolveAdminApplicationTermsVersion(),
    });
    assert.equal(resubmitted.status, "pending");

    // Rejected user2 within 7 days is blocked; after 7 days is allowed
    const doc2NewId = oid("204");
    await docRepo.create(makeDoc({ id: doc2NewId, userId: user2Id, applicationId: null, status: "uploaded" }));
    const rejectedReviewMs = new Date("2026-03-01T12:00:00.000Z").getTime();
    nowMs = rejectedReviewMs + (ADMIN_REAPPLICATION_COOLDOWN_DAYS - 1) * 86_400_000;
    await assert.rejects(
        () =>
            submitUseCase.execute(user2Id, {
                address: "44 Marine Drive, Kochi, Kerala",
                occupation: "Manager",
                motivation: "Trying to reapply inside 7 day cooldown window.",
                identityDocumentId: doc2NewId,
                identityDocumentType: "passport",
                termsAccepted: true,
                termsVersion: resolveAdminApplicationTermsVersion(),
            }),
        (err: AppError) => err.code === "ADMIN_APPLICATION_REAPPLY_TOO_EARLY"
    );

    nowMs = rejectedReviewMs + ADMIN_REAPPLICATION_COOLDOWN_DAYS * 86_400_000 + 1000;
    const bobResubmitted = await submitUseCase.execute(user2Id, {
        address: "44 Marine Drive, Kochi, Kerala",
        occupation: "Manager",
        motivation: "Reapplying cleanly after full 7 day cooldown elapsed.",
        identityDocumentId: doc2NewId,
        identityDocumentType: "passport",
        termsAccepted: true,
        termsVersion: resolveAdminApplicationTermsVersion(),
    });
    assert.equal(bobResubmitted.status, "pending");

    const historyUseCase = new GetSuperAdminApplicationHistoryUseCase(users, appRepo, clock);
    const aliceHistory = await historyUseCase.execute(superAdminId, app1Id);
    assert.equal(aliceHistory.applications.length, 2);
});

test("Phase 3 Concurrency & Mongo Index Schema: concurrent approve vs reject/withdraw yield strictly 1 winner + 409 conflict", async () => {
    const superAdmin = makeUser({
        id: oid("99"),
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const applicant = makeUser({ id: oid("1"), roles: ["user"], activeRole: "user" });
    const appId = oid("150");
    const docId = oid("250");

    const users = createFakeUsersRepo([superAdmin, applicant]);
    const appRepo = new InMemoryReviewAppRepository();
    appRepo.seed(makeApplication({ id: appId, userId: oid("1"), docId, status: "pending" }));
    const docRepo = new InMemoryDocRepo([
        makeDoc({ id: docId, userId: oid("1"), applicationId: appId, status: "attached" }),
    ]);

    const approveUseCase = new ApproveAdminApplicationUseCase(
        users,
        appRepo,
        docRepo,
        new TestOnlyApprovedVerificationStub()
    );
    const rejectUseCase = new RejectAdminApplicationUseCase(users, appRepo);

    const [aRes, rRes] = await Promise.allSettled([
        approveUseCase.execute(oid("99"), appId),
        rejectUseCase.execute(oid("99"), appId, {
            reason: "Concurrent rejection check during simultaneous approval.",
        }),
    ]);

    const fulfilledCount = [aRes, rRes].filter((x) => x.status === "fulfilled").length;
    const rejectedCount = [aRes, rRes].filter((x) => x.status === "rejected").length;
    assert.equal(fulfilledCount, 1);
    assert.equal(rejectedCount, 1);

    // Concurrent approve vs withdraw
    const app2Id = oid("151");
    const doc2Id = oid("251");
    appRepo.seed(makeApplication({ id: app2Id, userId: oid("1"), docId: doc2Id, status: "pending" }));
    await docRepo.create(makeDoc({ id: doc2Id, userId: oid("1"), applicationId: app2Id, status: "attached" }));
    const withdrawUseCase = new WithdrawAdminApplicationUseCase(users, appRepo);

    const [a2Res, wRes] = await Promise.allSettled([
        approveUseCase.execute(oid("99"), app2Id),
        withdrawUseCase.execute(oid("1"), app2Id),
    ]);
    assert.equal([a2Res, wRes].filter((x) => x.status === "fulfilled").length, 1);
    assert.equal([a2Res, wRes].filter((x) => x.status === "rejected").length, 1);

    // Verify new schema field & indexes exist on AdminApplicationModel
    assert.equal(Boolean(AdminApplicationModel.schema.path("approvalExpiresAt")), true);
    const indexNames = AdminApplicationModel.schema.indexes().map(([, opts]) => opts.name);
    assert.equal(indexNames.includes("admin_application_active_user_unique"), true);
    assert.equal(indexNames.includes("admin_application_status_expiry_idx"), true);
    assert.equal(indexNames.includes("admin_application_reviewed_at_idx"), true);
});

test("Phase 3 Express Security & Authorization Integration: enforces superadmin role, active account, CSRF, and fail-closed review", async (t) => {
    const ACCESS_SECRET = "test_access_secret_key_for_phase3_123456";
    const CSRF_SECRET = "test_csrf_secret_key_for_phase3_1234567890";

    const tokenService: ITokenService = {
        generateAccessToken: (p: TokenPayload) =>
            jwt.sign(p, ACCESS_SECRET, { algorithm: "HS256", expiresIn: "15m" }),
        generateRefreshToken: (p: RefreshTokenPayload) =>
            jwt.sign(p, ACCESS_SECRET, { algorithm: "HS256", expiresIn: "7d" }),
        verifyAccessToken: (t: string) =>
            jwt.verify(t, ACCESS_SECRET, { algorithms: ["HS256"] }) as TokenPayload,
        verifyRefreshToken: (t: string) =>
            jwt.verify(t, ACCESS_SECRET, { algorithms: ["HS256"] }) as RefreshTokenPayload,
    };

    const superId = oid("99");
    const wrongRoleSuperId = oid("98");
    const blockedSuperId = oid("97");
    const userId = oid("1");
    const mechId = oid("2");
    const adminId = oid("3");

    const users = createFakeUsersRepo([
        makeUser({ id: superId, roles: ["user", "superadmin"], activeRole: "superadmin" }),
        makeUser({ id: wrongRoleSuperId, roles: ["user", "superadmin"], activeRole: "user" }),
        makeUser({ id: blockedSuperId, roles: ["user", "superadmin"], activeRole: "superadmin", status: "blocked" }),
        makeUser({ id: userId, roles: ["user"], activeRole: "user" }),
        makeUser({ id: mechId, roles: ["user", "mechanic"], activeRole: "mechanic" }),
        makeUser({ id: adminId, roles: ["user", "admin"], activeRole: "admin" }),
    ]);

    const appId = oid("301");
    const docId = oid("401");
    const appRepo = new InMemoryReviewAppRepository();
    appRepo.seed(makeApplication({ id: appId, userId, docId, status: "pending" }));
    const docRepo = new InMemoryDocRepo([
        makeDoc({ id: docId, userId, applicationId: appId, status: "attached" }),
    ]);

    const failClosed = new FailClosedIdentityDocumentVerificationService();
    const controller = new SuperAdminApplicationController(
        new GetSuperAdminApplicationsUseCase(users, appRepo),
        new GetSuperAdminApplicationStatsUseCase(users, appRepo),
        new GetSuperAdminApplicationDetailsUseCase(users, appRepo, docRepo, failClosed),
        new GetSuperAdminApplicationHistoryUseCase(users, appRepo),
        new GetSuperAdminApplicationDocumentAccessUseCase(users, appRepo, docRepo, failClosed),
        new ApproveAdminApplicationUseCase(users, appRepo, docRepo, failClosed),
        new RejectAdminApplicationUseCase(users, appRepo)
    );

    const allowedOrigins = new Set(["http://localhost:5173"]);
    const csrfTokenService = new HmacCsrfTokenService(CSRF_SECRET, 3600);
    const resolver = new CsrfSessionContextResolver(tokenService, false);
    const csrfCtrl = new CsrfController(
        csrfTokenService,
        resolver,
        new CookieService(),
        allowedOrigins,
        3600_000,
        false
    );

    const auth = authMiddleware(tokenService, users);
    const expressApp = express();
    expressApp.use(express.json());
    expressApp.use(cookieParser());
    expressApp.use(cors({ origin: "http://localhost:5173", credentials: true }));
    expressApp.use(originValidationMiddleware(allowedOrigins));
    expressApp.use(csrfProtectionMiddleware(csrfTokenService, resolver));

    expressApp.get("/api/auth/csrf-token", csrfCtrl.issueToken);
    const saRouter = express.Router();
    saRouter.get("/admin-applications", auth, authorizeRoles("superadmin"), asyncHandler(controller.getApplications));
    saRouter.get("/admin-applications/stats", auth, authorizeRoles("superadmin"), asyncHandler(controller.getStats));
    saRouter.get("/admin-applications/:id", auth, authorizeRoles("superadmin"), asyncHandler(controller.getApplicationDetails));
    saRouter.get("/admin-applications/:id/history", auth, authorizeRoles("superadmin"), asyncHandler(controller.getApplicationHistory));
    saRouter.get("/admin-applications/:id/document", auth, authorizeRoles("superadmin"), asyncHandler(controller.getDocumentAccess));
    saRouter.patch("/admin-applications/:id/approve", auth, authorizeRoles("superadmin"), asyncHandler(controller.approveApplication));
    saRouter.patch("/admin-applications/:id/reject", auth, authorizeRoles("superadmin"), asyncHandler(controller.rejectApplication));
    expressApp.use("/api/superadmin", saRouter);
    expressApp.use(errorHandlingMiddleware);

    const server = http.createServer(expressApp);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());

    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    const request = async (
        path: string,
        opts: {
            method?: string;
            actorId?: string;
            csrfToken?: string;
            body?: string;
        } = {}
    ) => {
        const headers: Record<string, string> = {
            Origin: "http://localhost:5173",
            "Content-Type": "application/json",
        };
        let sid: string;
        if (opts.actorId) {
            sid = `sid-${opts.actorId}`;
            const jwtToken = tokenService.generateAccessToken({
                userId: opts.actorId,
                email: "actor@test.com",
                roles: (await users.findById(opts.actorId))?.roles ?? ["user"],
                activeRole: (await users.findById(opts.actorId))?.activeRole ?? "user",
                sid,
            });
            headers["Cookie"] = `${ACCESS_TOKEN_COOKIE_NAME}=${jwtToken}`;
        }
        if (opts.csrfToken) {
            headers["X-CSRF-Token"] = opts.csrfToken;
        }

        return new Promise<{ status: number; json: Record<string, unknown> }>((resolve, reject) => {
            const req = http.request(
                new URL(path, baseUrl),
                { method: opts.method ?? "GET", headers },
                (res) => {
                    const chunks: Buffer[] = [];
                    res.on("data", (d) => chunks.push(Buffer.from(d)));
                    res.on("end", () => {
                        resolve({
                            status: res.statusCode ?? 0,
                            json: JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>,
                        });
                    });
                }
            );
            req.on("error", reject);
            if (opts.body) req.write(opts.body);
            req.end();
        });
    };

    const issueCsrfFor = (actorId: string) =>
        csrfTokenService.issueToken({
            scope: "auth",
            userId: actorId,
            sessionId: `sid-${actorId}`,
        }).token;

    // 1. Unauthenticated -> 401
    assert.equal((await request("/api/superadmin/admin-applications")).status, 401);

    // 2. User, mechanic, admin, wrong-active-role superadmin, blocked superadmin -> 403
    for (const nonSuper of [userId, mechId, adminId, wrongRoleSuperId, blockedSuperId]) {
        assert.equal(
            (await request("/api/superadmin/admin-applications", { actorId: nonSuper })).status,
            403
        );
    }

    // 3. Valid superadmin WITHOUT CSRF cannot approve or reject
    const noCsrfReject = await request(`/api/superadmin/admin-applications/${appId}/reject`, {
        method: "PATCH",
        actorId: superId,
        body: JSON.stringify({ reason: "Attempting reject without CSRF header." }),
    });
    assert.equal(noCsrfReject.status, 403);
    assert.equal(noCsrfReject.json.code, "CSRF_TOKEN_MISSING");

    // 4. Valid superadmin reads list, stats, details, history; /document & /approve fail closed (503)
    const superCsrf = issueCsrfFor(superId);
    const listRes = await request("/api/superadmin/admin-applications", { actorId: superId });
    assert.equal(listRes.status, 200);

    const statsRes = await request("/api/superadmin/admin-applications/stats", { actorId: superId });
    assert.equal(statsRes.status, 200);

    const detailRes = await request(`/api/superadmin/admin-applications/${appId}`, { actorId: superId });
    assert.equal(detailRes.status, 200);

    const docRes = await request(`/api/superadmin/admin-applications/${appId}/document`, { actorId: superId });
    assert.equal(docRes.status, 503);
    assert.equal(docRes.json.code, "DOCUMENT_REVIEW_UNAVAILABLE");

    const approveFailClosed = await request(`/api/superadmin/admin-applications/${appId}/approve`, {
        method: "PATCH",
        actorId: superId,
        csrfToken: superCsrf,
    });
    assert.equal(approveFailClosed.status, 503);
    assert.equal(approveFailClosed.json.code, "IDENTITY_VERIFICATION_UNAVAILABLE");

    // 5. Reject succeeds once, duplicate reject returns 409
    const rejectOk = await request(`/api/superadmin/admin-applications/${appId}/reject`, {
        method: "PATCH",
        actorId: superId,
        csrfToken: superCsrf,
        body: JSON.stringify({ reason: "Identity verification document cannot be accepted cleanly." }),
    });
    assert.equal(rejectOk.status, 200);

    const duplicateReject = await request(`/api/superadmin/admin-applications/${appId}/reject`, {
        method: "PATCH",
        actorId: superId,
        csrfToken: superCsrf,
        body: JSON.stringify({ reason: "Duplicate rejection call should fail with 409 conflict." }),
    });
    assert.equal(duplicateReject.status, 409);
    assert.equal(duplicateReject.json.code, "ADMIN_APPLICATION_NOT_PENDING");

    // Invalid ID & missing ID return clean 400 & 404
    assert.equal(
        (await request("/api/superadmin/admin-applications/not-an-id", { actorId: superId })).status,
        400
    );
    assert.equal(
        (await request(`/api/superadmin/admin-applications/${crypto.randomBytes(12).toString("hex")}`, { actorId: superId })).status,
        404
    );
});
