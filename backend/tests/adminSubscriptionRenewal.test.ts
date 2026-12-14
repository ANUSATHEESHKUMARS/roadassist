import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";

import { User, type UserRole } from "../src/domain/User/entities/User.js";
import { Wallet } from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { AdminApplication } from "../src/domain/adminApplication/AdminApplication.ts";
import { AdminIdentityDocument } from "../src/domain/adminApplication/AdminIdentityDocument.ts";
import { calculateApprovalExpiresAt } from "../src/domain/adminApplication/AdminApplicationStatus.ts";
import { AdminSubscription } from "../src/domain/adminSubscription/AdminSubscription.ts";
import { AdminSubscriptionPayment } from "../src/domain/adminSubscription/AdminSubscriptionPayment.ts";
import { AdminSubscriptionPlan } from "../src/domain/adminSubscription/AdminSubscriptionPlan.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../src/application/constants/walletConfig.js";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type {
    AdminApplicationStatsCounts,
    ApprovePendingApplicationParams,
    IAdminApplicationRepository,
    PaginatedAdminApplicationsResult,
    RejectPendingApplicationParams,
} from "../src/domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../src/domain/repositories/IAdminIdentityDocumentRepository.ts";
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
import type { ISuperAdminRepository } from "../src/domain/repositories/superadmin/ISuperAdminRepository.js";
import type { IWalletRepository } from "../src/domain/repositories/IWalletRepository.js";
import type {
    IWalletEarningsSummaryRepository,
    IWalletTransactionRepository,
    SubscriptionRevenueSummary,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IMechanicLocationStore } from "../src/application/interfaces/mechanic/IMechanicLocationStore.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import type {
    CreateOrderInput,
    CreateOrderResult,
    FetchPaymentResult,
    IPaymentGateway,
    VerifySignatureInput,
} from "../src/application/contracts/IPaymentGateway.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type { TokenPayload } from "../src/application/types/TokenPayload.js";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.js";
import { AdminSubscriptionEntitlementService } from "../src/application/services/AdminSubscriptionEntitlementService.ts";
import { AdminSubscriptionSettlementHelper } from "../src/application/services/AdminSubscriptionSettlementHelper.ts";
import { CreateAdminSubscriptionRenewalOrderUseCase } from "../src/application/useCase/adminSubscription/CreateAdminSubscriptionRenewalOrderUseCase.ts";
import { CreateAdminSubscriptionOrderUseCase } from "../src/application/useCase/adminSubscription/CreateAdminSubscriptionOrderUseCase.ts";
import { VerifyAdminSubscriptionPaymentUseCase } from "../src/application/useCase/adminSubscription/VerifyAdminSubscriptionPaymentUseCase.ts";
import { RecoverAdminSubscriptionPaymentUseCase } from "../src/application/useCase/adminSubscription/RecoverAdminSubscriptionPaymentUseCase.ts";
import { GetMyAdminSubscriptionUseCase } from "../src/application/useCase/adminSubscription/GetMyAdminSubscriptionUseCase.ts";
import { GetAdminSubscriptionPaymentsUseCase } from "../src/application/useCase/adminSubscription/GetAdminSubscriptionPaymentsUseCase.ts";
import { HandlePaymentWebhookUseCase } from "../src/application/useCase/booking/HandlePaymentWebhookUseCase.js";
import { GetSuperAdminSubscriptionStatsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminSubscriptionStatsUseCase.ts";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import {
    ADMIN_MONITORING_ROOM,
    SocketAdminJobMonitorNotifier,
    buildAdminSocketRoom,
    buildUserSocketRoom,
} from "../src/infrastructure/services/SocketAdminJobMonitorNotifier.ts";
import { AdminSubscriptionController } from "../src/presentation/controllers/adminSubscription/AdminSubscriptionController.ts";
import { RazorpayWebhookController } from "../src/presentation/controllers/Booking/RazorpayWebhookController.js";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.ts";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.ts";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { socketAuthMiddleware } from "../src/presentation/middlewares/SocketAuthMiddleware.js";
import { AdminTrackingSocketHandler } from "../src/presentation/socket/AdminTrackingSocketHandler.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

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
        overrides.fullName ?? "Admin Applicant",
        overrides.email ?? "admin-renewal@roadassist.test",
        "9876543210",
        "hashed",
        overrides.roles ? [...overrides.roles] : ["user", "admin"],
        overrides.userId ?? oid(),
        undefined,
        "LOCAL",
        overrides.status ?? "active",
        overrides.activeRole ?? "admin",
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
    applicationId: string = oid()
): AdminApplication {
    return new AdminApplication({
        id: applicationId,
        userId,
        applicantFullName: "Admin Applicant",
        applicantEmail: "admin-renewal@roadassist.test",
        applicantPhoneNumber: "9876543210",
        address: "MG Road, Kochi, Kerala",
        occupation: "Fleet Operations Manager",
        motivation: "Managing regional roadside operations responsibly across active shifts.",
        identityDocumentId: documentId,
        identityDocumentType: "driving_license",
        termsAccepted: true,
        termsAcceptedAt: reviewedAt,
        termsVersion: "v1.0",
        status: "approved",
        reviewedAt,
        reviewedBy: oid(),
        approvalExpiresAt: calculateApprovalExpiresAt(reviewedAt),
        createdAt: reviewedAt,
        updatedAt: reviewedAt,
    });
}

function createVerifiedDocument(
    userId: string,
    attachedApplicationId: string,
    id: string = oid()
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
        identityVerificationStatus: "verified",
        identityVerifiedAt: new Date("2026-12-01T10:00:00Z"),
        identityVerifiedBy: oid(),
        uploadedAt: new Date("2026-12-01T09:00:00Z"),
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
        createdAt: new Date("2026-11-20T00:00:00Z"),
        updatedAt: new Date("2026-11-20T00:00:00Z"),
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
    gatewayPaymentsById: Map<string, FetchPaymentResult>;
    orderPaymentsByOrderId: Map<string, FetchPaymentResult[]>;
    createdOrdersCounter: number;
    simulateConcurrentExtendConflict: boolean;
    failAfterExtendValidity: boolean;
    revokedAdminUserIds: string[];
}

