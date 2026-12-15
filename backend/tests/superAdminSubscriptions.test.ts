import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";

import { User, type AccountStatus, type UserRole } from "../src/domain/User/entities/User.js";
import { Wallet } from "../src/domain/User/entities/Wallet.js";
import { AdminSubscription } from "../src/domain/adminSubscription/AdminSubscription.ts";
import { AdminSubscriptionPayment } from "../src/domain/adminSubscription/AdminSubscriptionPayment.ts";
import { AdminSubscriptionPlan } from "../src/domain/adminSubscription/AdminSubscriptionPlan.js";
import { UserModel } from "../src/infrastructure/databases/models/UserModel.js";
import { AdminSubscriptionPaymentModel } from "../src/infrastructure/databases/models/AdminSubscriptionPaymentModel.ts";
import { WalletTransactionModel } from "../src/infrastructure/databases/models/WalletTransactionModel.js";
import type { IUserRepository, RestoreAdminAccessParams, SuspendAdminAccessParams } from "../src/domain/repositories/IUserRepository.js";
import type {
    AdminStats,
    AdminWithSubscriptionRecord,
    FindAdminsFilteredQuery,
    ISuperAdminRepository,
    SuperAdminAdminSubscriptionStatsRecord,
} from "../src/domain/repositories/superadmin/ISuperAdminRepository.js";
import type { IAdminSubscriptionRepository } from "../src/domain/repositories/IAdminSubscriptionRepository.ts";
import type {
    IAdminSubscriptionPaymentRepository,
    SuperAdminPaginatedSubscriptionPaymentsResult,
    SuperAdminPaymentQueryCriteria,
    SuperAdminSubscriptionPaymentDetailRecord,
} from "../src/domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IAdminSubscriptionPlanRepository } from "../src/domain/repositories/IAdminSubscriptionPlanRepository.js";
import type { IWalletRepository } from "../src/domain/repositories/IWalletRepository.js";
import type {
    IWalletEarningsSummaryRepository,
    SubscriptionRevenueSummary,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type { ISocketSessionInvalidator } from "../src/application/interfaces/ISocketSessionInvalidator.js";
import type { TokenPayload } from "../src/application/types/TokenPayload.js";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../src/application/constants/walletConfig.js";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.js";
import { AdminSubscriptionEntitlementService } from "../src/application/services/AdminSubscriptionEntitlementService.ts";
import { SwitchActiveRoleUseCase } from "../src/application/useCase/auth/SwitchActiveRoleUseCase.js";
import { UpdateAdminSubscriptionPlanStatusUseCase } from "../src/application/useCase/adminSubscription/UpdateAdminSubscriptionPlanStatusUseCase.js";
import { GetAdminUseCase } from "../src/application/useCase/superadmin/GetAdminUseCase.js";
import { GetSuperAdminSubscriptionStatsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminSubscriptionStatsUseCase.ts";
import { GetSuperAdminAdminDetailsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminAdminDetailsUseCase.ts";
import { GetSuperAdminAdminPaymentsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminAdminPaymentsUseCase.ts";
import { SuspendAdminUseCase } from "../src/application/useCase/superadmin/SuspendAdminUseCase.ts";
import { RestoreAdminUseCase } from "../src/application/useCase/superadmin/RestoreAdminUseCase.ts";
import { GetSuperAdminSubscriptionPaymentsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminSubscriptionPaymentsUseCase.ts";
import { GetSuperAdminSubscriptionPaymentDetailsUseCase } from "../src/application/useCase/superadmin/GetSuperAdminSubscriptionPaymentDetailsUseCase.ts";
import { MongoSuperAdminRepository } from "../src/infrastructure/repositories/MongoSuperAdminRepository.js";
import { MongoWalletTransactionRepository } from "../src/infrastructure/repositories/MongoWalletTransactionRepository.js";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { SocketAdminJobMonitorNotifier, ADMIN_MONITORING_ROOM, buildAdminSocketRoom, buildUserSocketRoom } from "../src/infrastructure/services/SocketAdminJobMonitorNotifier.ts";
import { SuperAdminController } from "../src/presentation/controllers/superadmin/SuperAdminController.js";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.ts";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.ts";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";

function oid(): string {
    return new Types.ObjectId().toString();
}

function buildUser(
    overrides: Partial<{
        userId: string | undefined;
        fullName: string;
        email: string;
        phoneNumber: string;
        roles: UserRole[];
        activeRole: UserRole;
        authProvider: "LOCAL" | "GOOGLE";
        status: AccountStatus;
        isGrandfatheredAdmin: boolean;
        adminGrandfatheredAt: Date | undefined;
        adminSuspended: boolean;
        adminSuspensionReason: string | undefined;
        adminSuspendedAt: Date | undefined;
        adminSuspendedBy: string | undefined;
        adminRestorationReason: string | undefined;
        adminRestoredAt: Date | undefined;
        adminRestoredBy: string | undefined;
    }> = {}
): User {
    return new User(
        overrides.fullName ?? "Admin User",
        overrides.email ?? "admin@roadassist.test",
        overrides.phoneNumber ?? "9876543210",
        "hashed-secret-password",
        overrides.roles ?? ["user", "admin"],
        overrides.userId ?? oid(),
        "google-secret-sub-id",
        overrides.authProvider ?? "LOCAL",
        overrides.status ?? "active",
        overrides.activeRole ?? "admin",
        overrides.isGrandfatheredAdmin ?? false,
        overrides.adminGrandfatheredAt,
        overrides.adminSuspended ?? false,
        overrides.adminSuspensionReason,
        overrides.adminSuspendedAt,
        overrides.adminSuspendedBy,
        overrides.adminRestorationReason,
        overrides.adminRestoredAt,
        overrides.adminRestoredBy
    );
}

function buildPlan(overrides: Partial<{
    id: string;
    code: string;
    name: string;
    pricePaise: number;
    durationDays: number;
    isActive: boolean;
}> = {}): AdminSubscriptionPlan {
    return new AdminSubscriptionPlan({
        id: overrides.id ?? oid(),
        code: overrides.code ?? "monthly",
        name: overrides.name ?? "Monthly Plan",
        description: "30 day global plan",
        pricePaise: overrides.pricePaise ?? 99900,
        currency: "INR",
        durationDays: overrides.durationDays ?? 30,
        isActive: overrides.isActive ?? true,
        createdBy: null,
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
    });
}

function buildSubscription(
    userId: string,
    plan: AdminSubscriptionPlan,
    startsAt: Date,
    expiresAt: Date,
    id: string = oid()
): AdminSubscription {
    return new AdminSubscription({
        id,
        userId,
        applicationId: oid(),
        planId: plan.id!,
        planSnapshot: {
            planId: plan.id!,
            code: plan.code,
            name: plan.name,
            pricePaise: plan.pricePaise,
            durationDays: plan.durationDays,
            currency: plan.currency,
        },
        startsAt,
        expiresAt,
        latestPaymentId: oid(),
        createdAt: startsAt,
        updatedAt: startsAt,
    });
}

function buildPayment(overrides: {
    id?: string;
    userId: string;
    plan: AdminSubscriptionPlan;
    subscriptionId?: string;
    status: "created" | "captured" | "failed" | "expired" | "requires_reconciliation" | "refunded";
    purchaseType?: "initial" | "renewal";
    orderId?: string;
    paymentId?: string;
    paidAt?: Date;
    createdAt?: Date;
    failureReason?: string;
}): AdminSubscriptionPayment {
    const createdAt = overrides.createdAt ?? new Date("2026-12-01T10:00:00Z");
    return new AdminSubscriptionPayment({
        id: overrides.id ?? oid(),
        userId: overrides.userId,
        applicationId: oid(),
        ...(overrides.subscriptionId !== undefined
            ? { subscriptionId: overrides.subscriptionId }
            : {}),
        planId: overrides.plan.id!,
        planSnapshot: {
            planId: overrides.plan.id!,
            code: overrides.plan.code,
            name: overrides.plan.name,
            pricePaise: overrides.plan.pricePaise,
            durationDays: overrides.plan.durationDays,
            currency: overrides.plan.currency,
        },
        purchaseType: overrides.purchaseType ?? "initial",
        amountInPaise: overrides.plan.pricePaise,
        currency: "INR",
        razorpayOrderId: overrides.orderId ?? `order_${oid().slice(-10)}`,
        ...(overrides.paymentId !== undefined
            ? { razorpayPaymentId: overrides.paymentId }
            : {}),
        razorpaySignature: "top_secret_hmac_signature_never_expose",
        idempotencyKey: `idem_${oid()}`,
        status: overrides.status,
        checkoutExpiresAt: new Date(createdAt.getTime() + 15 * 60 * 1000),
        ...(overrides.failureReason !== undefined
            ? { failureReason: overrides.failureReason }
            : {}),
        ...(overrides.paidAt !== undefined ? { paidAt: overrides.paidAt } : {}),
        ...(overrides.paidAt !== undefined ? { processedAt: overrides.paidAt } : {}),
        createdAt,
        updatedAt: createdAt,
    });
}

class InMemoryHarness {
    users = new Map<string, User>();
    plans = new Map<string, AdminSubscriptionPlan>();
    subscriptions = new Map<string, AdminSubscription>();
    payments = new Map<string, AdminSubscriptionPayment>();
    wallet: Wallet | null = null;
    grossRevenuePaise = 0;
    revenueEntriesCount = 0;
    revokedAdminSocketIds: string[] = [];
    suspendCasConflictUserIds = new Set<string>();
    restoreCasConflictUserIds = new Set<string>();

    userRepository: IUserRepository = {
        save: async (u) => {
            this.users.set(u.userId!, u);
            return u;
        },
        findbyemail: async (email) =>
            [...this.users.values()].find((u) => u.email === email) ?? null,
        findAll: async () => [...this.users.values()],
        createGoogleUser: async () => {
            throw new Error("not used");
        },
        findById: async (id) => this.users.get(id) ?? null,
        updateStatus: async (id, status) => {
            const u = this.users.get(id);
            if (!u) return null;
            u.status = status;
            return u;
        },
        updatePassword: async () => null,
        addRole: async (id, role) => {
            const u = this.users.get(id);
            if (!u) return null;
            if (!u.roles.includes(role)) u.roles.push(role);
            return u;
        },
        updateActiveRole: async (id, role) => {
            const u = this.users.get(id);
            if (!u) return null;
            u.activeRole = role;
            return u;
        },
        findByIds: async (ids) =>
            ids.map((id) => this.users.get(id)).filter((u): u is User => Boolean(u)),
        findIdsByNameSearch: async (term) => {
            const lower = term.trim().toLowerCase();
            return [...this.users.values()]
                .filter((u) => u.fullName.toLowerCase().includes(lower))
                .map((u) => u.userId!);
        },
        suspendAdminAccess: async (params: SuspendAdminAccessParams) => {
            if (this.suspendCasConflictUserIds.has(params.userId)) {
                return null;
            }
            const u = this.users.get(params.userId);
            if (!u || !u.roles.includes("admin") || u.adminSuspended) {
                return null;
            }
            if (params.fallbackActiveRole && !u.roles.includes(params.fallbackActiveRole)) {
                return null;
            }
            const updated = buildUser({
                userId: u.userId,
                fullName: u.fullName,
                email: u.email,
                phoneNumber: u.phoneNumber,
                roles: [...u.roles],
                activeRole: params.fallbackActiveRole ?? u.activeRole,
                authProvider: u.authProvider,
                status: u.status,
                isGrandfatheredAdmin: u.isGrandfatheredAdmin,
                adminGrandfatheredAt: u.adminGrandfatheredAt,
                adminSuspended: true,
                adminSuspensionReason: params.reason,
                adminSuspendedAt: params.now,
                adminSuspendedBy: params.actorId,
                adminRestorationReason: u.adminRestorationReason,
                adminRestoredAt: u.adminRestoredAt,
                adminRestoredBy: u.adminRestoredBy,
            });
            this.users.set(u.userId!, updated);
            return updated;
        },
        restoreAdminAccess: async (params: RestoreAdminAccessParams) => {
            if (this.restoreCasConflictUserIds.has(params.userId)) {
                return null;
            }
            const u = this.users.get(params.userId);
            if (!u || !u.roles.includes("admin") || !u.adminSuspended) {
                return null;
            }
            const updated = buildUser({
                userId: u.userId,
                fullName: u.fullName,
                email: u.email,
                phoneNumber: u.phoneNumber,
                roles: [...u.roles],
                activeRole: u.activeRole,
                authProvider: u.authProvider,
                status: u.status,
                isGrandfatheredAdmin: u.isGrandfatheredAdmin,
                adminGrandfatheredAt: u.adminGrandfatheredAt,
                adminSuspended: false,
                adminSuspensionReason: u.adminSuspensionReason,
                adminSuspendedAt: u.adminSuspendedAt,
                adminSuspendedBy: u.adminSuspendedBy,
                adminRestorationReason: params.reason,
                adminRestoredAt: params.now,
                adminRestoredBy: params.actorId,
            });
            this.users.set(u.userId!, updated);
            return updated;
        },
    };

    subscriptionRepository: IAdminSubscriptionRepository = {
        findByUserId: async (userId) => this.subscriptions.get(userId) ?? null,
        findByUserIds: async (userIds) => {
            const map = new Map<string, AdminSubscription>();
            for (const uid of userIds) {
                const sub = this.subscriptions.get(uid);
                if (sub) map.set(uid, sub);
            }
            return map;
        },
        findById: async (id) =>
            [...this.subscriptions.values()].find((s) => s.id === id) ?? null,
        createInitial: async (sub) => {
            this.subscriptions.set(sub.userId, sub);
            return sub;
        },
        extendValidity: async () => null,
    };

    paymentRepository: IAdminSubscriptionPaymentRepository = {
        create: async (p) => {
            this.payments.set(p.id!, p);
            return p;
        },
        findById: async (id) => this.payments.get(id) ?? null,
        findByRazorpayOrderId: async () => null,
        findByRazorpayPaymentId: async () => null,
        findActiveCheckoutByUserAndPlan: async () => null,
        findLatestByUserId: async () => null,
        findHistoryByUserId: async (userId, page, limit) => {
            const filtered = [...this.payments.values()]
                .filter((p) => p.userId === userId)
                .sort(
                    (a, b) =>
                        (b.createdAt?.getTime() ?? 0) -
                        (a.createdAt?.getTime() ?? 0)
                );
            const skip = (page - 1) * limit;
            return {
                payments: filtered.slice(skip, skip + limit),
                total: filtered.length,
            };
        },
        markProcessedCaptured: async () => null,
        markNonActivatedState: async () => null,
        findPaginatedForSuperAdmin: async (
            criteria: SuperAdminPaymentQueryCriteria
        ): Promise<SuperAdminPaginatedSubscriptionPaymentsResult> => {
            let list = [...this.payments.values()];
            if (criteria.status && criteria.status !== "all") {
                list = list.filter((p) => p.status === criteria.status);
            }
            if (criteria.planId) {
                list = list.filter((p) => p.planId === criteria.planId);
            }
            if (criteria.userId) {
                list = list.filter((p) => p.userId === criteria.userId);
            }
            if (criteria.purchaseType && criteria.purchaseType !== "all") {
                list = list.filter((p) => p.purchaseType === criteria.purchaseType);
            }
            if (criteria.requiresReconciliation !== undefined) {
                list = list.filter((p) =>
                    criteria.requiresReconciliation
                        ? p.status === "requires_reconciliation"
                        : p.status !== "requires_reconciliation"
                );
            }
            if (criteria.fromDate) {
                list = list.filter(
                    (p) =>
                        (p.createdAt?.getTime() ?? 0) >=
                        criteria.fromDate!.getTime()
                );
            }
            if (criteria.toDate) {
                list = list.filter(
                    (p) =>
                        (p.createdAt?.getTime() ?? 0) <= criteria.toDate!.getTime()
                );
            }
            if (criteria.search) {
                const needle = criteria.search.toLowerCase();
                list = list.filter((p) => {
                    const user = this.users.get(p.userId);
                    return (
                        p.razorpayOrderId.toLowerCase().includes(needle) ||
                        (p.razorpayPaymentId?.toLowerCase().includes(needle) ??
                            false) ||
                        p.planSnapshot.code.toLowerCase().includes(needle) ||
                        p.planSnapshot.name.toLowerCase().includes(needle) ||
                        (user?.fullName.toLowerCase().includes(needle) ?? false) ||
                        (user?.email.toLowerCase().includes(needle) ?? false)
                    );
                });
            }
            list.sort(
                (a, b) =>
                    (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
            );
            const skip = (criteria.page - 1) * criteria.limit;
            const pageItems = list.slice(skip, skip + criteria.limit);
            const usersById = new Map<string, User>();
            for (const p of pageItems) {
                const u = this.users.get(p.userId);
                if (u) usersById.set(p.userId, u);
            }
            return {
                payments: pageItems,
                usersById,
                total: list.length,
            };
        },
        findByIdWithDetails: async (
            id: string
        ): Promise<SuperAdminSubscriptionPaymentDetailRecord | null> => {
            const p = this.payments.get(id);
            if (!p) return null;
            return {
                payment: p,
                user: this.users.get(p.userId) ?? null,
                subscription: this.subscriptions.get(p.userId) ?? null,
            };
        },
        countReconciliationRequired: async () =>
            [...this.payments.values()].filter(
                (p) => p.status === "requires_reconciliation"
            ).length,
    };

    planRepository: IAdminSubscriptionPlanRepository = {
        create: async (plan) => {
            this.plans.set(plan.id!, plan);
            return plan;
        },
        upsertDefaultPlanIfAbsent: async (plan) => ({ created: false, plan }),
        findById: async (id) => this.plans.get(id) ?? null,
        findByCode: async (code) =>
            [...this.plans.values()].find((p) => p.code === code) ?? null,
        findAll: async () => [...this.plans.values()],
        findActive: async () =>
            [...this.plans.values()].filter((p) => p.isActive),
        updateDetails: async (id, patch) => {
            const existing = this.plans.get(id);
            if (!existing) return null;
            const nextDesc = patch.clearDescription
                ? undefined
                : patch.description ?? existing.description;
            const updated = new AdminSubscriptionPlan({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                code: existing.code,
                name: patch.name ?? existing.name,
                ...(nextDesc !== undefined ? { description: nextDesc } : {}),
                pricePaise: patch.pricePaise ?? existing.pricePaise,
                currency: existing.currency,
                durationDays: patch.durationDays ?? existing.durationDays,
                isActive: existing.isActive,
                createdBy: existing.createdBy,
                createdAt: existing.createdAt ?? new Date(),
                updatedAt: new Date(),
            });
            this.plans.set(id, updated);
            return updated;
        },
        updateStatus: async (id, isActive) => {
            const existing = this.plans.get(id);
            if (!existing) return null;
            const updated = new AdminSubscriptionPlan({
                ...(existing.id !== undefined ? { id: existing.id } : {}),
                code: existing.code,
                name: existing.name,
                ...(existing.description !== undefined
                    ? { description: existing.description }
                    : {}),
                pricePaise: existing.pricePaise,
                currency: existing.currency,
                durationDays: existing.durationDays,
                isActive,
                createdBy: existing.createdBy,
                createdAt: existing.createdAt ?? new Date(),
                updatedAt: new Date(),
            });
            this.plans.set(id, updated);
            return updated;
        },
    };

    walletRepository: IWalletRepository = {
        findOrCreateWallet: async () => {
            throw new Error("not used");
        },
        findById: async () => null,
        findByOwner: async (ownerRole, ownerKey) =>
            ownerRole === "platform_revenue" &&
            ownerKey === SYSTEM_PLATFORM_REVENUE_OWNER_KEY
                ? this.wallet
                : null,
        creditPendingBalance: async () => {
            throw new Error("not used");
        },
        releasePendingToAvailable: async () => null,
        creditAvailableBalance: async () => {
            throw new Error("not used");
        },
        reserveAvailableBalance: async () => null,
        releaseReservedToAvailable: async () => null,
        markReservedAsWithdrawn: async () => null,
    };

    walletSummaryRepository: IWalletEarningsSummaryRepository = {
        getCompletedEarningsSummary: async () => ({
            completedEarningsPaise: 0,
            completedBookingsCount: 0,
        }),
        getSubscriptionRevenueSummary: async (): Promise<SubscriptionRevenueSummary> => ({
            grossRevenuePaise: this.grossRevenuePaise,
            entriesCount: this.revenueEntriesCount,
        }),
    };

    superAdminRepository: ISuperAdminRepository = {
        findAdmins: async (search, page, limit) => {
            const admins = [...this.users.values()].filter((u) => {
                if (!u.roles.includes("admin")) return false;
                if (!search) return true;
                const needle = search.toLowerCase();
                return (
                    u.fullName.toLowerCase().includes(needle) ||
                    u.email.toLowerCase().includes(needle) ||
                    u.phoneNumber.toLowerCase().includes(needle)
                );
            });
            const skip = (page - 1) * limit;
            return {
                admins: admins.slice(skip, skip + limit).map((u) => ({
                    userId: u.userId!,
                    fullName: u.fullName,
                    email: u.email,
                    phoneNumber: u.phoneNumber,
                    roles: u.roles,
                    activeRole: u.activeRole,
                    authProvider: u.authProvider,
                    status: u.status,
                })),
                totalRecords: admins.length,
                stats: {
                    totalAdmins: admins.length,
                    activeAdmins: admins.filter((u) => u.status === "active").length,
                    blockedAdmins: admins.filter((u) => u.status === "blocked")
                        .length,
                } satisfies AdminStats,
            };
        },
        findAdminsWithSubscriptionFilter: async (
            query: FindAdminsFilteredQuery
        ): Promise<{
            rows: AdminWithSubscriptionRecord[];
            totalRecords: number;
        }> => {
            let admins = [...this.users.values()].filter((u) =>
                u.roles.includes("admin")
            );
            if (query.search) {
                const needle = query.search.toLowerCase();
                admins = admins.filter(
                    (u) =>
                        u.fullName.toLowerCase().includes(needle) ||
                        u.email.toLowerCase().includes(needle) ||
                        u.phoneNumber.toLowerCase().includes(needle)
                );
            }
            const rows: AdminWithSubscriptionRecord[] = admins
                .map((u) => ({
                    user: u,
                    subscription: this.subscriptions.get(u.userId!) ?? null,
                }))
                .filter((row) => {
                    if (query.planId && row.subscription?.planId !== query.planId) {
                        return false;
                    }
                    switch (query.filter) {
                        case "grandfathered":
                            return Boolean(row.user.isGrandfatheredAdmin);
                        case "suspended":
                            return Boolean(row.user.adminSuspended);
                        case "blocked":
                            return row.user.status === "blocked";
                        case "active_paid":
                            return (
                                !row.user.isGrandfatheredAdmin &&
                                row.subscription !== null &&
                                row.subscription.expiresAt.getTime() >
                                    query.now.getTime()
                            );
                        case "expired_paid":
                            return (
                                !row.user.isGrandfatheredAdmin &&
                                row.subscription !== null &&
                                row.subscription.expiresAt.getTime() <=
                                    query.now.getTime()
                            );
                        case "missing_subscription":
                            return (
                                !row.user.isGrandfatheredAdmin &&
                                row.subscription === null
                            );
                        case "all":
                        default:
                            return true;
                    }
                });
            const skip = (query.page - 1) * query.limit;
            return {
                rows: rows.slice(skip, skip + query.limit),
                totalRecords: rows.length,
            };
        },
        findAdminByIdWithSubscription: async (userId) => {
            const u = this.users.get(userId);
            if (!u || !u.roles.includes("admin")) return null;
            return {
                user: u,
                subscription: this.subscriptions.get(userId) ?? null,
            };
        },
        getAdminSubscriptionStatistics: async (
            now: Date
        ): Promise<SuperAdminAdminSubscriptionStatsRecord> => {
            const admins = [...this.users.values()].filter((u) =>
                u.roles.includes("admin")
            );
            let activePaidSubscriptions = 0;
            let expiredPaidSubscriptions = 0;
            let grandfatheredAdmins = 0;
            let suspendedAdmins = 0;
            let missingSubscriptionRecords = 0;
            let activeAdmins = 0;
            let blockedAdmins = 0;

            for (const u of admins) {
                if (u.status === "active") activeAdmins++;
                else blockedAdmins++;
                if (u.adminSuspended) suspendedAdmins++;
                if (u.isGrandfatheredAdmin) {
                    grandfatheredAdmins++;
                    continue;
                }
                const sub = this.subscriptions.get(u.userId!) ?? null;
                if (!sub) {
                    missingSubscriptionRecords++;
                } else if (sub.expiresAt.getTime() > now.getTime()) {
                    activePaidSubscriptions++;
                } else {
                    expiredPaidSubscriptions++;
                }
            }

            return {
                totalAdmins: admins.length,
                activeAdmins,
                blockedAdmins,
                activePaidSubscriptions,
                expiredPaidSubscriptions,
                grandfatheredAdmins,
                suspendedAdmins,
                missingSubscriptionRecords,
            };
        },
    };

    entitlementService = new AdminSubscriptionEntitlementService(
        this.userRepository,
        this.subscriptionRepository
    );

    socketInvalidator: ISocketSessionInvalidator = {
        disconnectUser: () => undefined,
        revokeAdminAccess: (userId: string) => {
            this.revokedAdminSocketIds.push(userId);
        },
    };
}

test("Super Admin subscription listing, phone/email/name search, all filters, non-admin exclusion, stats, and gross revenue disclaimer", async () => {
    const h = new InMemoryHarness();
    const superAdmin = buildUser({
        userId: oid(),
        fullName: "Root SuperAdmin",
        email: "root@roadassist.test",
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const planMonthly = buildPlan({ id: oid(), code: "monthly", name: "Monthly Plan", pricePaise: 99900, durationDays: 30 });
    const planYearly = buildPlan({ id: oid(), code: "yearly", name: "Yearly Plan", pricePaise: 999900, durationDays: 365 });
    h.plans.set(planMonthly.id!, planMonthly);
    h.plans.set(planYearly.id!, planYearly);

    const activePaidAdmin = buildUser({
        userId: oid(),
        fullName: "Anita Active",
        email: "anita@roadassist.test",
        phoneNumber: "9000011111",
        roles: ["user", "admin"],
        activeRole: "admin",
    });
    const expiredPaidAdmin = buildUser({
        userId: oid(),
        fullName: "Bala Expired",
        email: "bala@roadassist.test",
        phoneNumber: "9000022222",
        roles: ["user", "admin"],
        activeRole: "user",
    });
    const grandfatheredAdmin = buildUser({
        userId: oid(),
        fullName: "Chitra Legacy",
        email: "chitra@roadassist.test",
        phoneNumber: "9000033333",
        roles: ["user", "admin"],
        activeRole: "admin",
        isGrandfatheredAdmin: true,
        adminGrandfatheredAt: new Date("2026-01-01T00:00:00Z"),
    });
    const suspendedAdmin = buildUser({
        userId: oid(),
        fullName: "Deepak Suspended",
        email: "deepak@roadassist.test",
        phoneNumber: "9000044444",
        roles: ["user", "admin"],
        activeRole: "user",
        adminSuspended: true,
        adminSuspensionReason: "Policy audit pending",
    });
    const blockedMissingAdmin = buildUser({
        userId: oid(),
        fullName: "Esha Blocked",
        email: "esha@roadassist.test",
        phoneNumber: "9000055555",
        roles: ["admin"],
        activeRole: "admin",
        status: "blocked",
    });
    const normalUserApplicant = buildUser({
        userId: oid(),
        fullName: "Farhan NormalUser",
        email: "farhan@roadassist.test",
        phoneNumber: "9000066666",
        roles: ["user"],
        activeRole: "user",
    });

    for (const u of [
        superAdmin,
        activePaidAdmin,
        expiredPaidAdmin,
        grandfatheredAdmin,
        suspendedAdmin,
        blockedMissingAdmin,
        normalUserApplicant,
    ]) {
        h.users.set(u.userId!, u);
    }

    const now = Date.now();
    const futureExpiry = new Date(now + 15 * 24 * 60 * 60 * 1000);
    const pastExpiry = new Date(now - 2 * 24 * 60 * 60 * 1000);
    h.subscriptions.set(
        activePaidAdmin.userId!,
        buildSubscription(activePaidAdmin.userId!, planMonthly, new Date(now - 10 * 86400_000), futureExpiry)
    );
    h.subscriptions.set(
        expiredPaidAdmin.userId!,
        buildSubscription(expiredPaidAdmin.userId!, planYearly, new Date(now - 400 * 86400_000), pastExpiry)
    );
    h.subscriptions.set(
        suspendedAdmin.userId!,
        buildSubscription(suspendedAdmin.userId!, planMonthly, new Date(now - 5 * 86400_000), futureExpiry)
    );

    h.payments.set(
        oid(),
        buildPayment({
            userId: activePaidAdmin.userId!,
            plan: planMonthly,
            status: "requires_reconciliation",
        })
    );

    h.wallet = Wallet.create({
        id: oid(),
        ownerType: "system",
        ownerRole: "platform_revenue",
        ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
        currency: "INR",
        isWithdrawable: false,
        pendingBalancePaise: 0,
        availableBalancePaise: 99900,
        reservedBalancePaise: 0,
        totalWithdrawnPaise: 0,
        totalEarningsPaise: 99900,
    });
    h.grossRevenuePaise = 99900;
    h.revenueEntriesCount = 1;

    const getAdminUseCase = new GetAdminUseCase(
        h.superAdminRepository,
        h.userRepository,
        h.entitlementService
    );
    const getStatsUseCase = new GetSuperAdminSubscriptionStatsUseCase(
        h.userRepository,
        h.superAdminRepository,
        h.paymentRepository,
        h.walletRepository,
        h.walletSummaryRepository
    );

    // Excludes non-admins & superadmin without admin role
    const allRes = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {});
    assert.equal(allRes.admins.length, 5);
    assert.equal(
        allRes.admins.some((a) => a.userId === normalUserApplicant.userId),
        false
    );

    // Search by phone number
    const byPhone = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        search: "9000033333",
    });
    assert.equal(byPhone.admins.length, 1);
    assert.equal(byPhone.admins[0]?.userId, grandfatheredAdmin.userId);
    assert.equal(byPhone.admins[0]?.subscriptionType, "grandfathered");
    assert.equal(byPhone.admins[0]?.effectiveEntitlement.entitled, true);

    // Filter checks
    const activePaid = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        status: "active_paid",
        planId: planMonthly.id,
    });
    assert.equal(activePaid.admins.length, 2); // activePaidAdmin + suspendedAdmin both have active monthly sub

    const expiredPaid = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        status: "expired_paid",
    });
    assert.equal(expiredPaid.admins.length, 1);
    assert.equal(expiredPaid.admins[0]?.effectiveEntitlement.reasonCode, "ADMIN_SUBSCRIPTION_EXPIRED");

    const suspendedOnly = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        status: "suspended",
    });
    assert.equal(suspendedOnly.admins.length, 1);
    assert.equal(suspendedOnly.admins[0]?.effectiveEntitlement.reasonCode, "ADMIN_ACCESS_SUSPENDED");

    const blockedOnly = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        status: "blocked",
    });
    assert.equal(blockedOnly.admins.length, 1);
    assert.equal(blockedOnly.admins[0]?.effectiveEntitlement.reasonCode, "ACCOUNT_BLOCKED");

    const missingSub = await getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
        status: "missing_subscription",
    });
    assert.equal(missingSub.admins.length, 1);
    assert.equal(missingSub.admins[0]?.userId, blockedMissingAdmin.userId);

    // Pagination boundary validation
    await assert.rejects(
        () =>
            getAdminUseCase.executeForSuperAdmin(superAdmin.userId!, {
                limit: "100",
            }),
        (err: unknown) => (err as { code?: string }).code === "INVALID_PAGINATION"
    );

    // Stats & revenue summary
    const stats = await getStatsUseCase.execute(superAdmin.userId!);
    assert.equal(stats.totalAdmins, 5);
    assert.equal(stats.activeAdmins, 4);
    assert.equal(stats.blockedAdmins, 1);
    assert.equal(stats.activePaidSubscriptions, 2);
    assert.equal(stats.expiredPaidSubscriptions, 1);
    assert.equal(stats.grandfatheredAdmins, 1);
    assert.equal(stats.suspendedAdmins, 1);
    assert.equal(stats.missingSubscriptionRecords, 1);
    assert.equal(stats.reconciliationRequiredPayments, 1);
    assert.equal(stats.grossSubscriptionRevenuePaise, 99900);
    assert.equal(stats.recordedRevenueEntriesCount, 1);
    assert.match(stats.grossRevenueDisclaimer, /ADMIN_SUBSCRIPTION_REVENUE_CREDITED/);
});

