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
import { AdminSubscription } from "../src/domain/adminSubscription/AdminSubscription.ts";
import { AdminSubscriptionPayment } from "../src/domain/adminSubscription/AdminSubscriptionPayment.ts";
import { AdminSubscriptionPlan } from "../src/domain/adminSubscription/AdminSubscriptionPlan.js";
import type {
    IAdminApplicationRepository,
    ApprovePendingApplicationParams,
    ListAdminApplicationsForReviewParams,
    PaginatedAdminApplicationsResult,
    RejectPendingApplicationParams,
    AdminApplicationStatsCounts,
} from "../src/domain/repositories/IAdminApplicationRepository.ts";
import type {
    IAdminIdentityDocumentRepository,
    MarkIdentityVerifiedParams,
    RecordIdentityDocumentScanParams,
    ResetIdentityDocumentRescanParams,
} from "../src/domain/repositories/IAdminIdentityDocumentRepository.ts";
import type {
    AdminSubscriptionPlanDetailsUpdate,
    IAdminSubscriptionPlanRepository,
} from "../src/domain/repositories/IAdminSubscriptionPlanRepository.js";
import type {
    ExtendAdminSubscriptionValidityParams,
    IAdminSubscriptionRepository,
} from "../src/domain/repositories/IAdminSubscriptionRepository.ts";
import type {
    IAdminSubscriptionPaymentRepository,
    MarkSubscriptionPaymentCapturedParams,
    MarkSubscriptionPaymentNonActivatedParams,
    PaginatedSubscriptionPaymentsResult,
} from "../src/domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../src/domain/repositories/IWalletRepository.ts";
import type { IWalletTransactionRepository } from "../src/domain/repositories/IWalletTransactionRepository.ts";
import type {
    CreateOrderInput,
    CreateOrderResult,
    FetchPaymentResult,
    IPaymentGateway,
    VerifySignatureInput,
} from "../src/application/contracts/IPaymentGateway.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.ts";
import type { TokenPayload } from "../src/application/types/TokenPayload.ts";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.ts";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.ts";
import { User, type UserRole } from "../src/domain/User/entities/User.ts";
import { Wallet } from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { AdminSubscriptionEntitlementService } from "../src/application/services/AdminSubscriptionEntitlementService.ts";
import { AdminSubscriptionSettlementHelper } from "../src/application/services/AdminSubscriptionSettlementHelper.ts";
import { CreateAdminSubscriptionOrderUseCase } from "../src/application/useCase/adminSubscription/CreateAdminSubscriptionOrderUseCase.ts";
import { VerifyAdminSubscriptionPaymentUseCase } from "../src/application/useCase/adminSubscription/VerifyAdminSubscriptionPaymentUseCase.ts";
import { GetMyAdminSubscriptionUseCase } from "../src/application/useCase/adminSubscription/GetMyAdminSubscriptionUseCase.ts";
import { GetAdminSubscriptionPaymentsUseCase } from "../src/application/useCase/adminSubscription/GetAdminSubscriptionPaymentsUseCase.ts";
import { SwitchActiveRoleUseCase } from "../src/application/useCase/auth/SwitchActiveRoleUseCase.ts";
import { HandlePaymentWebhookUseCase } from "../src/application/useCase/booking/HandlePaymentWebhookUseCase.ts";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../src/application/constants/walletConfig.ts";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.ts";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { AdminSubscriptionController } from "../src/presentation/controllers/adminSubscription/AdminSubscriptionController.ts";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
import { RazorpayWebhookController } from "../src/presentation/controllers/Booking/RazorpayWebhookController.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.ts";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.ts";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.ts";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.ts";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { socketAuthMiddleware } from "../src/presentation/middlewares/SocketAuthMiddleware.ts";
import { AdminTrackingSocketHandler } from "../src/presentation/socket/AdminTrackingSocketHandler.ts";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";

function oid(): string {
    return new Types.ObjectId().toString();
}

function createMockUser(
    overrides: Partial<{
        userId: string;
        fullName: string;
        email: string;
        roles: UserRole[];
        activeRole: UserRole;
        status: "active" | "blocked";
        isGrandfatheredAdmin: boolean;
        adminGrandfatheredAt: Date;
        adminSuspended: boolean;
    }> = {}
): User {
    return new User(
        overrides.fullName ?? "Applicant One",
        overrides.email ?? "applicant@roadassist.test",
        "9876543210",
        "hashed",
        overrides.roles ? [...overrides.roles] : ["user"],
        overrides.userId ?? oid(),
        undefined,
        "LOCAL",
        overrides.status ?? "active",
        overrides.activeRole ?? "user",
        overrides.isGrandfatheredAdmin ?? false,
        overrides.adminGrandfatheredAt,
        overrides.adminSuspended ?? false
    );
}

function cloneUser(u: User): User {
    return new User(
        u.fullName,
        u.email,
        u.phoneNumber,
        u.getpassword(),
        [...u.roles],
        u.userId,
        u.googleId,
        u.authProvider,
        u.status,
        u.activeRole,
        u.isGrandfatheredAdmin,
        u.adminGrandfatheredAt,
        u.adminSuspended
    );
}

function createApprovedApplication(
    userId: string,
    documentId: string,
    reviewedAt: Date,
    status: "pending" | "approved" | "rejected" | "withdrawn" | "expired" = "approved",
    applicationId: string = oid()
): AdminApplication {
    return new AdminApplication({
        id: applicationId,
        userId,
        applicantFullName: "Applicant One",
        applicantEmail: "applicant@roadassist.test",
        applicantPhoneNumber: "9876543210",
        address: "MG Road, Kochi, Kerala",
        occupation: "Fleet Operations Manager",
        motivation: "Experienced in managing regional roadside operations cleanly and responsibly.",
        identityDocumentId: documentId,
        identityDocumentType: "driving_license",
        termsAccepted: true,
        termsAcceptedAt: reviewedAt,
        termsVersion: "v1.0",
        status,
        ...(status === "approved" || status === "rejected"
            ? { reviewedAt, reviewedBy: oid() }
            : {}),
        ...(status === "approved"
            ? { approvalExpiresAt: calculateApprovalExpiresAt(reviewedAt) }
            : {}),
        ...(status === "rejected"
            ? { rejectionReason: "Insufficient supporting verification details." }
            : {}),
        ...(status === "withdrawn" ? { withdrawnAt: reviewedAt } : {}),
        createdAt: reviewedAt,
        updatedAt: reviewedAt,
    });
}

function createVerifiedDocument(
    userId: string,
    attachedApplicationId: string,
    id: string = oid(),
    verified = true
): AdminIdentityDocument {
    return new AdminIdentityDocument({
        id,
        userId,
        documentType: "driving_license",
        storageKey: `admin-applications/${userId}/${id}/dl.jpg`,
        originalFileName: "dl.jpg",
        verifiedMimeType: "image/jpeg",
        fileSizeBytes: 102400,
        uploadStatus: "attached",
        attachedApplicationId,
        scanStatus: "pending",
        identityVerificationStatus: verified ? "verified" : "pending",
        ...(verified
            ? {
                  identityVerifiedAt: new Date("2026-12-05T10:00:00Z"),
                  identityVerifiedBy: oid(),
              }
            : {}),
        uploadedAt: new Date("2026-12-05T09:00:00Z"),
    });
}

function createPlan(
    overrides: Partial<{
        id: string;
        code: string;
        name: string;
        pricePaise: number;
        durationDays: number;
        isActive: boolean;
    }> = {}
): AdminSubscriptionPlan {
    return new AdminSubscriptionPlan({
        id: overrides.id ?? oid(),
        code: overrides.code ?? "monthly",
        name: overrides.name ?? "Monthly Plan",
        description: "30-day Global Admin access",
        pricePaise: overrides.pricePaise ?? 99900,
        currency: "INR",
        durationDays: overrides.durationDays ?? 30,
        isActive: overrides.isActive ?? true,
        createdBy: oid(),
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
    });
}