function createHarness(initialClock = new Date("2026-12-20T10:00:00Z")) {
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
        gatewayPaymentsById: new Map(),
        orderPaymentsByOrderId: new Map(),
        createdOrdersCounter: 0,
        simulateConcurrentExtendConflict: false,
        failAfterExtendValidity: false,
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
            const u = createMockUser({ fullName: data.fullName, email: data.email, roles: ["user"], activeRole: "user" });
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
        async findLatestRejectedByUserId() {
            return null;
        },
        async findHistoryByUserId(userId): Promise<PaginatedAdminApplicationsResult> {
            const items = [...state.applications.values()].filter((a) => a.userId === userId);
            return { applications: items, total: items.length };
        },
        async withdrawPendingByOwner() {
            return null;
        },
        async listApplicationsForReview(): Promise<PaginatedAdminApplicationsResult> {
            return { applications: [], total: 0 };
        },
        async getApplicationStats(): Promise<AdminApplicationStatsCounts> {
            return { total: 0, pending: 0, approved: 0, rejected: 0, withdrawn: 0, expired: 0 };
        },
        async approvePending() {
            return null;
        },
        async rejectPending() {
            return null;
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
        async attachToApplication() {
            return null;
        },
        async updateUploadState() {
            return null;
        },
        async countRecentUploadsByUser() {
            return 0;
        },
        async recordScanResult() {
            return null;
        },
        async markIdentityVerified() {
            return null;
        },
        async resetForRescan() {
            return null;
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
            if (
                !existing ||
                state.simulateConcurrentExtendConflict ||
                existing.expiresAt.getTime() !== params.expectedExpiresAt.getTime()
            ) {
                return null;
            }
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
            if (state.failAfterExtendValidity) {
                throw new Error("SIMULATED_FAILURE_AFTER_EXTEND_VALIDITY");
            }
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
        async findActiveCheckoutByUserAndPlan(userId, planId, nowTime, purchaseType) {
            return (
                [...state.payments.values()].find(
                    (p) =>
                        p.userId === userId &&
                        p.planId === planId &&
                        p.status === "created" &&
                        p.checkoutExpiresAt.getTime() > nowTime.getTime() &&
                        (!purchaseType || p.purchaseType === purchaseType)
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
            if (!existing || existing.status === "captured" || existing.status === "refunded") {
                return null;
            }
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
        async countReconciliationRequired() {
            return [...state.payments.values()].filter((p) => p.status === "requires_reconciliation").length;
        },
        async countSuccessfulPayments() {
            return [...state.payments.values()].filter((p) => p.status === "captured").length;
        },
        async markRefundedState(params: { paymentId: string; note: string }) {
            const existing = state.payments.get(params.paymentId);
            if (
                !existing ||
                (existing.status !== "captured" && existing.status !== "requires_reconciliation")
            ) {
                return null;
            }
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
                ...(existing.razorpayPaymentId !== undefined
                    ? { razorpayPaymentId: existing.razorpayPaymentId }
                    : {}),
                ...(existing.razorpaySignature !== undefined
                    ? { razorpaySignature: existing.razorpaySignature }
                    : {}),
                status: "refunded",
                idempotencyKey: existing.idempotencyKey,
                checkoutExpiresAt: existing.checkoutExpiresAt,
                failureReason: params.note,
                ...(existing.paidAt !== undefined ? { paidAt: existing.paidAt } : {}),
                processedAt: existing.processedAt ?? clock(),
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
            if (!w) throw new Error(`Wallet ${walletId} not found`);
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
            return "rzp_test_key_renewal";
        },
        async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
            state.createdOrdersCounter += 1;
            const orderId = `order_renew_${state.createdOrdersCounter}`;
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
            const found = state.gatewayPaymentsById.get(paymentId);
            if (!found) {
                throw new Error("GATEWAY_PAYMENT_NOT_FOUND");
            }
            return found;
        },
        async fetchOrderPayments(orderId: string): Promise<FetchPaymentResult[]> {
            return state.orderPaymentsByOrderId.get(orderId) ?? [];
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

    const createRenewalOrderUseCase = new CreateAdminSubscriptionRenewalOrderUseCase(
        userRepository,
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

    const recoverPaymentUseCase = new RecoverAdminSubscriptionPaymentUseCase(
        paymentRepository,
        paymentGateway,
        settlementHelper,
        clock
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

    const handleWebhookUseCase = new HandlePaymentWebhookUseCase(
        { findById: async () => null } as never,
        {
            findByRazorpayOrderId: async () => null,
            findByRazorpayPaymentId: async () => null,
        } as never,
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
        createRenewalOrderUseCase,
        verifyPaymentUseCase,
        recoverPaymentUseCase,
        getMySubscriptionUseCase,
        getPaymentsUseCase,
        handleWebhookUseCase,
        adminSocketInvalidator,
    };
}

function seedPaidAdminWithSubscription(
    h: ReturnType<typeof createHarness>,
    options: {
        startsAt?: Date;
        durationDays?: number;
        activeRole?: UserRole;
        isGrandfatheredAdmin?: boolean;
        adminSuspended?: boolean;
        status?: "active" | "blocked";
        roles?: UserRole[];
        createSubRecord?: boolean;
    } = {}
) {
    const admin = createMockUser({
        activeRole: options.activeRole ?? "admin",
        roles: options.roles ?? ["user", "admin"],
        isGrandfatheredAdmin: options.isGrandfatheredAdmin ?? false,
        adminSuspended: options.adminSuspended ?? false,
        status: options.status ?? "active",
    });
    h.state.users.set(admin.userId!, admin);

    const docId = oid();
    const appId = oid();
    const doc = createVerifiedDocument(admin.userId!, appId, docId);
    h.state.documents.set(doc.id!, doc);
    const app = createApprovedApplication(admin.userId!, doc.id!, h.clock(), appId);
    h.state.applications.set(app.id!, app);

    const monthlyPlan = createPlan({
        code: "monthly",
        name: "Monthly Global Admin",
        pricePaise: 99900,
        durationDays: 30,
    });
    const yearlyPlan = createPlan({
        code: "yearly",
        name: "Yearly Global Admin",
        pricePaise: 999900,
        durationDays: 365,
    });
    const customQuarterly = createPlan({
        code: "quarterly",
        name: "Quarterly Global Admin",
        pricePaise: 249900,
        durationDays: 90,
    });
    const inactivePlan = createPlan({
        code: "legacy-off",
        name: "Disabled Plan",
        pricePaise: 50000,
        durationDays: 15,
        isActive: false,
    });
    h.state.plans.set(monthlyPlan.id!, monthlyPlan);
    h.state.plans.set(yearlyPlan.id!, yearlyPlan);
    h.state.plans.set(customQuarterly.id!, customQuarterly);
    h.state.plans.set(inactivePlan.id!, inactivePlan);

    const startsAt = options.startsAt ?? new Date("2026-12-01T10:00:00Z");
    const durationDays = options.durationDays ?? 30;
    const initialPaymentId = oid();
    const monthlySnapshot = {
        planId: monthlyPlan.id!,
        code: monthlyPlan.code,
        name: monthlyPlan.name,
        pricePaise: monthlyPlan.pricePaise,
        durationDays: monthlyPlan.durationDays,
        currency: monthlyPlan.currency,
    };

    let sub: AdminSubscription | undefined;
    if (options.createSubRecord !== false) {
        const subId = oid();
        const baseSub = AdminSubscription.createInitial({
            userId: admin.userId!,
            applicationId: app.id!,
            latestPaymentId: initialPaymentId,
            planSnapshot: {
                planId: monthlyPlan.id!,
                code: monthlyPlan.code,
                name: monthlyPlan.name,
                pricePaise: monthlyPlan.pricePaise,
                durationDays,
                currency: monthlyPlan.currency,
            },
            startsAt,
        });
        sub = new AdminSubscription({
            id: subId,
            userId: baseSub.userId,
            applicationId: baseSub.applicationId,
            planId: baseSub.planId,
            planSnapshot: baseSub.planSnapshot,
            startsAt: baseSub.startsAt,
            expiresAt: baseSub.expiresAt,
            ...(baseSub.latestPaymentId !== undefined
                ? { latestPaymentId: baseSub.latestPaymentId }
                : {}),
            createdAt: startsAt,
            updatedAt: startsAt,
        });
        h.state.subscriptions.set(sub.id!, sub);
    }

    const initialPayment = new AdminSubscriptionPayment({
        id: initialPaymentId,
        userId: admin.userId!,
        applicationId: app.id!,
        ...(sub?.id ? { subscriptionId: sub.id } : {}),
        planId: monthlyPlan.id!,
        planSnapshot: monthlySnapshot,
        purchaseType: "initial",
        amountInPaise: monthlyPlan.pricePaise,
        currency: monthlyPlan.currency,
        razorpayOrderId: `order_init_${oid()}`,
        razorpayPaymentId: `pay_init_${oid()}`,
        status: "captured",
        idempotencyKey: `init_${oid()}`,
        checkoutExpiresAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
        paidAt: startsAt,
        processedAt: startsAt,
    });
    h.state.payments.set(initialPayment.id!, initialPayment);

    return {
        admin,
        sub,
        initialPayment,
        monthlyPlan,
        yearlyPlan,
        customQuarterly,
        inactivePlan,
    };
}

test("Renewal eligibility blocks suspended, blocked, grandfathered, non-admin, mechanic activeRole, and missing subscription", async () => {
    const h = createHarness(new Date("2026-12-20T10:00:00Z"));
    const suspended = seedPaidAdminWithSubscription(h, { adminSuspended: true });
    const blocked = seedPaidAdminWithSubscription(h, { status: "blocked" });
    const grandfathered = seedPaidAdminWithSubscription(h, { isGrandfatheredAdmin: true, createSubRecord: false });
    const normalUser = seedPaidAdminWithSubscription(h, { roles: ["user"], activeRole: "user", createSubRecord: false });
    const mechanicRole = seedPaidAdminWithSubscription(h, { roles: ["user", "mechanic", "admin"], activeRole: "mechanic" });
    const missingSub = seedPaidAdminWithSubscription(h, { createSubRecord: false });

    const rSuspended = h.entitlementService.evaluateRenewalEligibility({
        user: suspended.admin,
        subscription: suspended.sub ?? null,
    });
    assert.equal(rSuspended.eligible, false);
    assert.equal(rSuspended.reasonCode, "ADMIN_ACCESS_SUSPENDED");

    const rBlocked = h.entitlementService.evaluateRenewalEligibility({
        user: blocked.admin,
        subscription: blocked.sub ?? null,
    });
    assert.equal(rBlocked.eligible, false);
    assert.equal(rBlocked.reasonCode, "ACCOUNT_BLOCKED");

    const rGrand = h.entitlementService.evaluateRenewalEligibility({
        user: grandfathered.admin,
        subscription: null,
    });
    assert.equal(rGrand.eligible, false);
    assert.equal(rGrand.reasonCode, "GRANDFATHERED_ADMIN_EXEMPT");

    const rNormal = h.entitlementService.evaluateRenewalEligibility({
        user: normalUser.admin,
        subscription: null,
    });
    assert.equal(rNormal.eligible, false);
    assert.equal(rNormal.reasonCode, "ADMIN_ROLE_REQUIRED");

    const rMechanic = h.entitlementService.evaluateRenewalEligibility({
        user: mechanicRole.admin,
        subscription: mechanicRole.sub ?? null,
    });
    assert.equal(rMechanic.eligible, false);
    assert.equal(rMechanic.reasonCode, "INVALID_ACTIVE_ROLE");

    const rMissingSub = h.entitlementService.evaluateRenewalEligibility({
        user: missingSub.admin,
        subscription: null,
    });
    assert.equal(rMissingSub.eligible, false);
    assert.equal(rMissingSub.reasonCode, "ADMIN_SUBSCRIPTION_REQUIRED");

    await assert.rejects(
        () =>
            h.createRenewalOrderUseCase.execute(suspended.admin.userId!, {
                planId: suspended.monthlyPlan.id!,
            }),
        ForbiddenError
    );
    await assert.rejects(
        () =>
            h.createRenewalOrderUseCase.execute(grandfathered.admin.userId!, {
                planId: grandfathered.monthlyPlan.id!,
            }),
        ConflictError
    );
    await assert.rejects(
        () =>
            h.createRenewalOrderUseCase.execute(normalUser.admin.userId!, {
                planId: normalUser.monthlyPlan.id!,
            }),
        ConflictError
    );

    // Pending requires_reconciliation payment blocks new renewal checkout
    const pendingReconSeed = seedPaidAdminWithSubscription(h);
    const reconPayment = await h.createRenewalOrderUseCase.execute(pendingReconSeed.admin.userId!, {
        planId: pendingReconSeed.monthlyPlan.id!,
    });
    await h.paymentRepository.markNonActivatedState({
        paymentId: reconPayment.paymentId,
        targetStatus: "requires_reconciliation",
        failureReason: "Unresolved capture mismatch",
    });
    await assert.rejects(
        () =>
            h.createRenewalOrderUseCase.execute(pendingReconSeed.admin.userId!, {
                planId: pendingReconSeed.yearlyPlan.id!,
            }),
        ConflictError
    );
});

test("Early renewal preserves remaining days, allows plan switching while keeping old snapshots, credits wallet once, and works from user or admin activeRole", async () => {
    const startsAt = new Date("2026-12-01T10:00:00Z"); // expires 2026-12-31T10:00:00Z
    const now = new Date("2026-12-20T10:00:00Z"); // 11 days remaining
    const h = createHarness(now);
    const { admin, sub, initialPayment, yearlyPlan, inactivePlan } = seedPaidAdminWithSubscription(h, {
        startsAt,
        durationDays: 30,
        activeRole: "user", // User Portal active role must still allow renewal
    });

    const summary = await h.getMySubscriptionUseCase.execute(admin.userId!);
    assert.equal(summary.eligibility.canRenew, true);
    assert.equal(summary.status, "active");

    await assert.rejects(
        () => h.createRenewalOrderUseCase.execute(admin.userId!, { planId: inactivePlan.id! }),
        ConflictError
    );

    const order1 = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: yearlyPlan.id!,
    });
    assert.equal(order1.reusedExistingOrder, false);
    assert.equal(order1.amountInPaise, 999900);

    // Same plan & unexpired renewal checkout reuses existing order
    const reused = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: yearlyPlan.id!,
    });
    assert.equal(reused.reusedExistingOrder, true);
    assert.equal(reused.razorpayOrderId, order1.razorpayOrderId);

    // Updating plan price expires stale checkout and creates a fresh Razorpay order
    await h.planRepository.updateDetails(yearlyPlan.id!, { pricePaise: 1099900 });
    const order2 = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: yearlyPlan.id!,
    });
    assert.equal(order2.reusedExistingOrder, false);
    assert.notEqual(order2.razorpayOrderId, order1.razorpayOrderId);
    assert.equal((await h.paymentRepository.findById(order1.paymentId))?.status, "expired");

    h.state.gatewayPaymentsById.set("pay_renew_early_1", {
        paymentId: "pay_renew_early_1",
        orderId: order2.razorpayOrderId,
        status: "captured",
        amount: 1099900,
        currency: "INR",
        captured: true,
    });

    const verifyRes = await h.verifyPaymentUseCase.execute(admin.userId!, {
        razorpayOrderId: order2.razorpayOrderId,
        razorpayPaymentId: "pay_renew_early_1",
        razorpaySignature: `valid_sig_${order2.razorpayOrderId}_pay_renew_early_1`,
    });
    assert.equal(verifyRes.alreadyProcessed, false);
    assert.equal(verifyRes.payment.purchaseType, "renewal");
    assert.equal(verifyRes.payment.status, "captured");

    // Early renewal must add 365 days on TOP of existing expiresAt (2026-12-31T10:00:00Z -> 2027-12-31T10:00:00Z)
    const updatedSub = await h.subscriptionRepository.findById(sub!.id!);
    const expectedExpiry = new Date(
        sub!.expiresAt.getTime() + 365 * 24 * 60 * 60 * 1000
    ).toISOString();
    assert.equal(updatedSub?.expiresAt.toISOString(), expectedExpiry);
    assert.equal(updatedSub?.planSnapshot.code, "yearly");
    assert.equal(updatedSub?.planSnapshot.pricePaise, 1099900);

    // Initial historical payment snapshot remains untouched
    const reloadedInitial = await h.paymentRepository.findById(initialPayment.id!);
    assert.equal(reloadedInitial?.planSnapshot.code, "monthly");
    assert.equal(reloadedInitial?.planSnapshot.pricePaise, 99900);

    // Wallet credited exactly once
    const wallet = await h.walletRepository.findByOwner("platform_revenue", SYSTEM_PLATFORM_REVENUE_OWNER_KEY);
    assert.equal(wallet?.availableBalancePaise, 1099900);
    assert.equal(h.state.walletTransactions.length, 1);
    assert.equal(h.state.walletTransactions[0]!.type, "ADMIN_SUBSCRIPTION_REVENUE_CREDITED");

    // Repeating verifyPayment is strictly idempotent
    const verifyAgain = await h.verifyPaymentUseCase.execute(admin.userId!, {
        razorpayOrderId: order2.razorpayOrderId,
        razorpayPaymentId: "pay_renew_early_1",
        razorpaySignature: `valid_sig_${order2.razorpayOrderId}_pay_renew_early_1`,
    });
    assert.equal(verifyAgain.alreadyProcessed, true);
    assert.equal(h.state.walletTransactions.length, 1);
});

test("Expired renewal resets validity from current timestamp and CAS conflict rolls back atomically", async () => {
    const startsAt = new Date("2026-11-01T10:00:00Z"); // expires 2026-12-01T10:00:00Z
    const now = new Date("2026-12-20T10:00:00Z"); // already expired 19 days ago
    const h = createHarness(now);
    const { admin, sub, customQuarterly } = seedPaidAdminWithSubscription(h, {
        startsAt,
        durationDays: 30,
        activeRole: "admin",
    });

    const expiredEval = await h.entitlementService.evaluateEntitlement(admin, now);
    assert.equal(expiredEval.entitled, false);
    assert.equal(expiredEval.reasonCode, "ADMIN_SUBSCRIPTION_EXPIRED");

    const order = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: customQuarterly.id!,
    });
    h.state.gatewayPaymentsById.set("pay_renew_expired_1", {
        paymentId: "pay_renew_expired_1",
        orderId: order.razorpayOrderId,
        status: "captured",
        amount: customQuarterly.pricePaise,
        currency: "INR",
        captured: true,
    });

    // Simulate concurrent CAS conflict -> rolls back completely
    h.state.simulateConcurrentExtendConflict = true;
    await assert.rejects(() =>
        h.verifyPaymentUseCase.execute(admin.userId!, {
            razorpayOrderId: order.razorpayOrderId,
            razorpayPaymentId: "pay_renew_expired_1",
            razorpaySignature: `valid_sig_${order.razorpayOrderId}_pay_renew_expired_1`,
        })
    );
    assert.equal(h.state.walletTransactions.length, 0);
    assert.equal((await h.paymentRepository.findById(order.paymentId))?.status, "created");

    // Simulate mid-transaction failure after extendValidity -> rolls back completely
    h.state.simulateConcurrentExtendConflict = false;
    h.state.failAfterExtendValidity = true;
    await assert.rejects(() =>
        h.verifyPaymentUseCase.execute(admin.userId!, {
            razorpayOrderId: order.razorpayOrderId,
            razorpayPaymentId: "pay_renew_expired_1",
            razorpaySignature: `valid_sig_${order.razorpayOrderId}_pay_renew_expired_1`,
        })
    );
    assert.equal(
        (await h.subscriptionRepository.findById(sub!.id!))?.expiresAt.toISOString(),
        "2026-12-01T10:00:00.000Z"
    );
    assert.equal(h.state.walletTransactions.length, 0);

    // Retry cleanly succeeds from now (2026-12-20T10:00:00Z + 90 days)
    h.state.failAfterExtendValidity = false;
    await h.verifyPaymentUseCase.execute(admin.userId!, {
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: "pay_renew_expired_1",
        razorpaySignature: `valid_sig_${order.razorpayOrderId}_pay_renew_expired_1`,
    });
    const renewedSub = await h.subscriptionRepository.findById(sub!.id!);
    const expectedFromNow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString();
    assert.equal(renewedSub?.expiresAt.toISOString(), expectedFromNow);
    const activeEval = await h.entitlementService.evaluateEntitlement(admin, now);
    assert.equal(activeEval.entitled, true);
});