test("MongoSuperAdminRepository build filters escape regex metacharacters cleanly & aggregate stats/revenue execute", async () => {
    const originalAggregate = UserModel.aggregate;
    const originalCountDocs = UserModel.countDocuments;
    const originalPaymentAggregate = AdminSubscriptionPaymentModel.countDocuments;
    const originalWalletAggregate = WalletTransactionModel.aggregate;

    const capturedPipelines: unknown[] = [];
    UserModel.aggregate = ((pipeline: unknown[]) => {
        capturedPipelines.push(pipeline);
        const rows = pipeline.some(
            (stage) => "$facet" in (stage as Record<string, unknown>)
        )
            ? [{ rows: [], totalCount: [{ count: 0 }] }]
            : [
                  {
                      totalAdmins: 2,
                      activeAdmins: 2,
                      blockedAdmins: 0,
                      grandfatheredAdmins: 1,
                      suspendedAdmins: 0,
                      activePaidSubscriptions: 1,
                      expiredPaidSubscriptions: 0,
                      missingSubscriptionRecords: 0,
                  },
              ];
        return { exec: async () => rows };
    }) as unknown as typeof UserModel.aggregate;

    UserModel.countDocuments = (async () => 0) as unknown as typeof UserModel.countDocuments;
    WalletTransactionModel.aggregate = (() => ({
        exec: async () => [
            { _id: null, grossRevenuePaise: 199800, entriesCount: 2 },
        ],
    })) as unknown as typeof WalletTransactionModel.aggregate;

    try {
        const repo = new MongoSuperAdminRepository();
        const filtered = await repo.findAdminsWithSubscriptionFilter({
            search: "alice+test.(admin)",
            filter: "active_paid",
            page: 1,
            limit: 10,
            now: new Date("2026-12-10T00:00:00Z"),
        });
        assert.equal(filtered.totalRecords, 0);
        const firstStage = (capturedPipelines[0] as Array<Record<string, unknown>>)[0];
        const firstMatch = firstStage?.$match as {
            roles: string;
            $or: Array<{ fullName: RegExp }>;
        };
        assert.equal(firstMatch.roles, "admin");
        assert.match(firstMatch.$or[0]?.fullName.source ?? "", /alice\\\+test\\\.\\\(admin\\\)/);

        const stats = await repo.getAdminSubscriptionStatistics(new Date());
        assert.equal(stats.totalAdmins, 2);
        assert.equal(stats.grandfatheredAdmins, 1);

        const walletTxRepo = new MongoWalletTransactionRepository();
        const rev = await walletTxRepo.getSubscriptionRevenueSummary(oid());
        assert.equal(rev.grossRevenuePaise, 199800);
        assert.equal(rev.entriesCount, 2);
    } finally {
        UserModel.aggregate = originalAggregate;
        UserModel.countDocuments = originalCountDocs;
        AdminSubscriptionPaymentModel.countDocuments = originalPaymentAggregate;
        WalletTransactionModel.aggregate = originalWalletAggregate;
    }
});