function cloneWallet(w: Wallet): Wallet {
    return Wallet.create({
        ...(w.id !== undefined ? { id: w.id } : {}),
        ownerType: w.ownerType,
        ...(w.ownerId !== undefined ? { ownerId: w.ownerId } : {}),
        ownerRole: w.ownerRole,
        ownerKey: w.ownerKey,
        currency: w.currency,
        isWithdrawable: w.isWithdrawable,
        pendingBalancePaise: w.pendingBalancePaise,
        availableBalancePaise: w.availableBalancePaise,
        reservedBalancePaise: w.reservedBalancePaise,
        totalWithdrawnPaise: w.totalWithdrawnPaise,
        totalEarningsPaise: w.totalEarningsPaise,
        ...(w.createdAt !== undefined ? { createdAt: w.createdAt } : {}),
        ...(w.updatedAt !== undefined ? { updatedAt: w.updatedAt } : {}),
    });
}

interface TestState {
    users: Map<string, User>;
    applications: Map<string, AdminApplication>;
    documents: Map<string, AdminIdentityDocument>;
    plans: Map<string, AdminSubscriptionPlan>;
    subscriptions: Map<string, AdminSubscription>;
    payments: Map<string, AdminSubscriptionPayment>;
    wallets: Map<string, Wallet>;
    walletTransactions: WalletTransaction[];
    failTransactionMidway: boolean;
    failOrderCreate: boolean;
    capturedGatewayPayments: Map<string, FetchPaymentResult>;
    createdOrdersCounter: number;
    revokedAdminUserIds: string[];
}