test("RecoverAdminSubscriptionPaymentUseCase settles interrupted captures without duplicate orders, keeps authorized pending, flags mismatches for reconciliation, and enforces ownership", async () => {
    const now = new Date("2026-12-20T10:00:00Z");
    const h = createHarness(now);
    const { admin, sub, monthlyPlan, yearlyPlan } = seedPaidAdminWithSubscription(h, {
        startsAt: new Date("2026-11-01T10:00:00Z"),
        durationDays: 30,
    });
    const otherUser = seedPaidAdminWithSubscription(h);

    const renewalOrder = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: monthlyPlan.id!,
    });

    // Ownership isolation check
    await assert.rejects(
        () =>
            h.recoverPaymentUseCase.execute(otherUser.admin.userId!, {
                paymentId: renewalOrder.paymentId,
            }),
        ForbiddenError
    );

    // Gateway only has "authorized" payment (not captured) -> returns pending_gateway, no renewal
    h.state.orderPaymentsByOrderId.set(renewalOrder.razorpayOrderId, [
        {
            paymentId: "pay_auth_only",
            orderId: renewalOrder.razorpayOrderId,
            status: "authorized",
            amount: monthlyPlan.pricePaise,
            currency: "INR",
            captured: false,
        },
    ]);
    const authRes = await h.recoverPaymentUseCase.execute(admin.userId!, {
        paymentId: renewalOrder.paymentId,
    });
    assert.equal(authRes.outcome, "pending_gateway");
    assert.equal(
        (await h.subscriptionRepository.findById(sub!.id!))?.expiresAt.toISOString(),
        "2026-12-01T10:00:00.000Z"
    );

    // Gateway now shows captured -> recovery settles atomically without creating a new order
    const ordersBefore = h.state.createdOrdersCounter;
    h.state.orderPaymentsByOrderId.set(renewalOrder.razorpayOrderId, [
        {
            paymentId: "pay_captured_recover_1",
            orderId: renewalOrder.razorpayOrderId,
            status: "captured",
            amount: monthlyPlan.pricePaise,
            currency: "INR",
            captured: true,
        },
    ]);
    const recoverRes = await h.recoverPaymentUseCase.execute(admin.userId!, {
        paymentId: renewalOrder.paymentId,
    });
    assert.equal(recoverRes.outcome, "settled");
    assert.equal(recoverRes.payment?.status, "captured");
    assert.equal(h.state.createdOrdersCounter, ordersBefore);
    assert.equal(h.state.walletTransactions.length, 1);

    // Wrong-amount captured recovery flags requires_reconciliation without crediting wallet
    const mismatchOrder = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: yearlyPlan.id!,
    });
    h.state.orderPaymentsByOrderId.set(mismatchOrder.razorpayOrderId, [
        {
            paymentId: "pay_wrong_amount_recover",
            orderId: mismatchOrder.razorpayOrderId,
            status: "captured",
            amount: 50000,
            currency: "INR",
            captured: true,
        },
    ]);
    const mismatchRes = await h.recoverPaymentUseCase.execute(admin.userId!, {
        paymentId: mismatchOrder.paymentId,
    });
    assert.equal(mismatchRes.outcome, "requires_reconciliation");
    assert.equal(mismatchRes.payment?.status, "requires_reconciliation");
    assert.equal(h.state.walletTransactions.length, 1);
});