test("SuspendAdminUseCase & RestoreAdminUseCase enforce Super Admin actor, self/superadmin protection, CAS, safe activeRole fallback, socket invalidation, and no secret leaks", async () => {
    const h = new InMemoryHarness();
    const superAdmin = buildUser({
        userId: oid(),
        fullName: "Super Admin",
        email: "super@roadassist.test",
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const superWithAdminRole = buildUser({
        userId: oid(),
        fullName: "Peer Super",
        email: "peer@roadassist.test",
        roles: ["user", "admin", "superadmin"],
        activeRole: "superadmin",
    });
    const mixedUserAdmin = buildUser({
        userId: oid(),
        fullName: "Mixed User Admin",
        email: "mixeduser@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "admin",
    });
    const mechanicOnlyFallbackAdmin = buildUser({
        userId: oid(),
        fullName: "Mechanic Fallback Admin",
        email: "mechadmin@roadassist.test",
        roles: ["mechanic", "admin"],
        activeRole: "admin",
    });
    const blockedExpiredAdmin = buildUser({
        userId: oid(),
        fullName: "Blocked Expired Admin",
        email: "blocked@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "user",
        status: "blocked",
    });
    const normalUser = buildUser({
        userId: oid(),
        fullName: "Normal User",
        email: "normal@roadassist.test",
        roles: ["user"],
        activeRole: "user",
    });

    const planMonthly = buildPlan({ id: oid() });
    h.plans.set(planMonthly.id!, planMonthly);

    const futureExpiry = new Date(Date.now() + 20 * 86400_000);
    const pastExpiry = new Date(Date.now() - 5 * 86400_000);
    h.subscriptions.set(
        mixedUserAdmin.userId!,
        buildSubscription(mixedUserAdmin.userId!, planMonthly, new Date(Date.now() - 10 * 86400_000), futureExpiry)
    );
    h.subscriptions.set(
        mechanicOnlyFallbackAdmin.userId!,
        buildSubscription(mechanicOnlyFallbackAdmin.userId!, planMonthly, new Date(Date.now() - 10 * 86400_000), futureExpiry)
    );
    h.subscriptions.set(
        blockedExpiredAdmin.userId!,
        buildSubscription(blockedExpiredAdmin.userId!, planMonthly, new Date(Date.now() - 40 * 86400_000), pastExpiry)
    );
    h.payments.set(
        oid(),
        buildPayment({
            userId: mixedUserAdmin.userId!,
            plan: planMonthly,
            status: "captured",
            paymentId: "pay_ok_1234",
            paidAt: new Date(),
        })
    );

    for (const u of [
        superAdmin,
        superWithAdminRole,
        mixedUserAdmin,
        mechanicOnlyFallbackAdmin,
        blockedExpiredAdmin,
        normalUser,
    ]) {
        h.users.set(u.userId!, u);
    }

    const suspendUseCase = new SuspendAdminUseCase(
        h.userRepository,
        h.subscriptionRepository,
        h.paymentRepository,
        h.entitlementService,
        h.socketInvalidator
    );
    const restoreUseCase = new RestoreAdminUseCase(
        h.userRepository,
        h.subscriptionRepository,
        h.paymentRepository,
        h.entitlementService
    );
    const detailsUseCase = new GetSuperAdminAdminDetailsUseCase(
        h.userRepository,
        h.superAdminRepository,
        h.paymentRepository,
        h.entitlementService
    );
    const adminPaymentsUseCase = new GetSuperAdminAdminPaymentsUseCase(
        h.userRepository,
        h.paymentRepository
    );
    const switchRoleUseCase = new SwitchActiveRoleUseCase(
        h.userRepository,
        h.socketInvalidator,
        h.entitlementService
    );

    // Non-superadmin caller rejected
    await assert.rejects(
        () =>
            suspendUseCase.execute(mixedUserAdmin.userId!, mechanicOnlyFallbackAdmin.userId!, {
                reason: "Unauthorized attempt",
            }),
        (err: unknown) => (err as { code?: string }).code === "SUPERADMIN_ROLE_REQUIRED"
    );

    // Self-suspension & protected peer superadmin rejected
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, superAdmin.userId!, {
                reason: "Self attempt",
            }),
        (err: unknown) => (err as { code?: string }).code === "SELF_ADMIN_SUSPENSION_NOT_ALLOWED"
    );
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, superWithAdminRole.userId!, {
                reason: "Cannot suspend peer superadmin",
            }),
        (err: unknown) => (err as { code?: string }).code === "PROTECTED_SUPERADMIN_ACCOUNT"
    );

    // Normal non-admin target rejected as ADMIN_NOT_FOUND
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, normalUser.userId!, {
                reason: "Not an admin user",
            }),
        (err: unknown) => (err as { code?: string }).code === "ADMIN_NOT_FOUND"
    );

    // Invalid short / extra-field reason payloads rejected
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, mixedUserAdmin.userId!, {
                reason: "abc",
            }),
        (err: unknown) => (err as { code?: string }).code === "INVALID_SUSPENSION_REASON"
    );
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, mixedUserAdmin.userId!, {
                reason: "Valid reason here",
                roles: ["superadmin"],
            }),
        (err: unknown) => (err as { code?: string }).code === "UNSUPPORTED_ACTION_FIELD"
    );

    // Suspend mixedUserAdmin -> falls back activeRole from "admin" to "user", revokes admin sockets, keeps status="active" and sub intact
    const suspendedResult = await suspendUseCase.execute(
        superAdmin.userId!,
        mixedUserAdmin.userId!,
        { reason: "Repeated SLA violation on emergency desk" }
    );
    assert.equal(suspendedResult.activeRoleFallbackApplied, true);
    assert.equal(suspendedResult.socketAccessRevoked, true);
    assert.equal(suspendedResult.admin.activeRole, "user");
    assert.equal(suspendedResult.admin.status, "active");
    assert.equal(suspendedResult.admin.adminSuspended, true);
    assert.equal(suspendedResult.admin.adminSuspensionReason, "Repeated SLA violation on emergency desk");
    assert.equal(suspendedResult.admin.effectiveEntitlement.entitled, false);
    assert.equal(suspendedResult.admin.effectiveEntitlement.reasonCode, "ADMIN_ACCESS_SUSPENDED");
    assert.deepEqual(h.revokedAdminSocketIds, [mixedUserAdmin.userId!]);

    // Ensure sensitive fields never leak in serialized detail DTO
    const serialized = JSON.stringify(suspendedResult.admin);
    assert.equal(serialized.includes("hashed-secret-password"), false);
    assert.equal(serialized.includes("google-secret-sub-id"), false);
    assert.equal(serialized.includes("top_secret_hmac_signature_never_expose"), false);

    // SwitchActiveRoleUseCase blocks switching back to "admin" while suspended, but allows switching to "user"
    await assert.rejects(
        () =>
            switchRoleUseCase.execute(mixedUserAdmin.userId!, {
                activeRole: "admin",
            }),
        (err: unknown) => (err as { code?: string }).code === "ADMIN_ACCESS_SUSPENDED"
    );

    // Mechanic fallback when "user" is not assigned
    const mechSuspended = await suspendUseCase.execute(
        superAdmin.userId!,
        mechanicOnlyFallbackAdmin.userId!,
        { reason: "Mechanic-admin compliance hold" }
    );
    assert.equal(mechSuspended.activeRoleFallbackApplied, true);
    assert.equal(mechSuspended.admin.activeRole, "mechanic");

    // Repeated suspend fails cleanly
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, mixedUserAdmin.userId!, {
                reason: "Already suspended repeat check",
            }),
        (err: unknown) => (err as { code?: string }).code === "ADMIN_ALREADY_SUSPENDED"
    );

    // CAS conflict fails cleanly
    const extraAdmin = buildUser({ userId: oid(), fullName: "CAS Admin", email: "cas@roadassist.test" });
    h.users.set(extraAdmin.userId!, extraAdmin);
    h.suspendCasConflictUserIds.add(extraAdmin.userId!);
    await assert.rejects(
        () =>
            suspendUseCase.execute(superAdmin.userId!, extraAdmin.userId!, {
                reason: "Concurrent conflict trigger",
            }),
        (err: unknown) => (err as { code?: string }).code === "ADMIN_SUSPENSION_CONFLICT"
    );

    // Restore mixedUserAdmin -> keeps activeRole === "user" (never auto-switches), preserves audit trail
    const restored = await restoreUseCase.execute(
        superAdmin.userId!,
        mixedUserAdmin.userId!,
        { reason: "Compliance audit completed and cleared" }
    );
    assert.equal(restored.admin.adminSuspended, false);
    assert.equal(restored.admin.activeRole, "user");
    assert.equal(restored.activeRoleFallbackApplied, false);
    assert.equal(restored.admin.adminRestorationReason, "Compliance audit completed and cleared");
    assert.equal(restored.admin.effectiveEntitlement.entitled, true);

    // Admin payments history endpoint works & omits signature
    const payHistory = await adminPaymentsUseCase.execute(
        superAdmin.userId!,
        mixedUserAdmin.userId!,
        1,
        10
    );
    assert.equal(payHistory.payments.length, 1);
    assert.equal("razorpaySignature" in (payHistory.payments[0] ?? {}), false);

    // Restoring suspended blocked+expired admin lifts suspension only -> still not entitled!
    await suspendUseCase.execute(superAdmin.userId!, blockedExpiredAdmin.userId!, {
        reason: "Double restriction test",
    });
    const restoredBlockedExpired = await restoreUseCase.execute(
        superAdmin.userId!,
        blockedExpiredAdmin.userId!,
        { reason: "Lift suspension only" }
    );
    assert.equal(restoredBlockedExpired.admin.adminSuspended, false);
    assert.equal(restoredBlockedExpired.admin.status, "blocked");
    assert.equal(restoredBlockedExpired.admin.effectiveEntitlement.entitled, false);
    assert.equal(restoredBlockedExpired.admin.effectiveEntitlement.reasonCode, "ACCOUNT_BLOCKED");

    const details = await detailsUseCase.execute(
        superAdmin.userId!,
        mixedUserAdmin.userId!
    );
    assert.equal(details.userId, mixedUserAdmin.userId);
    assert.equal(details.recentPayments.length, 1);
});