function createReposAndHarness(initialClock = new Date("2026-12-10T10:00:00Z")) {
    let now = new Date(initialClock.getTime());
    const clock = () => now;
    const setNow = (next: Date) => {
        now = new Date(next.getTime());
    };

    const state: TestState = {
        users: new Map(),
        applications: new Map(),
        documents: new Map(),
        plans: new Map(),
        subscriptions: new Map(),
        payments: new Map(),
        wallets: new Map(),
        walletTransactions: [],
        failTransactionMidway: false,
        failOrderCreate: false,
        capturedGatewayPayments: new Map(),
        createdOrdersCounter: 0,
        revokedAdminUserIds: [],
    };

    const snapshotState = () => ({
        users: new Map([...state.users.entries()].map(([k, v]) => [k, cloneUser(v)])),
        subscriptions: new Map([...state.subscriptions.entries()].map(([k, v]) => [k, v])),
        payments: new Map([...state.payments.entries()].map(([k, v]) => [k, v])),
        wallets: new Map([...state.wallets.entries()].map(([k, v]) => [k, cloneWallet(v)])),
        walletTransactions: [...state.walletTransactions],
    });

    const userRepository: IUserRepository = {
        async save(user: User) {
            const copy = cloneUser(user);
            if (!copy.userId) copy.userId = oid();
            state.users.set(copy.userId, copy);
            return copy;
        },
        async findbyemail(email: string) {
            return [...state.users.values()].find((u) => u.email === email) ?? null;
        },
        async findAll() {
            return [...state.users.values()];
        },
        async createGoogleUser(data: { fullName: string; email: string; googleId: string }) {
            const u = createMockUser({ fullName: data.fullName, email: data.email });
            state.users.set(u.userId!, u);
            return u;
        },
        async findById(id: string) {
            return state.users.get(id) ?? null;
        },
        async updateStatus(userId: string, status) {
            const user = state.users.get(userId);
            if (!user) return null;
            user.status = status;
            return user;
        },
        async updatePassword() {
            return null;
        },
        async addRole(userId: string, role: UserRole) {
            const user = state.users.get(userId);
            if (!user) return null;
            if (!user.roles.includes(role)) {
                user.roles = [...user.roles, role];
            }
            return user;
        },
        async updateActiveRole(userId: string, activeRole: UserRole) {
            const user = state.users.get(userId);
            if (!user) return null;
            user.activeRole = activeRole;
            return user;
        },
        async findByIds(userIds: string[]) {
            return userIds
                .map((id) => state.users.get(id))
                .filter((u): u is User => Boolean(u));
        },
        async findIdsByNameSearch() {
            return [];
        },
    };

    const applicationRepository: IAdminApplicationRepository = {
        async create(app) {
            state.applications.set(app.id!, app);
            return app;
        },
        async findById(id) {
            return state.applications.get(id) ?? null;
        },
        async findByIdAndUserId(id, userId) {
            const found = state.applications.get(id);
            return found && found.userId === userId ? found : null;
        },
        async findActiveByUserId(userId) {
            return (
                [...state.applications.values()].find(
                    (a) => a.userId === userId && (a.status === "pending" || a.status === "approved")
                ) ?? null
            );
        },
        async findLatestByUserId(userId) {
            return [...state.applications.values()].filter((a) => a.userId === userId).at(-1) ?? null;
        },
        async findLatestRejectedByUserId(userId) {
            return (
                [...state.applications.values()]
                    .filter((a) => a.userId === userId && a.status === "rejected")
                    .at(-1) ?? null
            );
        },
        async findHistoryByUserId(userId) {
            const items = [...state.applications.values()].filter((a) => a.userId === userId);
            return { applications: items, total: items.length };
        },
        async withdrawPendingByOwner(applicationId, userId, withdrawnAt) {
            const app = state.applications.get(applicationId);
            if (!app || app.userId !== userId || app.status !== "pending") return null;
            const next = new AdminApplication({
                ...(app.id !== undefined ? { id: app.id } : {}),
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
                termsAccepted: true,
                termsAcceptedAt: app.termsAcceptedAt,
                termsVersion: app.termsVersion,
                status: "withdrawn",
                withdrawnAt,
            });
            state.applications.set(applicationId, next);
            return next;
        },
        async listApplicationsForReview(): Promise<PaginatedAdminApplicationsResult> {
            return { applications: [], total: 0 };
        },
        async getApplicationStats(): Promise<AdminApplicationStatsCounts> {
            return { total: 0, pending: 0, approved: 0, rejected: 0, withdrawn: 0, expired: 0 };
        },
        async approvePending(params: ApprovePendingApplicationParams) {
            const app = state.applications.get(params.applicationId);
            if (!app || app.status !== "pending") return null;
            const next = new AdminApplication({
                ...(app.id !== undefined ? { id: app.id } : {}),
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
                termsAccepted: true,
                termsAcceptedAt: app.termsAcceptedAt,
                termsVersion: app.termsVersion,
                status: "approved",
                reviewedAt: params.reviewedAt,
                reviewedBy: params.reviewerId,
                approvalExpiresAt: params.approvalExpiresAt,
            });
            state.applications.set(next.id!, next);
            return next;
        },
        async rejectPending(params: RejectPendingApplicationParams) {
            const app = state.applications.get(params.applicationId);
            if (!app || app.status !== "pending") return null;
            const next = new AdminApplication({
                ...(app.id !== undefined ? { id: app.id } : {}),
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
                termsAccepted: true,
                termsAcceptedAt: app.termsAcceptedAt,
                termsVersion: app.termsVersion,
                status: "rejected",
                reviewedAt: params.reviewedAt,
                reviewedBy: params.reviewerId,
                rejectionReason: params.rejectionReason,
            });
            state.applications.set(next.id!, next);
            return next;
        },
        async expireElapsedApprovalById() {
            return null;
        },
        async expireElapsedApprovedForUser() {
            return 0;
        },
    };

    const documentRepository: IAdminIdentityDocumentRepository = {
        async create(doc) {
            state.documents.set(doc.id!, doc);
            return doc;
        },
        async findById(id) {
            return state.documents.get(id) ?? null;
        },
        async findByStorageKey(storageKey) {
            return [...state.documents.values()].find((d) => d.storageKey === storageKey) ?? null;
        },
        async findOwnedDocument(documentId, userId) {
            const found = state.documents.get(documentId);
            return found && found.userId === userId ? found : null;
        },
        async attachToApplication(documentId) {
            return state.documents.get(documentId) ?? null;
        },
        async updateUploadState(documentId) {
            return state.documents.get(documentId) ?? null;
        },
        async countRecentUploadsByUser() {
            return 0;
        },
        async recordScanResult() {
            return null;
        },
        async resetForRescan() {
            return null;
        },
        async markIdentityVerified(params: MarkIdentityVerifiedParams) {
            const doc = state.documents.get(params.documentId);
            if (!doc) return null;
            const next = new AdminIdentityDocument({
                ...(doc.id !== undefined ? { id: doc.id } : {}),
                userId: doc.userId,
                documentType: doc.documentType,
                storageKey: doc.storageKey,
                originalFileName: doc.originalFileName,
                verifiedMimeType: doc.verifiedMimeType,
                fileSizeBytes: doc.fileSizeBytes,
                uploadStatus: doc.uploadStatus,
                attachedApplicationId: doc.attachedApplicationId,
                uploadedAt: doc.uploadedAt,
                identityVerificationStatus: "verified",
                identityVerifiedAt: params.verifiedAt,
                identityVerifiedBy: params.reviewerId,
            });
            state.documents.set(next.id!, next);
            return next;
        },
    };

    const planRepository: IAdminSubscriptionPlanRepository = {
        async create(plan) {
            state.plans.set(plan.id!, plan);
            return plan;
        },
        async findById(id) {
            return state.plans.get(id) ?? null;
        },
        async findByCode(code) {
            return [...state.plans.values()].find((p) => p.code === code) ?? null;
        },
        async findAll() {
            return [...state.plans.values()];
        },
        async findActive() {
            return [...state.plans.values()].filter((p) => p.isActive);
        },
        async updateDetails(id: string, patch: AdminSubscriptionPlanDetailsUpdate) {
            const existing = state.plans.get(id);
            if (!existing) return null;
            const next = new AdminSubscriptionPlan({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                code: existing.code,
                name: patch.name ?? existing.name,
                ...(existing.description !== undefined ? { description: existing.description } : {}),
                pricePaise: patch.pricePaise ?? existing.pricePaise,
                currency: existing.currency,
                durationDays: patch.durationDays ?? existing.durationDays,
                isActive: existing.isActive,
                createdBy: existing.createdBy,
                ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
                updatedAt: clock(),
            });
            state.plans.set(id, next);
            return next;
        },
        async updateStatus(id, isActive) {
            const existing = state.plans.get(id);
            if (!existing) return null;
            const next = new AdminSubscriptionPlan({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                code: existing.code,
                name: existing.name,
                ...(existing.description !== undefined ? { description: existing.description } : {}),
                pricePaise: existing.pricePaise,
                currency: existing.currency,
                durationDays: existing.durationDays,
                isActive,
                createdBy: existing.createdBy,
                ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
                updatedAt: clock(),
            });
            state.plans.set(id, next);
            return next;
        },
        async upsertDefaultPlanIfAbsent(plan) {
            const existing = [...state.plans.values()].find((p) => p.code === plan.code);
            if (existing) return { created: false, plan: existing };
            state.plans.set(plan.id!, plan);
            return { created: true, plan };
        },
    };

    const subscriptionRepository: IAdminSubscriptionRepository = {
        async createInitial(sub) {
            const withId = sub.id
                ? sub
                : new AdminSubscription({
                      id: oid(),
                      userId: sub.userId,
                      applicationId: sub.applicationId,
                      planId: sub.planId,
                      planSnapshot: sub.planSnapshot,
                      startsAt: sub.startsAt,
                      expiresAt: sub.expiresAt,
                      ...(sub.latestPaymentId !== undefined
                          ? { latestPaymentId: sub.latestPaymentId }
                          : {}),
                      createdAt: clock(),
                      updatedAt: clock(),
                  });
            state.subscriptions.set(withId.id!, withId);
            return withId;
        },
        async findById(id) {
            return state.subscriptions.get(id) ?? null;
        },
        async findByUserId(userId) {
            return [...state.subscriptions.values()].find((s) => s.userId === userId) ?? null;
        },
        async extendValidity(params: ExtendAdminSubscriptionValidityParams) {
            const existing = state.subscriptions.get(params.subscriptionId);
            if (!existing) return null;
            const next = new AdminSubscription({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                userId: existing.userId,
                applicationId: existing.applicationId,
                planId: params.planId,
                planSnapshot: params.planSnapshot,
                startsAt: existing.startsAt,
                expiresAt: params.newExpiresAt,
                latestPaymentId: params.latestPaymentId,
                ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
                updatedAt: clock(),
            });
            state.subscriptions.set(params.subscriptionId, next);
            return next;
        },
    };

    const paymentRepository: IAdminSubscriptionPaymentRepository = {
        async create(payment) {
            const withId = payment.id
                ? payment
                : new AdminSubscriptionPayment({
                      id: oid(),
                      userId: payment.userId,
                      ...(payment.applicationId !== undefined
                          ? { applicationId: payment.applicationId }
                          : {}),
                      ...(payment.subscriptionId !== undefined
                          ? { subscriptionId: payment.subscriptionId }
                          : {}),
                      planId: payment.planId,
                      planSnapshot: payment.planSnapshot,
                      purchaseType: payment.purchaseType,
                      amountInPaise: payment.amountInPaise,
                      currency: payment.currency,
                      razorpayOrderId: payment.razorpayOrderId,
                      ...(payment.razorpayPaymentId !== undefined
                          ? { razorpayPaymentId: payment.razorpayPaymentId }
                          : {}),
                      ...(payment.razorpaySignature !== undefined
                          ? { razorpaySignature: payment.razorpaySignature }
                          : {}),
                      status: payment.status,
                      idempotencyKey: payment.idempotencyKey,
                      checkoutExpiresAt: payment.checkoutExpiresAt,
                      ...(payment.failureReason !== undefined
                          ? { failureReason: payment.failureReason }
                          : {}),
                      ...(payment.paidAt !== undefined ? { paidAt: payment.paidAt } : {}),
                      ...(payment.processedAt !== undefined
                          ? { processedAt: payment.processedAt }
                          : {}),
                      createdAt: clock(),
                      updatedAt: clock(),
                  });
            state.payments.set(withId.id!, withId);
            return withId;
        },
        async findById(id) {
            return state.payments.get(id) ?? null;
        },
        async findByRazorpayOrderId(orderId) {
            return [...state.payments.values()].find((p) => p.razorpayOrderId === orderId) ?? null;
        },
        async findByRazorpayPaymentId(paymentId) {
            return [...state.payments.values()].find((p) => p.razorpayPaymentId === paymentId) ?? null;
        },
        async findActiveCheckoutByUserAndPlan(userId, planId, nowTime) {
            return (
                [...state.payments.values()].find(
                    (p) =>
                        p.userId === userId &&
                        p.planId === planId &&
                        p.status === "created" &&
                        p.checkoutExpiresAt.getTime() > nowTime.getTime()
                ) ?? null
            );
        },
        async findLatestByUserId(userId) {
            return [...state.payments.values()].filter((p) => p.userId === userId).at(-1) ?? null;
        },
        async findHistoryByUserId(userId, page, limit): Promise<PaginatedSubscriptionPaymentsResult> {
            const all = [...state.payments.values()].filter((p) => p.userId === userId);
            const slice = all.slice((page - 1) * limit, page * limit);
            return { payments: slice, total: all.length };
        },
        async markProcessedCaptured(params: MarkSubscriptionPaymentCapturedParams) {
            if (state.failTransactionMidway) {
                throw new Error("SIMULATED_TX_FAILURE");
            }
            const existing = state.payments.get(params.paymentId);
            if (!existing || existing.status === "captured") {
                return null;
            }
            const next = new AdminSubscriptionPayment({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                userId: existing.userId,
                ...(existing.applicationId !== undefined
                    ? { applicationId: existing.applicationId }
                    : {}),
                subscriptionId: params.subscriptionId,
                planId: existing.planId,
                planSnapshot: existing.planSnapshot,
                purchaseType: existing.purchaseType,
                amountInPaise: existing.amountInPaise,
                currency: existing.currency,
                razorpayOrderId: existing.razorpayOrderId,
                razorpayPaymentId: params.razorpayPaymentId,
                ...(params.razorpaySignature !== undefined
                    ? { razorpaySignature: params.razorpaySignature }
                    : {}),
                status: "captured",
                idempotencyKey: existing.idempotencyKey,
                checkoutExpiresAt: existing.checkoutExpiresAt,
                paidAt: params.paidAt,
                processedAt: params.processedAt,
                ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
                updatedAt: params.processedAt,
            });
            state.payments.set(params.paymentId, next);
            return next;
        },
        async markNonActivatedState(params: MarkSubscriptionPaymentNonActivatedParams) {
            const existing = state.payments.get(params.paymentId);
            if (!existing || existing.status === "captured") return null;
            const resolvedRazorpayPaymentId = params.razorpayPaymentId ?? existing.razorpayPaymentId;
            const resolvedPaidAt = params.paidAt ?? existing.paidAt;
            const next = new AdminSubscriptionPayment({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                userId: existing.userId,
                ...(existing.applicationId !== undefined
                    ? { applicationId: existing.applicationId }
                    : {}),
                ...(existing.subscriptionId !== undefined
                    ? { subscriptionId: existing.subscriptionId }
                    : {}),
                planId: existing.planId,
                planSnapshot: existing.planSnapshot,
                purchaseType: existing.purchaseType,
                amountInPaise: existing.amountInPaise,
                currency: existing.currency,
                razorpayOrderId: existing.razorpayOrderId,
                ...(resolvedRazorpayPaymentId !== undefined
                    ? { razorpayPaymentId: resolvedRazorpayPaymentId }
                    : {}),
                status: params.targetStatus,
                idempotencyKey: existing.idempotencyKey,
                checkoutExpiresAt: existing.checkoutExpiresAt,
                failureReason: params.failureReason,
                ...(resolvedPaidAt !== undefined ? { paidAt: resolvedPaidAt } : {}),
                processedAt: clock(),
                ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
                updatedAt: clock(),
            });
            state.payments.set(params.paymentId, next);
            return next;
        },
    };

    const walletRepository: IWalletRepository = {
        async findOrCreateWallet(params) {
            const existing = state.wallets.get(params.ownerKey);
            if (existing) return existing;
            const wallet = Wallet.create({
                id: oid(),
                ownerType: params.ownerType,
                ownerRole: params.ownerRole,
                ownerKey: params.ownerKey,
                ...(params.ownerId !== undefined ? { ownerId: params.ownerId } : {}),
                currency: "INR",
                isWithdrawable: params.isWithdrawable,
                availableBalancePaise: 0,
                pendingBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
                createdAt: clock(),
                updatedAt: clock(),
            });
            state.wallets.set(params.ownerKey, wallet);
            return wallet;
        },
        async findById(walletId) {
            return [...state.wallets.values()].find((w) => w.id === walletId) ?? null;
        },
        async findByOwner(_ownerRole, ownerKey) {
            return state.wallets.get(ownerKey) ?? null;
        },
        async creditAvailableBalance(walletId, amountPaise) {
            const w = [...state.wallets.values()].find((item) => item.id === walletId);
            if (!w) {
                throw new Error(`Wallet ${walletId} not found`);
            }
            const previousBalancePaise = w.availableBalancePaise;
            const newBalancePaise = previousBalancePaise + amountPaise;
            const updated = Wallet.create({
                ...(w.id !== undefined ? { id: w.id } : {}),
                ownerType: w.ownerType,
                ...(w.ownerId !== undefined ? { ownerId: w.ownerId } : {}),
                ownerRole: w.ownerRole,
                ownerKey: w.ownerKey,
                currency: w.currency,
                isWithdrawable: w.isWithdrawable,
                pendingBalancePaise: w.pendingBalancePaise,
                availableBalancePaise: newBalancePaise,
                reservedBalancePaise: w.reservedBalancePaise,
                totalWithdrawnPaise: w.totalWithdrawnPaise,
                totalEarningsPaise: w.totalEarningsPaise + amountPaise,
                ...(w.createdAt !== undefined ? { createdAt: w.createdAt } : {}),
                updatedAt: clock(),
            });
            state.wallets.set(w.ownerKey, updated);
            return { wallet: updated, previousBalancePaise, newBalancePaise };
        },
        async creditPendingBalance() {
            throw new Error("Unused in test");
        },
        async releasePendingToAvailable() {
            return null;
        },
        async reserveAvailableBalance() {
            return null;
        },
        async releaseReservedToAvailable() {
            return null;
        },
        async markReservedAsWithdrawn() {
            return null;
        },
    };

    const walletTransactionRepository: IWalletTransactionRepository = {
        async createEntry(entry) {
            const next = WalletTransaction.create({
                id: entry.id ?? oid(),
                walletId: entry.walletId,
                ownerType: entry.ownerType,
                ...(entry.ownerId !== undefined ? { ownerId: entry.ownerId } : {}),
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
                ...(entry.metadata !== undefined ? { metadata: entry.metadata } : {}),
                createdAt: clock(),
            });
            state.walletTransactions.push(next);
            return next;
        },
        async findByWalletId() {
            return { items: [], total: 0 };
        },
        async findByIdempotencyKey(key) {
            return state.walletTransactions.find((t) => t.idempotencyKey === key) ?? null;
        },
        async findByReference() {
            return [];
        },
        async summarizeByWalletId() {
            return { pendingNetPaise: 0, availableNetPaise: 0, reservedNetPaise: 0 };
        },
    };

    let txMutex: Promise<void> = Promise.resolve();
    const transactionManager: ITransactionManager = {
        async execute<T>(work: (transaction: ITransactionContext) => Promise<T>): Promise<T> {
            const runTask = async (): Promise<T> => {
                const snap = snapshotState();
                try {
                    return await work({});
                } catch (error) {
                    state.users.clear();
                    for (const [k, v] of snap.users) state.users.set(k, v);
                    state.subscriptions.clear();
                    for (const [k, v] of snap.subscriptions) state.subscriptions.set(k, v);
                    state.payments.clear();
                    for (const [k, v] of snap.payments) state.payments.set(k, v);
                    state.wallets.clear();
                    for (const [k, v] of snap.wallets) state.wallets.set(k, v);
                    state.walletTransactions.splice(
                        0,
                        state.walletTransactions.length,
                        ...snap.walletTransactions
                    );
                    throw error;
                }
            };
            const next = txMutex.then(runTask, runTask);
            txMutex = next.then(
                () => undefined,
                () => undefined
            );
            return next;
        },
    };

    const paymentGateway: IPaymentGateway = {
        getKeyId() {
            return "rzp_test_key_123";
        },
        async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
            if (state.failOrderCreate) {
                throw new Error("RAZORPAY_UPSTREAM_DOWN");
            }
            state.createdOrdersCounter += 1;
            const orderId = `order_test_${state.createdOrdersCounter}`;
            return {
                orderId,
                amount: input.amountPaise,
                currency: input.currency,
                receipt: input.receipt,
                status: "created",
            };
        },
        verifyPaymentSignature(input: VerifySignatureInput): boolean {
            return input.signature === `valid_sig_${input.orderId}_${input.paymentId}`;
        },
        verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
            return signature === "valid_webhook_sig" && rawBody.length > 0;
        },
        async fetchPayment(paymentId: string): Promise<FetchPaymentResult> {
            const found = state.capturedGatewayPayments.get(paymentId);
            if (!found) {
                throw new Error("GATEWAY_PAYMENT_NOT_FOUND");
            }
            return found;
        },
        async refundPayment(input) {
            return {
                refundId: `rfnd_${input.paymentId}`,
                paymentId: input.paymentId,
                amount: input.amountPaise ?? 0,
                status: "processed",
            };
        },
    };

    const entitlementService = new AdminSubscriptionEntitlementService(
        userRepository,
        subscriptionRepository,
        clock
    );

    const settlementHelper = new AdminSubscriptionSettlementHelper(
        subscriptionRepository,
        paymentRepository,
        applicationRepository,
        documentRepository,
        userRepository,
        transactionManager,
        walletRepository,
        walletTransactionRepository,
        clock
    );

    const createOrderUseCase = new CreateAdminSubscriptionOrderUseCase(
        userRepository,
        applicationRepository,
        documentRepository,
        planRepository,
        subscriptionRepository,
        paymentRepository,
        paymentGateway,
        entitlementService,
        undefined,
        clock
    );

    const verifyPaymentUseCase = new VerifyAdminSubscriptionPaymentUseCase(
        paymentRepository,
        paymentGateway,
        settlementHelper
    );

    const getMySubscriptionUseCase = new GetMyAdminSubscriptionUseCase(
        userRepository,
        subscriptionRepository,
        paymentRepository,
        applicationRepository,
        documentRepository,
        entitlementService,
        clock
    );

    const getPaymentsUseCase = new GetAdminSubscriptionPaymentsUseCase(
        userRepository,
        paymentRepository
    );

    const adminSocketInvalidator = {
        disconnectUser() {
            return undefined;
        },
        revokeAdminAccess(userId: string) {
            state.revokedAdminUserIds.push(userId);
        },
    };

    const switchActiveRoleUseCase = new SwitchActiveRoleUseCase(
        userRepository,
        adminSocketInvalidator,
        entitlementService
    );

    const handleWebhookUseCase = new HandlePaymentWebhookUseCase(
        { findById: async () => null } as never,
        { findByRazorpayOrderId: async () => null } as never,
        paymentGateway,
        {} as never,
        undefined,
        undefined,
        paymentRepository,
        settlementHelper
    );

    return {
        state,
        clock,
        setNow,
        userRepository,
        applicationRepository,
        documentRepository,
        planRepository,
        subscriptionRepository,
        paymentRepository,
        walletRepository,
        walletTransactionRepository,
        paymentGateway,
        entitlementService,
        settlementHelper,
        createOrderUseCase,
        verifyPaymentUseCase,
        getMySubscriptionUseCase,
        getPaymentsUseCase,
        switchActiveRoleUseCase,
        handleWebhookUseCase,
        adminSocketInvalidator,
    };
}