test("Webhook handles duplicate capture idempotently, flags amount mismatch as requires_reconciliation, and tracks refunds without revoking validity", async () => {
    const now = new Date("2026-12-20T10:00:00Z");
    const h = createHarness(now);
    const { admin, sub, initialPayment, monthlyPlan, yearlyPlan } = seedPaidAdminWithSubscription(h, {
        startsAt: new Date("2026-12-05T10:00:00Z"),
        durationDays: 30,
    });

    const order = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: monthlyPlan.id!,
    });
    const webhookPayload = {
        event: "payment.captured",
        payload: {
            payment: {
                entity: {
                    id: "pay_wh_renew_1",
                    order_id: order.razorpayOrderId,
                    amount: monthlyPlan.pricePaise,
                    currency: "INR",
                    status: "captured",
                },
            },
        },
    };
    const webhookBody = JSON.stringify(webhookPayload);

    const expiryBeforeWebhook = (await h.subscriptionRepository.findById(sub!.id!))!.expiresAt.getTime();
    const first = await h.handleWebhookUseCase.execute(
        Buffer.from(webhookBody),
        "valid_webhook_sig",
        webhookPayload
    );
    assert.equal(first.received, true);
    assert.equal(first.processed, true);
    const expiryAfterFirstWebhook = (await h.subscriptionRepository.findById(sub!.id!))!.expiresAt.getTime();
    assert.equal(expiryAfterFirstWebhook, expiryBeforeWebhook + 30 * 24 * 60 * 60 * 1000);
    assert.equal(h.state.walletTransactions.length, 1);

    // Duplicate webhook -> idempotent no-op (no double extension, no double wallet credit)
    const duplicate = await h.handleWebhookUseCase.execute(
        Buffer.from(webhookBody),
        "valid_webhook_sig",
        webhookPayload
    );
    assert.equal(duplicate.received, true);
    assert.equal(duplicate.processed, true);
    assert.equal((await h.subscriptionRepository.findById(sub!.id!))!.expiresAt.getTime(), expiryAfterFirstWebhook);
    assert.equal(h.state.walletTransactions.length, 1);

    // Wrong-amount webhook -> flagged requires_reconciliation without throwing 400
    const mismatchOrder = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: yearlyPlan.id!,
    });
    const mismatchPayload = {
        event: "payment.captured",
        payload: {
            payment: {
                entity: {
                    id: "pay_wh_mismatch_1",
                    order_id: mismatchOrder.razorpayOrderId,
                    amount: 12300,
                    currency: "INR",
                    status: "captured",
                },
            },
        },
    };
    const mismatchWebhook = JSON.stringify(mismatchPayload);
    const mismatchResult = await h.handleWebhookUseCase.execute(
        Buffer.from(mismatchWebhook),
        "valid_webhook_sig",
        mismatchPayload
    );
    assert.equal(mismatchResult.received, true);
    assert.equal(mismatchResult.processed, false);
    assert.equal(
        (await h.paymentRepository.findById(mismatchOrder.paymentId))?.status,
        "requires_reconciliation"
    );

    // Safe refund tracking: status -> refunded, subscription expiresAt & wallet ledger untouched
    const expiryBeforeRefund = (await h.subscriptionRepository.findById(sub!.id!))!.expiresAt.toISOString();
    const refundPayload = {
        event: "refund.processed",
        payload: {
            refund: {
                entity: {
                    id: "rfnd_wh_renew_1",
                    payment_id: "pay_wh_renew_1",
                },
            },
        },
    };
    const refundBody = JSON.stringify(refundPayload);
    const refundRes = await h.handleWebhookUseCase.execute(
        Buffer.from(refundBody),
        "valid_webhook_sig",
        refundPayload
    );
    assert.equal(refundRes.received, true);
    assert.equal(refundRes.processed, true);
    const refundedPayment = await h.paymentRepository.findById(order.paymentId);
    assert.equal(refundedPayment?.status, "refunded");
    assert.match(refundedPayment?.failureReason ?? "", /Refund/i);
    assert.equal(
        (await h.subscriptionRepository.findById(sub!.id!))?.expiresAt.toISOString(),
        expiryBeforeRefund
    );
    assert.equal(h.state.walletTransactions.length, 1);

    // Duplicate refund.processed webhook -> idempotent
    const refundAgain = await h.handleWebhookUseCase.execute(
        Buffer.from(refundBody),
        "valid_webhook_sig",
        refundPayload
    );
    assert.equal(refundAgain.received, true);
    assert.equal(refundAgain.processed, true);
    assert.equal(
        (await h.subscriptionRepository.findById(sub!.id!))?.expiresAt.toISOString(),
        expiryBeforeRefund
    );

    // refund.failed logs safely without modifying wallet ledger or revoking validity
    const refundFailedPayload = {
        event: "refund.failed",
        payload: {
            refund: {
                entity: {
                    id: "rfnd_wh_fail_1",
                    payment_id: initialPayment.razorpayPaymentId,
                },
            },
        },
    };
    const refundFailedRes = await h.handleWebhookUseCase.execute(
        Buffer.from(JSON.stringify(refundFailedPayload)),
        "valid_webhook_sig",
        refundFailedPayload
    );
    assert.equal(refundFailedRes.received, true);
    assert.equal(h.state.walletTransactions.length, 1);
});