test("SocketAdminJobMonitorNotifier.revokeAdminAccess leaves admin monitoring room and disconnects admin sockets while keeping user sockets alive", () => {
    const events: string[] = [];
    const targetUserId = oid();

    const fakeIo = {
        in(room: string) {
            return {
                socketsLeave(targetRoom: string) {
                    events.push(`leave:${room}->${targetRoom}`);
                },
                disconnectSockets(close?: boolean) {
                    events.push(`disconnect:${room}:${String(close)}`);
                },
            };
        },
    };

    const notifier = new SocketAdminJobMonitorNotifier(fakeIo as never);
    notifier.revokeAdminAccess(targetUserId);

    assert.deepEqual(events, [
        `leave:${buildAdminSocketRoom(targetUserId)}->${ADMIN_MONITORING_ROOM}`,
        `disconnect:${buildAdminSocketRoom(targetUserId)}:true`,
    ]);
    assert.equal(events.some((e) => e.includes(buildUserSocketRoom(targetUserId))), false);
});

test("Plan deactivation preserves historical subscriptions & payment queries support requires_reconciliation without mutation helpers", async () => {
    const h = new InMemoryHarness();
    const superAdmin = buildUser({
        userId: oid(),
        fullName: "Super Admin",
        email: "super2@roadassist.test",
        roles: ["superadmin"],
        activeRole: "superadmin",
    });
    const adminUser = buildUser({
        userId: oid(),
        fullName: "Subscriber Admin",
        email: "subadmin@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "admin",
    });
    h.users.set(superAdmin.userId!, superAdmin);
    h.users.set(adminUser.userId!, adminUser);

    const legacyPlan = buildPlan({ id: oid(), code: "promo-90", name: "Promo 90 Days", pricePaise: 149900, durationDays: 90, isActive: true });
    h.plans.set(legacyPlan.id!, legacyPlan);

    const sub = buildSubscription(
        adminUser.userId!,
        legacyPlan,
        new Date(Date.now() - 10 * 86400_000),
        new Date(Date.now() + 80 * 86400_000)
    );
    h.subscriptions.set(adminUser.userId!, sub);

    const reconPayment = buildPayment({
        userId: adminUser.userId!,
        plan: legacyPlan,
        status: "requires_reconciliation",
        orderId: "order_late_recon_1",
        paymentId: "pay_late_recon_1",
        failureReason: "Razorpay checkout expired before capture",
    });
    h.payments.set(reconPayment.id!, reconPayment);

    // Deactivate plan via Phase 1 use case
    const deactivateUseCase = new UpdateAdminSubscriptionPlanStatusUseCase(h.planRepository);
    const updatedPlan = await deactivateUseCase.execute(legacyPlan.id!, { isActive: false });
    assert.equal(updatedPlan.isActive, false);

    // Existing admin still remains entitled with historical snapshot preserved
    const detailsUseCase = new GetSuperAdminAdminDetailsUseCase(
        h.userRepository,
        h.superAdminRepository,
        h.paymentRepository,
        h.entitlementService
    );
    const adminDetail = await detailsUseCase.execute(superAdmin.userId!, adminUser.userId!);
    assert.equal(adminDetail.effectiveEntitlement.entitled, true);
    assert.equal(adminDetail.subscription?.planCode, "promo-90");

    // Reconciliation visibility query
    const paymentsUseCase = new GetSuperAdminSubscriptionPaymentsUseCase(
        h.userRepository,
        h.paymentRepository
    );
    const paymentDetailUseCase = new GetSuperAdminSubscriptionPaymentDetailsUseCase(
        h.userRepository,
        h.paymentRepository
    );

    const listed = await paymentsUseCase.execute(superAdmin.userId!, {
        requiresReconciliation: "true",
        search: "order_late_recon",
    });
    assert.equal(listed.payments.length, 1);
    assert.equal(listed.payments[0]?.requiresReconciliation, true);
    assert.equal(listed.payments[0]?.planCode, "promo-90");
    assert.equal("razorpaySignature" in (listed.payments[0] ?? {}), false);

    const singleDetail = await paymentDetailUseCase.execute(superAdmin.userId!, reconPayment.id!);
    assert.equal(singleDetail.status, "requires_reconciliation");
    assert.equal(singleDetail.subscription?.planCode, "promo-90");
});