test("Domain rules: AdminSubscription creation, boundary expiry, remainingDays, and renewal window", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    const sub = AdminSubscription.createInitial({
        userId: oid(),
        applicationId: oid(),
        latestPaymentId: oid(),
        planSnapshot: {
            planId: oid(),
            code: "monthly",
            name: "Monthly Plan",
            pricePaise: 99900,
            durationDays: 30,
            currency: "INR",
        },
        startsAt: start,
    });

    assert.equal(sub.expiresAt.toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal(sub.isActive(new Date("2026-12-30T23:59:59.999Z")), true);
    assert.equal(sub.isExpired(sub.expiresAt), true);
    assert.equal(sub.getRemainingDays(new Date("2026-12-30T12:00:00Z")), 1);
    assert.equal(sub.getRemainingDays(sub.expiresAt), 0);

    const beforeExpiryWindow = sub.calculateRenewalWindow(new Date("2026-12-20T00:00:00Z"), 15);
    assert.equal(beforeExpiryWindow.baseTime.toISOString(), sub.expiresAt.toISOString());
    assert.equal(beforeExpiryWindow.newExpiresAt.toISOString(), "2027-01-15T00:00:00.000Z");

    const afterExpiryNow = new Date("2027-01-05T00:00:00Z");
    const afterExpiryWindow = sub.calculateRenewalWindow(afterExpiryNow, 30);
    assert.equal(afterExpiryWindow.baseTime.toISOString(), afterExpiryNow.toISOString());
    assert.equal(afterExpiryWindow.newExpiresAt.toISOString(), "2027-02-04T00:00:00.000Z");
});