test("GetSuperAdminSubscriptionStatsUseCase includes successfulSubscriptionPayments separately from reconciliationRequiredPayments", async () => {
    const h = createHarness(new Date("2026-12-20T10:00:00Z"));
    const superAdmin = createMockUser({
        roles: ["superadmin"],
        activeRole: "superadmin",
    });
    h.state.users.set(superAdmin.userId!, superAdmin);

    const { admin, monthlyPlan } = seedPaidAdminWithSubscription(h);
    const pendingOrder = await h.createRenewalOrderUseCase.execute(admin.userId!, {
        planId: monthlyPlan.id!,
    });
    await h.paymentRepository.markNonActivatedState({
        paymentId: pendingOrder.paymentId,
        targetStatus: "requires_reconciliation",
        failureReason: "Test mismatch",
    });

    await h.walletRepository.findOrCreateWallet({
        ownerType: "system",
        ownerRole: "platform_revenue",
        ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
        isWithdrawable: false,
    });

    const statsUseCase = new GetSuperAdminSubscriptionStatsUseCase(
        h.userRepository,
        {
            findAdminsFiltered: async () => ({ admins: [], total: 0 }),
            findAdminById: async () => null,
            suspendAdminAccess: async () => null,
            restoreAdminAccess: async () => null,
            getAdminSubscriptionStatistics: async () => ({
                totalAdmins: 1,
                activePaidAdmins: 1,
                grandfatheredAdmins: 0,
                expiredAdmins: 0,
                suspendedAdmins: 0,
                expiringSoonAdmins: 0,
            }),
        } as unknown as ISuperAdminRepository,
        h.paymentRepository,
        h.walletRepository,
        {
            getSubscriptionRevenueSummary: async (): Promise<SubscriptionRevenueSummary> => ({
                grossRevenuePaise: 99900,
                entriesCount: 1,
            }),
        } as unknown as IWalletEarningsSummaryRepository
    );

    const stats = await statsUseCase.execute(superAdmin.userId!);
    assert.equal(stats.successfulSubscriptionPayments, 1);
    assert.equal(stats.reconciliationRequiredPayments, 1);
    assert.equal(stats.grossSubscriptionRevenuePaise, 99900);
});