test("HTTP integration: Super Admin routes enforce auth/role/CSRF, suspend immediately denies Admin portal with 403, and user routes stay accessible", async () => {
    const h = new InMemoryHarness();
    const superAdmin = buildUser({
        userId: oid(),
        fullName: "Super Admin",
        email: "super-http@roadassist.test",
        roles: ["user", "superadmin"],
        activeRole: "superadmin",
    });
    const targetAdmin = buildUser({
        userId: oid(),
        fullName: "Target HTTP Admin",
        email: "target-http@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "admin",
    });
    const plan = buildPlan({ id: oid() });
    h.plans.set(plan.id!, plan);
    h.subscriptions.set(
        targetAdmin.userId!,
        buildSubscription(
            targetAdmin.userId!,
            plan,
            new Date(Date.now() - 5 * 86400_000),
            new Date(Date.now() + 25 * 86400_000)
        )
    );
    h.users.set(superAdmin.userId!, superAdmin);
    h.users.set(targetAdmin.userId!, targetAdmin);

    const jwtSecret = "super_admin_sub_test_jwt_secret";
    const csrfSecret = "super_admin_sub_test_csrf_secret_32_bytes";

    const tokenService: ITokenService = {
        generateAccessToken: (payload) => jwt.sign(payload, jwtSecret, { expiresIn: "15m" }),
        generateRefreshToken: (payload) => jwt.sign(payload, jwtSecret, { expiresIn: "7d" }),
        verifyAccessToken: (token) => jwt.verify(token, jwtSecret) as TokenPayload,
        verifyRefreshToken: (token) => jwt.verify(token, jwtSecret) as RefreshTokenPayload,
    };

    const allowedOrigins = new Set(["http://localhost:5173"]);
    const csrfTokenService = new HmacCsrfTokenService(csrfSecret, 900);
    const csrfContextResolver = new CsrfSessionContextResolver(tokenService);
    const cookieService = new CookieService();
    const csrfController = new CsrfController(
        csrfTokenService,
        csrfContextResolver,
        cookieService,
        allowedOrigins,
        900_000,
        false
    );

    const getAdminUseCase = new GetAdminUseCase(h.superAdminRepository, h.userRepository, h.entitlementService);
    const getStatsUseCase = new GetSuperAdminSubscriptionStatsUseCase(
        h.userRepository,
        h.superAdminRepository,
        h.paymentRepository,
        h.walletRepository,
        h.walletSummaryRepository
    );
    const getDetailsUseCase = new GetSuperAdminAdminDetailsUseCase(
        h.userRepository,
        h.superAdminRepository,
        h.paymentRepository,
        h.entitlementService
    );
    const getAdminPaymentsUseCase = new GetSuperAdminAdminPaymentsUseCase(h.userRepository, h.paymentRepository);
    const suspendUseCase = new SuspendAdminUseCase(
        h.userRepository,
        h.subscriptionRepository,
        h.paymentRepository,
        h.entitlementService,
        h.socketInvalidator
    );
    const restoreUseCase = new RestoreAdminUseCase(
        h.userRepository,
        h.subscriptionRepository,
        h.paymentRepository,
        h.entitlementService
    );
    const getSubPaymentsUseCase = new GetSuperAdminSubscriptionPaymentsUseCase(h.userRepository, h.paymentRepository);
    const getSubPaymentDetailsUseCase = new GetSuperAdminSubscriptionPaymentDetailsUseCase(
        h.userRepository,
        h.paymentRepository
    );

    const controller = new SuperAdminController(
        getAdminUseCase,
        getStatsUseCase,
        getDetailsUseCase,
        getAdminPaymentsUseCase,
        suspendUseCase,
        restoreUseCase,
        getSubPaymentsUseCase,
        getSubPaymentDetailsUseCase
    );

    const auth = authMiddleware(tokenService, h.userRepository);
    const adminEnt = adminEntitlementMiddleware(h.entitlementService, h.socketInvalidator);

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use(cors({ origin: "http://localhost:5173", credentials: true }));
    app.use(originValidationMiddleware(allowedOrigins));
    app.get("/api/auth/csrf-token", asyncHandler(csrfController.issueToken));

    const saRouter = express.Router();
    saRouter.get("/admins", auth, authorizeRoles("superadmin"), asyncHandler(controller.getAdmins));
    saRouter.get("/admins/stats", auth, authorizeRoles("superadmin"), asyncHandler(controller.getAdminStats));
    saRouter.get("/admins/:id", auth, authorizeRoles("superadmin"), asyncHandler(controller.getAdminDetails));
    saRouter.patch("/admins/:id/suspend", auth, authorizeRoles("superadmin"), asyncHandler(controller.suspendAdmin));
    saRouter.patch("/admins/:id/restore", auth, authorizeRoles("superadmin"), asyncHandler(controller.restoreAdmin));
    saRouter.get("/subscription-payments", auth, authorizeRoles("superadmin"), asyncHandler(controller.getSubscriptionPayments));
    saRouter.get("/subscription-payments/:id", auth, authorizeRoles("superadmin"), asyncHandler(controller.getSubscriptionPaymentDetails));

    app.use(csrfProtectionMiddleware(csrfTokenService, csrfContextResolver));
    app.use("/api/superadmin", saRouter);
    app.get("/api/admin/protected-ping", auth, authorizeRoles("admin"), adminEnt, (_req, res) => {
        res.status(200).json({ success: true });
    });
    app.get("/api/user/profile-ping", auth, authorizeRoles("user"), (_req, res) => {
        res.status(200).json({ success: true });
    });
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        const issueToken = (u: User, role: UserRole) =>
            tokenService.generateAccessToken({
                userId: u.userId!,
                email: u.email,
                roles: u.roles,
                activeRole: role,
                sid: `sid_${u.userId!}`,
            });

        const saCookie = `${ACCESS_TOKEN_COOKIE_NAME}=${issueToken(superAdmin, "superadmin")}`;
        const targetTokenBefore = issueToken(targetAdmin, "admin");

        // Admin cannot access SuperAdmin routes
        const forbiddenRes = await fetch(`${baseUrl}/api/superadmin/admins/stats`, {
            headers: { Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${targetTokenBefore}` },
        });
        assert.equal(forbiddenRes.status, 403);

        // SuperAdmin fetches stats
        const statsRes = await fetch(`${baseUrl}/api/superadmin/admins/stats`, {
            headers: { Cookie: saCookie },
        });
        assert.equal(statsRes.status, 200);
        const statsJson = (await statsRes.json()) as { data: { totalAdmins: number } };
        assert.equal(statsJson.data.totalAdmins, 1);

        // Fetch CSRF token as SuperAdmin
        const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`, {
            headers: { Cookie: saCookie, Origin: "http://localhost:5173" },
        });
        assert.equal(csrfRes.status, 200);
        const csrfJson = (await csrfRes.json()) as { csrfToken: string };

        // Suspend without CSRF token fails with 403
        const noCsrfSuspend = await fetch(
            `${baseUrl}/api/superadmin/admins/${targetAdmin.userId}/suspend`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Cookie: saCookie,
                    Origin: "http://localhost:5173",
                },
                body: JSON.stringify({ reason: "Testing CSRF guard" }),
            }
        );
        assert.equal(noCsrfSuspend.status, 403);

        // Admin initially accesses admin portal OK
        const pingBefore = await fetch(`${baseUrl}/api/admin/protected-ping`, {
            headers: { Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${targetTokenBefore}` },
        });
        assert.equal(pingBefore.status, 200);

        // Suspend with valid CSRF succeeds
        const suspendRes = await fetch(
            `${baseUrl}/api/superadmin/admins/${targetAdmin.userId}/suspend`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Cookie: saCookie,
                    Origin: "http://localhost:5173",
                    "X-CSRF-Token": csrfJson.csrfToken,
                },
                body: JSON.stringify({ reason: "Suspending admin access over HTTP" }),
            }
        );
        assert.equal(suspendRes.status, 200);

        // Stale admin token is IMMEDIATELY denied by authMiddleware/adminEntitlementMiddleware on Admin route!
        const pingAfter = await fetch(`${baseUrl}/api/admin/protected-ping`, {
            headers: { Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${targetTokenBefore}` },
        });
        assert.equal(pingAfter.status, 403);

        // Normal user token for the SAME suspended person works on User portal!
        const userPing = await fetch(`${baseUrl}/api/user/profile-ping`, {
            headers: { Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${issueToken(targetAdmin, "user")}` },
        });
        assert.equal(userPing.status, 200);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});