test("Eligibility & Order Creation: blocks non-approved, unverified, expired, inactive-plan, and nonexistent plans", async () => {
    const h = createReposAndHarness();
    const plan = createPlan();
    h.state.plans.set(plan.id!, plan);

    const user = createMockUser();
    h.state.users.set(user.userId!, user);

    // 1. No application
    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: plan.id! }),
        { code: "ADMIN_APPLICATION_NOT_FOUND" }
    );

    // 2. Pending / rejected / withdrawn
    for (const status of ["pending", "rejected", "withdrawn"] as const) {
        const appId = oid();
        const docId = oid();
        const doc = createVerifiedDocument(user.userId!, appId, docId, true);
        h.state.documents.set(doc.id!, doc);
        const app = createApprovedApplication(user.userId!, doc.id!, h.clock(), status, appId);
        h.state.applications.clear();
        h.state.applications.set(app.id!, app);
        await assert.rejects(
            () => h.createOrderUseCase.execute(user.userId!, { planId: plan.id! }),
            { code: "ADMIN_APPLICATION_NOT_APPROVED" }
        );
    }

    // 3. Approved but expired (> 30 days ago)
    const oldAppId = oid();
    const doc = createVerifiedDocument(user.userId!, oldAppId);
    h.state.documents.set(doc.id!, doc);
    const oldApp = createApprovedApplication(
        user.userId!,
        doc.id!,
        new Date("2026-11-01T00:00:00Z"),
        "approved",
        oldAppId
    );
    h.state.applications.clear();
    h.state.applications.set(oldApp.id!, oldApp);
    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: plan.id! }),
        { code: "ADMIN_APPLICATION_APPROVAL_EXPIRED" }
    );

    // 4. Approved & timely, but identity doc not verified
    const validAppId = oid();
    const unverifiedDoc = createVerifiedDocument(user.userId!, validAppId, oid(), false);
    h.state.documents.set(unverifiedDoc.id!, unverifiedDoc);
    const validApp = createApprovedApplication(user.userId!, unverifiedDoc.id!, h.clock(), "approved", validAppId);
    h.state.applications.clear();
    h.state.applications.set(validApp.id!, validApp);
    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: plan.id! }),
        { code: "IDENTITY_VERIFICATION_INCOMPLETE" }
    );

    // 5. Verified doc, inactive / nonexistent plan
    const verifiedDoc = createVerifiedDocument(user.userId!, validAppId, unverifiedDoc.id!, true);
    h.state.documents.set(verifiedDoc.id!, verifiedDoc);
    const inactivePlan = createPlan({ code: "promo", isActive: false });
    h.state.plans.set(inactivePlan.id!, inactivePlan);
    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: inactivePlan.id! }),
        { code: "SUBSCRIPTION_PLAN_INACTIVE" }
    );
    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: oid() }),
        { code: "SUBSCRIPTION_PLAN_NOT_FOUND" }
    );
});