test("SocketAdminJobMonitorNotifier, AdminTrackingSocketHandler, and SocketAuthMiddleware evict expired Admin sockets without disrupting User or Mechanic sockets", async () => {
    const nowStart = new Date("2026-12-20T10:00:00Z");
    const h = createHarness(nowStart);
    const { admin } = seedPaidAdminWithSubscription(h, {
        startsAt: new Date("2026-11-20T11:00:00Z"), // expires 2026-12-20T11:00:00Z (1h remaining)
        durationDays: 30,
    });

    interface MockSocket {
        data: { userId?: string; activeRole?: UserRole; roles?: UserRole[]; adminExpiresAtMs?: number | null };
        rooms: Set<string>;
        emitted: Array<{ event: string; payload: unknown }>;
        disconnected: boolean;
        leave: (room: string) => void;
        join: (room: string) => void;
        emit: (event: string, payload?: unknown) => void;
        disconnect: (close?: boolean) => void;
    }

    const makeSocket = (userId: string, activeRole: UserRole): MockSocket => {
        const rooms = new Set<string>();
        const sock: MockSocket = {
            data: { userId, activeRole, roles: ["user", activeRole] },
            rooms,
            emitted: [],
            disconnected: false,
            leave(room: string) {
                rooms.delete(room);
            },
            join(room: string) {
                rooms.add(room);
            },
            emit(event: string, payload?: unknown) {
                sock.emitted.push({ event, payload });
            },
            disconnect() {
                sock.disconnected = true;
            },
        };
        return sock;
    };

    const adminMonitoringSocket = makeSocket(admin.userId!, "admin");
    adminMonitoringSocket.join(ADMIN_MONITORING_ROOM);
    adminMonitoringSocket.join(buildAdminSocketRoom(admin.userId!));
    const userPortalSocket = makeSocket(admin.userId!, "user");
    userPortalSocket.join(buildUserSocketRoom(admin.userId!));
    const mechanicSocket = makeSocket(oid(), "mechanic");
    mechanicSocket.join(`mechanic:${mechanicSocket.data.userId}`);

    const socketsByRoom = (room: string): MockSocket[] =>
        [adminMonitoringSocket, userPortalSocket, mechanicSocket].filter(
            (s) => !s.disconnected && s.rooms.has(room)
        );

    const roomOps: string[] = [];
    const roomEmits: Array<{ room: string; event: string; payload: unknown }> = [];
    const fakeIo = {
        in(room: string) {
            return {
                async fetchSockets() {
                    return socketsByRoom(room);
                },
                socketsLeave(targetRoom: string) {
                    roomOps.push(`socketsLeave:${room}->${targetRoom}`);
                    for (const sock of socketsByRoom(room)) {
                        sock.leave(targetRoom);
                    }
                },
                disconnectSockets(close?: boolean) {
                    roomOps.push(`disconnectSockets:${room}:${String(close)}`);
                    for (const sock of socketsByRoom(room)) {
                        sock.disconnect(close);
                    }
                },
            };
        },
        to(room: string) {
            return {
                emit(event: string, payload: unknown) {
                    roomEmits.push({ room, event, payload });
                },
            };
        },
    };

    const notifier = new SocketAdminJobMonitorNotifier(fakeIo as never, h.clock);
    const expiresAtMs = new Date("2026-12-20T11:00:00Z").getTime();
    notifier.registerAdminSession(admin.userId!, expiresAtMs);

    // Before expiry: notifyJobUpdated succeeds and Admin stays connected
    notifier.notifyJobUpdated({
        jobType: "scheduled",
        jobId: oid(),
        status: "completed",
    });
    assert.equal(adminMonitoringSocket.disconnected, false);
    assert.equal(roomEmits.some((e) => e.room === ADMIN_MONITORING_ROOM && e.event === "admin_job_updated"), true);

    // Advance clock past Admin expiry
    h.setNow(new Date("2026-12-20T11:05:00Z"));
    notifier.notifyJobUpdated({
        jobType: "emergency",
        jobId: oid(),
        status: "completed",
    });

    assert.equal(adminMonitoringSocket.disconnected, true);
    assert.equal(adminMonitoringSocket.rooms.has(ADMIN_MONITORING_ROOM), false);
    assert.equal(
        roomOps.includes(`socketsLeave:${buildAdminSocketRoom(admin.userId!)}->${ADMIN_MONITORING_ROOM}`),
        true
    );
    assert.equal(
        roomOps.includes(`disconnectSockets:${buildAdminSocketRoom(admin.userId!)}:true`),
        true
    );
    assert.equal(userPortalSocket.disconnected, false);
    assert.equal(mechanicSocket.disconnected, false);

    // Per-packet check on AdminTrackingSocketHandler blocks expired socket
    const trackingHandler = new AdminTrackingSocketHandler(
        {} as unknown as IEmergencyRequestRepository,
        h.userRepository,
        {} as unknown as IMechanicLocationStore,
        h.entitlementService
    );
    const expiredPacketSocket = makeSocket(admin.userId!, "admin");
    const allowedPacket = await trackingHandler.ensureAdminSocketEntitled(expiredPacketSocket as never);
    assert.equal(allowedPacket, false);
    assert.equal(expiredPacketSocket.disconnected, true);

    // New Admin socket handshake after expiry is rejected by socketAuthMiddleware
    const tokenSvc: ITokenService = {
        generateAccessToken: () => "t",
        generateRefreshToken: () => "r",
        verifyAccessToken: () => ({
            userId: admin.userId!,
            email: admin.email,
            roles: admin.roles,
            activeRole: admin.activeRole,
        }),
        verifyRefreshToken: () => ({
            userId: admin.userId!,
            email: admin.email,
        }),
    };
    await new Promise<void>((resolve) => {
        const hsSocket = {
            handshake: { headers: { cookie: "accessToken=t" }, auth: {} },
            data: {},
        };
        socketAuthMiddleware(tokenSvc, h.userRepository, h.entitlementService)(hsSocket as never, (err) => {
            assert.ok(err);
            assert.match(err.message, /expired/i);
            resolve();
        });
    });
});