test("Backend pricing, order reuse, signature/amount/ownership validation, and atomic activation with Platform Revenue credit", async () => {
    const h = createReposAndHarness();
    const monthly = createPlan({ code: "monthly", name: "Monthly Plan", pricePaise: 99900, durationDays: 30 });
    h.state.plans.set(monthly.id!, monthly);

    const user = createMockUser({ roles: ["user", "mechanic"], activeRole: "user" });
    h.state.users.set(user.userId!, user);
    const appId = oid();
    const doc = createVerifiedDocument(user.userId!, appId);
    h.state.documents.set(doc.id!, doc);
    const app = createApprovedApplication(user.userId!, doc.id!, h.clock(), "approved", appId);
    h.state.applications.set(app.id!, app);

    // Order created strictly from DB plan price
    const order1 = await h.createOrderUseCase.execute(user.userId!, { planId: monthly.id! });
    assert.equal(order1.amountInPaise, 99900);
    assert.equal(order1.amount, 99900);
    assert.equal(order1.currency, "INR");
    assert.equal(order1.reusedExistingOrder, false);

    // Reuse active un-expired order for same plan
    const order1Reused = await h.createOrderUseCase.execute(user.userId!, { planId: monthly.id! });
    assert.equal(order1Reused.razorpayOrderId, order1.razorpayOrderId);
    assert.equal(order1Reused.reusedExistingOrder, true);

    // Wrong user IDOR blocked on verify
    const stranger = createMockUser();
    h.state.users.set(stranger.userId!, stranger);
    await assert.rejects(
        () =>
            h.verifyPaymentUseCase.execute(stranger.userId!, {
                razorpayOrderId: order1.razorpayOrderId,
                razorpayPaymentId: "pay_ok_1",
                razorpaySignature: `valid_sig_${order1.razorpayOrderId}_pay_ok_1`,
            }),
        { code: "SUBSCRIPTION_PAYMENT_FORBIDDEN" }
    );

    // Invalid signature blocked & no role granted
    await assert.rejects(
        () =>
            h.verifyPaymentUseCase.execute(user.userId!, {
                razorpayOrderId: order1.razorpayOrderId,
                razorpayPaymentId: "pay_ok_1",
                razorpaySignature: "bad_sig",
            }),
        { code: "INVALID_PAYMENT_SIGNATURE" }
    );
    assert.equal(h.state.users.get(user.userId!)?.roles.includes("admin"), false);

    // Amount mismatch from gateway blocked
    h.state.capturedGatewayPayments.set("pay_wrong_amt", {
        paymentId: "pay_wrong_amt",
        orderId: order1.razorpayOrderId,
        status: "captured",
        amount: 100,
        currency: "INR",
        captured: true,
    });
    await assert.rejects(
        () =>
            h.verifyPaymentUseCase.execute(user.userId!, {
                razorpayOrderId: order1.razorpayOrderId,
                razorpayPaymentId: "pay_wrong_amt",
                razorpaySignature: `valid_sig_${order1.razorpayOrderId}_pay_wrong_amt`,
            }),
        { code: "PAYMENT_AMOUNT_MISMATCH" }
    );

    // Authorized-not-captured payment rejected
    h.state.capturedGatewayPayments.set("pay_uncaptured", {
        paymentId: "pay_uncaptured",
        orderId: order1.razorpayOrderId,
        status: "authorized",
        amount: 99900,
        currency: "INR",
        captured: false,
    });
    await assert.rejects(
        () =>
            h.verifyPaymentUseCase.execute(user.userId!, {
                razorpayOrderId: order1.razorpayOrderId,
                razorpayPaymentId: "pay_uncaptured",
                razorpaySignature: `valid_sig_${order1.razorpayOrderId}_pay_uncaptured`,
            }),
        { code: "PAYMENT_NOT_CAPTURED" }
    );

    // Valid capture activates subscription, grants admin role without touching activeRole, and credits PLATFORM_REVENUE
    h.state.capturedGatewayPayments.set("pay_valid_1", {
        paymentId: "pay_valid_1",
        orderId: order1.razorpayOrderId,
        status: "captured",
        amount: 99900,
        currency: "INR",
        captured: true,
    });

    const verified = await h.verifyPaymentUseCase.execute(user.userId!, {
        razorpayOrderId: order1.razorpayOrderId,
        razorpayPaymentId: "pay_valid_1",
        razorpaySignature: `valid_sig_${order1.razorpayOrderId}_pay_valid_1`,
    });

    assert.equal(verified.alreadyProcessed, false);
    assert.equal(verified.status, "active");
    assert.deepEqual(verified.roles, ["user", "mechanic", "admin"]);
    assert.equal(verified.activeRole, "user");
    assert.equal(verified.canAccessAdmin, true);

    const platformWallet = h.state.wallets.get(SYSTEM_PLATFORM_REVENUE_OWNER_KEY);
    assert.ok(platformWallet);
    assert.equal(platformWallet.isWithdrawable, false);
    assert.equal(platformWallet.availableBalancePaise, 99900);
    assert.equal(h.state.walletTransactions.length, 1);
    assert.equal(h.state.walletTransactions[0]?.type, "ADMIN_SUBSCRIPTION_REVENUE_CREDITED");
    assert.equal(h.state.walletTransactions[0]?.referenceType, "admin_subscription_payment");

    // Super Admin modifies plan price/name afterwards -> existing subscription snapshot remains immutable!
    await h.planRepository.updateDetails(monthly.id!, { name: "Monthly Renamed", pricePaise: 199900 });
    const myStatus = await h.getMySubscriptionUseCase.execute(user.userId!);
    assert.equal(myStatus.subscription?.planName, "Monthly Plan");
    assert.equal(myStatus.subscription?.pricePaise, 99900);

    // Duplicate verification & webhook convergence -> zero duplicate subscription or double wallet credit
    const dupVerify = await h.verifyPaymentUseCase.execute(user.userId!, {
        razorpayOrderId: order1.razorpayOrderId,
        razorpayPaymentId: "pay_valid_1",
        razorpaySignature: `valid_sig_${order1.razorpayOrderId}_pay_valid_1`,
    });
    assert.equal(dupVerify.alreadyProcessed, true);

    const webhookResult = await h.handleWebhookUseCase.execute(
        Buffer.from("payload"),
        "valid_webhook_sig",
        {
            event: "payment.captured",
            payload: {
                payment: {
                    entity: {
                        id: "pay_valid_1",
                        order_id: order1.razorpayOrderId,
                        amount: 99900,
                        currency: "INR",
                        status: "captured",
                    },
                },
            },
        }
    );
    assert.equal(webhookResult.processed, true);
    assert.equal(h.state.wallets.get(SYSTEM_PLATFORM_REVENUE_OWNER_KEY)?.availableBalancePaise, 99900);
    assert.equal(h.state.walletTransactions.length, 1);
});

test("Concurrency convergence & transaction rollback integrity", async () => {
    const h = createReposAndHarness();
    const yearly = createPlan({ code: "yearly", name: "Yearly Plan", pricePaise: 999900, durationDays: 365 });
    h.state.plans.set(yearly.id!, yearly);

    const user = createMockUser();
    h.state.users.set(user.userId!, user);
    const appId = oid();
    const doc = createVerifiedDocument(user.userId!, appId);
    h.state.documents.set(doc.id!, doc);
    const app = createApprovedApplication(user.userId!, doc.id!, h.clock(), "approved", appId);
    h.state.applications.set(app.id!, app);

    const order = await h.createOrderUseCase.execute(user.userId!, { planId: yearly.id! });
    h.state.capturedGatewayPayments.set("pay_conc_1", {
        paymentId: "pay_conc_1",
        orderId: order.razorpayOrderId,
        status: "captured",
        amount: 999900,
        currency: "INR",
        captured: true,
    });

    // Simulate mid-transaction failure -> full rollback
    h.state.failTransactionMidway = true;
    await assert.rejects(
        () =>
            h.verifyPaymentUseCase.execute(user.userId!, {
                razorpayOrderId: order.razorpayOrderId,
                razorpayPaymentId: "pay_conc_1",
                razorpaySignature: `valid_sig_${order.razorpayOrderId}_pay_conc_1`,
            }),
        /SIMULATED_TX_FAILURE/
    );
    assert.equal(h.state.users.get(user.userId!)?.roles.includes("admin"), false);
    assert.equal(h.state.subscriptions.size, 0);
    assert.equal(h.state.walletTransactions.length, 0);

    // Recover transaction & converge concurrent verify + webhook
    h.state.failTransactionMidway = false;
    const [res1, res2] = await Promise.all([
        h.verifyPaymentUseCase.execute(user.userId!, {
            razorpayOrderId: order.razorpayOrderId,
            razorpayPaymentId: "pay_conc_1",
            razorpaySignature: `valid_sig_${order.razorpayOrderId}_pay_conc_1`,
        }),
        h.handleWebhookUseCase.execute(
            Buffer.from("payload"),
            "valid_webhook_sig",
            {
                event: "order.paid",
                payload: {
                    payment: {
                        entity: {
                            id: "pay_conc_1",
                            order_id: order.razorpayOrderId,
                            amount: 999900,
                            currency: "INR",
                            status: "captured",
                        },
                    },
                },
            }
        ),
    ]);

    assert.equal(res1.status, "active");
    assert.equal(res2.processed, true);
    assert.equal(h.state.subscriptions.size, 1);
    assert.equal(h.state.wallets.get(SYSTEM_PLATFORM_REVENUE_OWNER_KEY)?.availableBalancePaise, 999900);
});

test("Late webhook capture after checkout expiry marks requires_reconciliation without granting Admin role and blocks new orders", async () => {
    const h = createReposAndHarness();
    const monthly = createPlan();
    h.state.plans.set(monthly.id!, monthly);

    const user = createMockUser();
    h.state.users.set(user.userId!, user);
    const appId = oid();
    const doc = createVerifiedDocument(user.userId!, appId);
    h.state.documents.set(doc.id!, doc);
    const app = createApprovedApplication(user.userId!, doc.id!, h.clock(), "approved", appId);
    h.state.applications.set(app.id!, app);

    const order = await h.createOrderUseCase.execute(user.userId!, { planId: monthly.id! });

    // Advance clock 20 minutes past 15-minute checkout TTL
    h.setNow(new Date("2026-12-10T10:20:00Z"));
    h.state.capturedGatewayPayments.set("pay_late_1", {
        paymentId: "pay_late_1",
        orderId: order.razorpayOrderId,
        status: "captured",
        amount: 99900,
        currency: "INR",
        captured: true,
    });

    const webhookAck = await h.handleWebhookUseCase.execute(
        Buffer.from("late"),
        "valid_webhook_sig",
        {
            event: "payment.captured",
            payload: {
                payment: {
                    entity: {
                        id: "pay_late_1",
                        order_id: order.razorpayOrderId,
                        amount: 99900,
                        currency: "INR",
                        status: "captured",
                    },
                },
            },
        }
    );

    assert.equal(webhookAck.received, true);
    assert.equal(webhookAck.processed, false);
    assert.equal(h.state.payments.get(order.paymentId)?.status, "requires_reconciliation");
    assert.equal(h.state.users.get(user.userId!)?.roles.includes("admin"), false);
    assert.equal(h.state.subscriptions.size, 0);
    assert.equal(h.state.walletTransactions.length, 0);

    await assert.rejects(
        () => h.createOrderUseCase.execute(user.userId!, { planId: monthly.id! }),
        { code: "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED" }
    );
});