test("HTTP Express integration: expired admin renews via renewal-order + check-payment-status recovery with CSRF & RBAC and regains /admin access", async () => {
    const now = new Date("2026-12-20T10:00:00Z");
    const h = createHarness(now);
    const { admin, yearlyPlan } = seedPaidAdminWithSubscription(h, {
        startsAt: new Date("2026-11-01T10:00:00Z"), // already expired on 2026-12-01
        durationDays: 30,
        activeRole: "admin",
    });
    const mechanic = createMockUser({
        roles: ["user", "mechanic"],
        activeRole: "mechanic",
    });
    h.state.users.set(mechanic.userId!, mechanic);

    const jwtSecret = "test_jwt_renewal_secret_12345678901234";
    const csrfSecret = "test_csrf_renewal_secret_1234567890123";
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
        h.verifyPaymentUseCase,
        h.createRenewalOrderUseCase,
        h.recoverPaymentUseCase
    );
    const webhookController = new RazorpayWebhookController(h.handleWebhookUseCase);

    const app = express();
    app.use(
        express.json({
            verify: (req, _res, buf) => {
                (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
            },
        })
    );
    app.use(cookieParser());
    app.use(cors({ origin: ["http://localhost:5173"], credentials: true }));
    app.use(originValidationMiddleware(allowedOrigins));
    app.post("/api/bookings/webhook/razorpay", asyncHandler(webhookController.handle));
    app.get("/api/auth/csrf-token", csrfController.issueToken);
    app.use(csrfProtectionMiddleware(csrfTokenService, csrfSessionResolver));
    app.use(
        "/api/admin-subscriptions",
        (() => {
            const router = express.Router();
            router.get(
                "/me",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user", "admin"),
                asyncHandler(subscriptionController.getMySubscription)
            );
            router.post(
                "/renewal-order",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user", "admin"),
                asyncHandler(subscriptionController.createRenewalOrder)
            );
            router.post(
                "/verify-payment",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user", "admin"),
                asyncHandler(subscriptionController.verifyPayment)
            );
            router.post(
                "/check-payment-status",
                authMiddleware(tokenService, h.userRepository),
                authorizeRoles("user", "admin"),
                asyncHandler(subscriptionController.checkPaymentStatus)
            );
            return router;
        })()
    );
    app.get(
        "/api/admin/dashboard-data",
        authMiddleware(tokenService, h.userRepository),
        authorizeRoles("admin", "superadmin"),
        adminEntitlementMiddleware(h.entitlementService, h.adminSocketInvalidator),
        (_req, res) => {
            res.json({ success: true, ok: true });
        }
    );
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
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
            return ((await res.json()) as { csrfToken: string }).csrfToken;
        };

        const adminCookie = makeCookie(admin);
        const mechanicCookie = makeCookie(mechanic);

        // 1. Expired admin blocked from /api/admin/dashboard-data (403 ADMIN_SUBSCRIPTION_EXPIRED)
        const dashExpiredRes = await fetch(`${baseUrl}/api/admin/dashboard-data`, {
            headers: { origin: "http://localhost:5173", cookie: adminCookie },
        });
        assert.equal(dashExpiredRes.status, 403);
        const dashExpiredBody = (await dashExpiredRes.json()) as { code?: string };
        assert.equal(dashExpiredBody.code, "ADMIN_SUBSCRIPTION_EXPIRED");

        // 2. CSRF required on renewal-order
        const noCsrfRes = await fetch(`${baseUrl}/api/admin-subscriptions/renewal-order`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: adminCookie,
            },
            body: JSON.stringify({ planId: yearlyPlan.id! }),
        });
        assert.equal(noCsrfRes.status, 403);

        // 3. Mechanic blocked by authorizeRoles("user", "admin")
        const mechCsrf = await fetchCsrf(mechanicCookie);
        const mechRes = await fetch(`${baseUrl}/api/admin-subscriptions/renewal-order`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: mechanicCookie,
                "x-csrf-token": mechCsrf,
            },
            body: JSON.stringify({ planId: yearlyPlan.id! }),
        });
        assert.equal(mechRes.status, 403);

        // 4. Expired admin creates renewal order while activeRole === "admin"
        const adminCsrf = await fetchCsrf(adminCookie);
        const createRes = await fetch(`${baseUrl}/api/admin-subscriptions/renewal-order`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: adminCookie,
                "x-csrf-token": adminCsrf,
            },
            body: JSON.stringify({ planId: yearlyPlan.id! }),
        });
        assert.equal(createRes.status, 201);
        const created = ((await createRes.json()) as { data: { paymentId: string; razorpayOrderId: string } }).data;

        // 5. Browser closes before verifyPayment runs; gateway already captured payment
        h.state.orderPaymentsByOrderId.set(created.razorpayOrderId, [
            {
                paymentId: "pay_http_recover_1",
                orderId: created.razorpayOrderId,
                status: "captured",
                amount: yearlyPlan.pricePaise,
                currency: "INR",
                captured: true,
            },
        ]);

        // 6. User clicks "Check Payment Status" -> POST /check-payment-status settles renewal
        const recoverRes = await fetch(`${baseUrl}/api/admin-subscriptions/check-payment-status`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                origin: "http://localhost:5173",
                cookie: adminCookie,
                "x-csrf-token": adminCsrf,
            },
            body: JSON.stringify({ paymentId: created.paymentId }),
        });
        assert.equal(recoverRes.status, 200);
        const recoverBody = (await recoverRes.json()) as { data: { outcome: string; payment: { status: string } } };
        assert.equal(recoverBody.data.outcome, "settled");
        assert.equal(recoverBody.data.payment.status, "captured");

        // 7. Expired admin immediately regains access to /api/admin/dashboard-data
        const dashRestoredRes = await fetch(`${baseUrl}/api/admin/dashboard-data`, {
            headers: { origin: "http://localhost:5173", cookie: adminCookie },
        });
        assert.equal(dashRestoredRes.status, 200);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});