test("Entitlement, grandfathering, suspension, expiry, role-switching, shared routes, Socket.IO & HTTP CSRF roundtrip", async () => {
    const h = createReposAndHarness(new Date("2026-12-10T10:00:00Z"));
    const monthly = createPlan({ durationDays: 30 });
    h.state.plans.set(monthly.id!, monthly);

    const grandfatheredAdmin = createMockUser({
        roles: ["user", "admin"],
        activeRole: "admin",
        isGrandfatheredAdmin: true,
        adminGrandfatheredAt: new Date("2026-11-01T00:00:00Z"),
    });
    const unGrandfatheredLegacy = createMockUser({
        roles: ["user", "admin"],
        activeRole: "admin",
        isGrandfatheredAdmin: false,
    });
    const superAdmin = createMockUser({
        roles: ["superadmin"],
        activeRole: "superadmin",
    });
    const applicant = createMockUser({ roles: ["user"], activeRole: "user" });
    h.state.users.set(grandfatheredAdmin.userId!, grandfatheredAdmin);
    h.state.users.set(unGrandfatheredLegacy.userId!, unGrandfatheredLegacy);
    h.state.users.set(superAdmin.userId!, superAdmin);
    h.state.users.set(applicant.userId!, applicant);

    const docId = oid();
    const appId = oid();
    const doc = createVerifiedDocument(applicant.userId!, appId, docId);
    h.state.documents.set(doc.id!, doc);
    const app = createApprovedApplication(applicant.userId!, doc.id!, h.clock(), "approved", appId);
    h.state.applications.set(app.id!, app);

    const jwtSecret = "test_jwt_secret_12345678901234567890";
    const csrfSecret = "test_csrf_secret_12345678901234567890";
    const tokenService: ITokenService = {
        generateAccessToken: (p: TokenPayload) => jwt.sign(p, jwtSecret, { expiresIn: "15m" }),
        generateRefreshToken: (p: RefreshTokenPayload) => jwt.sign(p, jwtSecret, { expiresIn: "7d" }),
        verifyAccessToken: (t: string) => jwt.verify(t, jwtSecret) as TokenPayload,
        verifyRefreshToken: (t: string) => jwt.verify(t, jwtSecret) as RefreshTokenPayload,
    };
    const allowedOrigins = new Set(["http://localhost:5173"]);
    const csrfSessionResolver = new CsrfSessionContextResolver(tokenService);
    const csrfTokenService = new HmacCsrfTokenService(csrfSecret, 3600);
    const cookieService = new CookieService();
    const csrfController = new CsrfController(
        csrfTokenService,
        csrfSessionResolver,
        cookieService,
        allowedOrigins,
        3600 * 1000,
        false
    );
    const subscriptionController = new AdminSubscriptionController(
        h.getMySubscriptionUseCase,
        h.getPaymentsUseCase,
        h.createOrderUseCase,
        h.verifyPaymentUseCase
    );
    const webhookController = new RazorpayWebhookController(h.handleWebhookUseCase);

    const expressApp = express();
    expressApp.use(
        express.json({
            verify: (req, _res, buf) => {
                (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
            },
        })
    );
    expressApp.use(cookieParser());
    expressApp.use(
        cors({
            origin: ["http://localhost:5173"],
            credentials: true,
        })
    );
    expressApp.use(
        originValidationMiddleware(allowedOrigins)
    );
    expressApp.post("/api/bookings/webhook/razorpay", asyncHandler(webhookController.handle));
    expressApp.get("/api/auth/csrf-token", csrfController.issueToken);
    expressApp.use(
        csrfProtectionMiddleware(csrfTokenService, csrfSessionResolver)
    );
    expressApp.use(
        "/api/admin-subscriptions",
        (() => {
            const router = express.Router();
            router.get("/me", authMiddleware(tokenService, h.userRepository), asyncHandler(subscriptionController.getMySubscription));
            router.post(
                "/payment-order",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user"),
                asyncHandler(subscriptionController.createPaymentOrder)
            );
            router.post(
                "/verify-payment",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user"),
                asyncHandler(subscriptionController.verifyPayment)
            );
            return router;
        })()
    );
    expressApp.use(
        "/api/admin",
        (() => {
            const router = express.Router();
            router.get(
                "/mechanic-categories",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user", "mechanic", "admin", "superadmin"),
                (_req, res) => {
                    res.json({ success: true, categories: [] });
                }
            );
            router.get(
                "/dashboard-data",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("admin", "superadmin"),
                adminEntitlementMiddleware(h.entitlementService, h.adminSocketInvalidator),
                (_req, res) => {
                    res.json({ success: true, ok: true });
                }
            );
            return router;
        })()
    );
    expressApp.use(errorHandlingMiddleware);

    const server = http.createServer(expressApp);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        const makeCookie = (u: User) =>
            `${ACCESS_TOKEN_COOKIE_NAME}=${tokenService.generateAccessToken({
                userId: u.userId!,
                email: u.email,
                roles: u.roles,
                activeRole: u.activeRole,
                sid: `sid_${u.userId!}`,
            })}`;

        const fetchCsrf = async (cookie: string) => {
            const res = await fetch(`${baseUrl}/api/auth/csrf-token`, {
                headers: { origin: "http://localhost:5173", cookie },
            });
            const body = (await res.json()) as { csrfToken: string };
            return body.csrfToken;
        };

        const applicantCookie = makeCookie(applicant);
        const noCsrfRes = await fetch(`${baseUrl}/api/admin-subscriptions/payment-order`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: applicantCookie,
            },
            body: JSON.stringify({ planId: monthly.id! }),
        });
        assert.equal(noCsrfRes.status, 403);

        const csrfToken = await fetchCsrf(applicantCookie);
        const createRes = await fetch(`${baseUrl}/api/admin-subscriptions/payment-order`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: applicantCookie,
                "x-csrf-token": csrfToken,
            },
            body: JSON.stringify({ planId: monthly.id! }),
        });
        assert.equal(createRes.status, 201);
        const createdOrder = ((await createRes.json()) as { data: { razorpayOrderId: string } }).data;

        h.state.capturedGatewayPayments.set("pay_http_1", {
            paymentId: "pay_http_1",
            orderId: createdOrder.razorpayOrderId,
            status: "captured",
            amount: 99900,
            currency: "INR",
            captured: true,
        });

        const webhookHttpRes = await fetch(`${baseUrl}/api/bookings/webhook/razorpay`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-razorpay-signature": "valid_webhook_sig",
            },
            body: JSON.stringify({
                event: "payment.captured",
                payload: {
                    payment: {
                        entity: {
                            id: "pay_http_1",
                            order_id: createdOrder.razorpayOrderId,
                            amount: 99900,
                            currency: "INR",
                            status: "captured",
                        },
                    },
                },
            }),
        });
        assert.equal(webhookHttpRes.status, 200);

        const switchedAdmin = await h.switchActiveRoleUseCase.execute(applicant.userId!, {
            activeRole: "admin",
        });
        assert.equal(switchedAdmin.activeRole, "admin");

        const applicantAdminCookie = makeCookie(h.state.users.get(applicant.userId!)!);
        const activeAdminDash = await fetch(`${baseUrl}/api/admin/dashboard-data`, {
            headers: { origin: "http://localhost:5173", cookie: applicantAdminCookie },
        });
        assert.equal(activeAdminDash.status, 200);

        assert.equal(
            (
                await fetch(`${baseUrl}/api/admin/dashboard-data`, {
                    headers: { origin: "http://localhost:5173", cookie: makeCookie(grandfatheredAdmin) },
                })
            ).status,
            200
        );
        assert.equal(
            (
                await fetch(`${baseUrl}/api/admin/dashboard-data`, {
                    headers: { origin: "http://localhost:5173", cookie: makeCookie(unGrandfatheredLegacy) },
                })
            ).status,
            403
        );
        assert.equal(
            (
                await fetch(`${baseUrl}/api/admin/dashboard-data`, {
                    headers: { origin: "http://localhost:5173", cookie: makeCookie(superAdmin) },
                })
            ).status,
            200
        );

        // Fast-forward clock past 30-day expiry -> Admin access blocked & Socket.IO rejected!
        h.setNow(new Date("2027-01-10T00:00:00Z"));
        const expiredDash = await fetch(`${baseUrl}/api/admin/dashboard-data`, {
            headers: { origin: "http://localhost:5173", cookie: applicantAdminCookie },
        });
        assert.equal(expiredDash.status, 403);
        const expiredBody = (await expiredDash.json()) as { code: string };
        assert.equal(expiredBody.code, "ADMIN_SUBSCRIPTION_EXPIRED");
        assert.ok(h.state.revokedAdminUserIds.includes(applicant.userId!));

        const socketMid = socketAuthMiddleware(tokenService, h.userRepository, h.entitlementService);
        let socketErr: Error | undefined;
        await socketMid(
            {
                handshake: { headers: { cookie: applicantAdminCookie } },
                data: {},
            } as never,
            (err) => {
                socketErr = err;
            }
        );
        assert.match(socketErr?.message ?? "", /expired/i);

        const handler = new AdminTrackingSocketHandler(
            {} as never,
            h.userRepository,
            {} as never,
            h.entitlementService
        );
        const registeredHandlers = new Map<string, (data: { requestId?: string }) => Promise<void>>();
        const emittedErrors: unknown[] = [];
        const leftRooms: string[] = [];
        let disconnected = false;
        handler.register({
            data: { userId: applicant.userId!, activeRole: "admin", roles: ["user", "admin"] },
            rooms: new Set(["admin:monitoring", "emergency-tracking:old"]),
            async leave(room: string) {
                leftRooms.push(room);
            },
            disconnect(close?: boolean) {
                if (close) disconnected = true;
            },
            on(evt: string, fn: (data: { requestId?: string }) => Promise<void>) {
                registeredHandlers.set(evt, fn);
            },
            emit(evt: string, payload: unknown) {
                if (evt === "admin_emergency_tracking_error") emittedErrors.push(payload);
            },
        } as never);
        await registeredHandlers.get("join_admin_emergency_tracking")!({ requestId: oid() });
        assert.equal(emittedErrors.length, 1);
        assert.equal(disconnected, true);
        assert.ok(leftRooms.includes("admin:monitoring"));

        // Suspended grandfathered admin is blocked from admin access while preserving User portal
        grandfatheredAdmin.adminSuspended = true;
        await assert.rejects(
            () => h.entitlementService.assertAdminEntitlement(grandfatheredAdmin.userId!),
            { code: "ADMIN_ACCESS_SUSPENDED" }
        );
        const suspendedStatus = await h.getMySubscriptionUseCase.execute(grandfatheredAdmin.userId!);
        assert.equal(suspendedStatus.status, "suspended");
        assert.equal(suspendedStatus.canAccessAdmin, false);

        await h.switchActiveRoleUseCase.execute(applicant.userId!, { activeRole: "user" });
        await assert.rejects(
            () => h.switchActiveRoleUseCase.execute(applicant.userId!, { activeRole: "admin" }),
            { code: "ADMIN_SUBSCRIPTION_EXPIRED" }
        );
        const userCookieAfterSwitch = makeCookie(h.state.users.get(applicant.userId!)!);
        const catRes = await fetch(`${baseUrl}/api/admin/mechanic-categories`, {
            headers: { origin: "http://localhost:5173", cookie: userCookieAfterSwitch },
        });
        assert.equal(catRes.status, 200);
        const meAfterExpiry = await fetch(`${baseUrl}/api/admin-subscriptions/me`, {
            headers: { origin: "http://localhost:5173", cookie: userCookieAfterSwitch },
        });
        assert.equal(meAfterExpiry.status, 200);
        const meJson = (await meAfterExpiry.json()) as { data: { status: string; canAccessAdmin: boolean } };
        assert.equal(meJson.data.status, "expired");
        assert.equal(meJson.data.canAccessAdmin, false);
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
});
