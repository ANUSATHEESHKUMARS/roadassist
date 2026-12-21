import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";

import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.js";
import type {
    AdminCustomerStats,
    AdminEmergencyOverviewStats,
    AdminMechanicApplicationStats,
    AdminMechanicOperationalStats,
    AdminMonthlyServiceActivityCount,
    AdminPoolEarningsOverviewStats,
    AdminScheduledBookingOverviewStats,
    IAdminDashboardRepository,
} from "../src/domain/repositories/admin/IAdminDashboardRepository.js";
import type { IAdminDashboardRepository as _Unused } from "../src/domain/repositories/admin/IAdminDashboardRepository.js";
import type { IComplaintRepository } from "../src/domain/repositories/IComplaintRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IGetMyAdminSubscriptionUseCase } from "../src/application/interfaces/adminSubscription/IAdminSubscriptionUseCases.js";
import type { MyAdminSubscriptionStatusResponseDTO } from "../src/application/dtos/adminSubscription/AdminSubscriptionDtos.ts";
import { GetAdminDashboardUseCase } from "../src/application/useCase/admin/GetAdminDashboardUseCase.js";
import { AdminSubscriptionEntitlementService } from "../src/application/services/AdminSubscriptionEntitlementService.js";
import { AdminSubscription } from "../src/domain/adminSubscription/AdminSubscription.ts";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import { JwtTokenService } from "../src/infrastructure/services/JwtTokenService.js";
import { AdminDashboardController } from "../src/presentation/controllers/admin/AdminDashboardController.js";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.ts";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";

void (0 as unknown as _Unused);

function oid(): string {
    const hex = "0123456789abcdef";
    let out = "";
    for (let i = 0; i < 24; i += 1) {
        out += hex[Math.floor(Math.random() * 16)];
    }
    return out;
}

function makeUser(
    id: string,
    activeRole: UserRole = "admin",
    roles: UserRole[] = [activeRole],
    overrides?: {
        fullName?: string;
        status?: "active" | "blocked";
        isGrandfatheredAdmin?: boolean;
        adminSuspended?: boolean;
    }
): User {
    return new User(
        overrides?.fullName ?? "Admin Operator",
        `${id}@roadassist.test`,
        "9876543210",
        undefined,
        roles,
        id,
        undefined,
        "LOCAL",
        overrides?.status ?? "active",
        activeRole,
        Boolean(overrides?.isGrandfatheredAdmin),
        overrides?.isGrandfatheredAdmin ? new Date("2025-01-01T00:00:00Z") : undefined,
        Boolean(overrides?.adminSuspended)
    );
}

interface DashboardFixture {
    customerStats?: AdminCustomerStats;
    mechanicStats?: AdminMechanicOperationalStats;
    applicationStats?: AdminMechanicApplicationStats;
    emergencyStats?: AdminEmergencyOverviewStats;
    scheduledStats?: AdminScheduledBookingOverviewStats;
    serviceActivity?: AdminMonthlyServiceActivityCount[];
    commissionOverview?: AdminPoolEarningsOverviewStats;
    recentRecords?: Awaited<ReturnType<IAdminDashboardRepository["getRecentOperationalRecords"]>>;
    complaintStats?: {
        total: number;
        pending: number;
        underReview: number;
        awaitingMechanicResponse: number;
        substantiated: number;
        dismissed: number;
    } | null;
    failOnMethod?: keyof IAdminDashboardRepository;
    users?: User[];
    subscriptionsByAdminId?: Record<string, MyAdminSubscriptionStatusResponseDTO>;
    domainSubscriptionsByUserId?: Record<string, AdminSubscription | null>;
}

function createFakeRepo(fixture: DashboardFixture): {
    repo: IAdminDashboardRepository;
    callLog: {
        findByIdsArgs: string[][];
        recentCutoffArg?: Date;
        todayStartIstArg?: Date;
        tomorrowStartIstArg?: Date;
        activityRangeArgs?: [Date, Date];
    };
} {
    const callLog: {
        findByIdsArgs: string[][];
        recentCutoffArg?: Date;
        todayStartIstArg?: Date;
        tomorrowStartIstArg?: Date;
        activityRangeArgs?: [Date, Date];
    } = { findByIdsArgs: [] };

    const checkFail = (method: keyof IAdminDashboardRepository) => {
        if (fixture.failOnMethod === method) {
            throw new Error(`Simulated failure in ${method}`);
        }
    };

    const repo: IAdminDashboardRepository = {
        async getCustomerStats(recentCutoffDate) {
            checkFail("getCustomerStats");
            callLog.recentCutoffArg = recentCutoffDate;
            return (
                fixture.customerStats ?? {
                    totalCustomers: 0,
                    activeCustomers: 0,
                    blockedCustomers: 0,
                    recentCustomerSignupsLast30Days: 0,
                }
            );
        },
        async getMechanicOperationalStats() {
            checkFail("getMechanicOperationalStats");
            return (
                fixture.mechanicStats ?? {
                    approvedMechanics: 0,
                    onlineAvailable: 0,
                    offline: 0,
                    busy: 0,
                    suspended: 0,
                    permanentlyBanned: 0,
                    staleOnlineIgnoredCount: 0,
                }
            );
        },
        async getMechanicApplicationStats() {
            checkFail("getMechanicApplicationStats");
            return (
                fixture.applicationStats ?? {
                    pending: 0,
                    underReview: 0,
                    changesRequested: 0,
                    approved: 0,
                    rejected: 0,
                    totalSubmitted: 0,
                }
            );
        },
        async getEmergencyOverviewStats() {
            checkFail("getEmergencyOverviewStats");
            return (
                fixture.emergencyStats ?? {
                    total: 0,
                    searching: 0,
                    pending: 0,
                    assigned: 0,
                    onTheWay: 0,
                    arrived: 0,
                    completed: 0,
                    cancelled: 0,
                    active: 0,
                    unassignedAttentionCount: 0,
                    statusBreakdown: {
                        pending: 0,
                        searching: 0,
                        assigned: 0,
                        on_the_way: 0,
                        arrived: 0,
                        completed: 0,
                        cancelled: 0,
                    },
                }
            );
        },
        async getScheduledBookingOverviewStats(todayStartIst, tomorrowStartIst) {
            checkFail("getScheduledBookingOverviewStats");
            callLog.todayStartIstArg = todayStartIst;
            callLog.tomorrowStartIstArg = tomorrowStartIst;
            return (
                fixture.scheduledStats ?? {
                    todayConfirmed: 0,
                    upcomingConfirmed: 0,
                    inProgress: 0,
                    completed: 0,
                    cancelled: 0,
                    overdueAttentionCount: 0,
                    statusBreakdown: {},
                }
            );
        },
        async getMonthlyServiceActivity(startDate, endExclusiveDate) {
            checkFail("getMonthlyServiceActivity");
            callLog.activityRangeArgs = [startDate, endExclusiveDate];
            return fixture.serviceActivity ?? [];
        },
        async getAdminCommissionOverview() {
            checkFail("getAdminCommissionOverview");
            return (
                fixture.commissionOverview ?? {
                    walletExists: false,
                    ownerKey: "SYSTEM:ADMIN_POOL",
                    currency: "INR",
                    availableBalancePaise: 0,
                    pendingBalancePaise: 0,
                    totalServiceEarningsPaise: 0,
                    currentMonthEarningsPaise: 0,
                    monthlyHistory: [],
                }
            );
        },
        async getRecentOperationalRecords() {
            checkFail("getRecentOperationalRecords");
            return (
                fixture.recentRecords ?? {
                    applications: [],
                    emergencies: [],
                    bookings: [],
                    complaints: [],
                }
            );
        },
    };

    return { repo, callLog };
}

function makeFakeUserRepo(
    users: User[],
    findByIdsLog: string[][]
): IUserRepository {
    const byId = new Map(users.map((u) => [u.userId!, u]));
    return {
        save: async () => {
            throw new Error("read-only test");
        },
        findbyemail: async () => null,
        findAll: async () => users,
        createGoogleUser: async () => {
            throw new Error("read-only test");
        },
        findById: async (id: string) => byId.get(id) ?? null,
        updateStatus: async () => null,
        updatePassword: async () => null,
        addRole: async () => null,
        updateActiveRole: async () => null,
        findByIds: async (ids: string[]) => {
            findByIdsLog.push(ids);
            return ids
                .map((id) => byId.get(id))
                .filter((u): u is User => Boolean(u));
        },
        findIdsByNameSearch: async () => [],
    };
}

test("Admin Dashboard HTTP authorization: enforces Admin role, active subscription, grandfathered access, and no-store cache headers", async () => {
    const adminActiveId = oid();
    const adminGrandfatheredId = oid();
    const adminExpiredId = oid();
    const customerId = oid();
    const mechanicId = oid();
    const superAdminId = oid();

    const users = [
        makeUser(adminActiveId, "admin", ["user", "admin"], {
            fullName: "Subscribed Admin",
        }),
        makeUser(adminGrandfatheredId, "admin", ["user", "admin"], {
            fullName: "Grandfathered Admin",
            isGrandfatheredAdmin: true,
        }),
        makeUser(adminExpiredId, "admin", ["user", "admin"], {
            fullName: "Expired Admin",
        }),
        makeUser(customerId, "user", ["user"]),
        makeUser(mechanicId, "mechanic", ["user", "mechanic"]),
        makeUser(superAdminId, "superadmin", ["superadmin"]),
    ];

    const now = new Date("2026-12-21T10:00:00.000Z");
    const planId = oid();
    const activeSub = new AdminSubscription({
        id: oid(),
        userId: adminActiveId,
        applicationId: oid(),
        planId,
        planSnapshot: {
            planId,
            code: "MONTHLY",
            name: "Global Admin Monthly",
            pricePaise: 99900,
            durationDays: 30,
            currency: "INR",
        },
        startsAt: new Date("2026-12-01T00:00:00.000Z"),
        expiresAt: new Date("2026-12-31T23:59:59.000Z"),
        latestPaymentId: oid(),
    });
    const expiredSub = new AdminSubscription({
        id: oid(),
        userId: adminExpiredId,
        applicationId: oid(),
        planId,
        planSnapshot: {
            planId,
            code: "MONTHLY",
            name: "Global Admin Monthly",
            pricePaise: 99900,
            durationDays: 30,
            currency: "INR",
        },
        startsAt: new Date("2026-11-01T00:00:00.000Z"),
        expiresAt: new Date("2026-12-01T00:00:00.000Z"),
        latestPaymentId: oid(),
    });

    const { repo, callLog } = createFakeRepo({});
    const userRepo = makeFakeUserRepo(users, callLog.findByIdsArgs);

    const domainSubs = new Map<string, AdminSubscription | null>([
        [adminActiveId, activeSub],
        [adminExpiredId, expiredSub],
    ]);

    const entitlementService = new AdminSubscriptionEntitlementService(
        userRepo,
        {
            findByUserId: async (uid: string) => domainSubs.get(uid) ?? null,
        } as never,
        () => now
    );

    const fakeSubUseCase: IGetMyAdminSubscriptionUseCase = {
        async execute(userId) {
            if (userId === adminGrandfatheredId) {
                return {
                    status: "grandfathered",
                    remainingDays: 0,
                    isGrandfatheredAdmin: true,
                    adminSuspended: false,
                    canAccessAdmin: true,
                    subscription: null,
                    eligibility: { canPurchaseInitial: false, canRenew: false },
                    latestPayment: null,
                };
            }
            if (userId === adminExpiredId) {
                return {
                    status: "expired",
                    planName: "Global Admin Monthly",
                    startsAt: expiredSub.startsAt,
                    expiresAt: expiredSub.expiresAt,
                    remainingDays: 0,
                    isGrandfatheredAdmin: false,
                    adminSuspended: false,
                    canAccessAdmin: false,
                    subscription: null,
                    eligibility: {
                        canPurchaseInitial: false,
                        canRenew: true,
                        reasonCode: "ADMIN_SUBSCRIPTION_EXPIRED",
                    },
                    latestPayment: null,
                };
            }
            return {
                status: "active",
                planName: "Global Admin Monthly",
                startsAt: activeSub.startsAt,
                expiresAt: activeSub.expiresAt,
                remainingDays: 10,
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                canAccessAdmin: true,
                subscription: null,
                eligibility: { canPurchaseInitial: false, canRenew: true },
                latestPayment: null,
            };
        },
    };

    const useCase = new GetAdminDashboardUseCase(
        repo,
        userRepo,
        fakeSubUseCase,
        undefined,
        () => now
    );
    const controller = new AdminDashboardController(useCase);

    process.env.ACCESS_TOKEN_SECRET_KEY =
        process.env.ACCESS_TOKEN_SECRET_KEY || "test-admin-dashboard-access-secret";
    const tokenService = new JwtTokenService();
    const app = express();
    app.use(cookieParser());
    app.get(
        "/api/admin/dashboard",
        authMiddleware(tokenService, userRepo),
        authorizeRoles("admin"),
        adminEntitlementMiddleware(entitlementService),
        asyncHandler(controller.getDashboard)
    );
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}/api/admin/dashboard`;

    const callWithUser = async (u: User) => {
        const token = tokenService.generateAccessToken({
            userId: u.userId!,
            email: u.email,
            roles: u.roles,
            activeRole: u.activeRole,
            sid: `sid-${u.userId!}`,
        });
        const res = await fetch(baseUrl, {
            headers: {
                Cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${token}`,
            },
        });
        const body = (await res.json()) as {
            success: boolean;
            code?: string;
            data?: Record<string, unknown>;
        };
        return { res, body };
    };

    try {
        // 1. Unauthenticated -> 401
        const unauth = await fetch(baseUrl);
        assert.equal(unauth.status, 401);

        // 2. Customer -> 403
        assert.equal((await callWithUser(users[3]!)).res.status, 403);

        // 3. Mechanic -> 403
        assert.equal((await callWithUser(users[4]!)).res.status, 403);

        // 4. SuperAdmin -> 403
        assert.equal((await callWithUser(users[5]!)).res.status, 403);

        // 5. Expired Admin -> 403 ADMIN_SUBSCRIPTION_EXPIRED
        const expiredRes = await callWithUser(users[2]!);
        assert.equal(expiredRes.res.status, 403);
        assert.equal(expiredRes.body.code, "ADMIN_SUBSCRIPTION_EXPIRED");

        // 6. Grandfathered Admin -> 200 OK
        const grandRes = await callWithUser(users[1]!);
        assert.equal(grandRes.res.status, 200);
        assert.equal(
            grandRes.res.headers.get("cache-control"),
            "no-store, no-cache, must-revalidate, private"
        );
        const grandSub = grandRes.body.data?.subscriptionOverview as {
            status: string;
            isGrandfatheredAdmin: boolean;
        };
        assert.equal(grandSub.isGrandfatheredAdmin, true);
        assert.equal(grandSub.status, "grandfathered");

        // 7. Subscribed Active Admin -> 200 OK
        const activeRes = await callWithUser(users[0]!);
        assert.equal(activeRes.res.status, 200);
        const activeSubDto = activeRes.body.data?.subscriptionOverview as {
            status: string;
            planName: string;
            remainingDays: number;
            canRenew: boolean;
        };
        assert.equal(activeSubDto.status, "active");
        assert.equal(activeSubDto.planName, "Global Admin Monthly");
        assert.equal(activeSubDto.remainingDays, 10);
        assert.equal(activeSubDto.canRenew, true);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test("GetAdminDashboardUseCase aggregates IST charts, mutually exclusive mechanic statuses, earnings, activity order & optional complaints", async () => {
    const adminId = oid();
    const customerId = oid();
    const mechanicId = oid();
    const appId = oid();
    const emId = oid();
    const bkId = oid();
    const cmpId = oid();

    // 2026-12-01T01:00:00+05:30 = 2026-11-30T19:30:00Z -> Dec 2026 in IST
    const nowIst = new Date("2026-12-15T12:00:00+05:30");

    const users = [
        makeUser(adminId, "admin", ["admin"], { fullName: "Priya Admin" }),
        makeUser(customerId, "user", ["user"], { fullName: "Ravi Customer" }),
        makeUser(mechanicId, "mechanic", ["user", "mechanic"], {
            fullName: "Karthik Mechanic",
        }),
    ];

    const { repo, callLog } = createFakeRepo({
        customerStats: {
            totalCustomers: 42,
            activeCustomers: 39,
            blockedCustomers: 3,
            recentCustomerSignupsLast30Days: 8,
        },
        mechanicStats: {
            approvedMechanics: 15,
            onlineAvailable: 5,
            busy: 3,
            offline: 4,
            suspended: 2,
            permanentlyBanned: 1,
            staleOnlineIgnoredCount: 1,
        },
        applicationStats: {
            pending: 4,
            underReview: 2,
            changesRequested: 1,
            approved: 15,
            rejected: 3,
            totalSubmitted: 25,
        },
        emergencyStats: {
            total: 18,
            searching: 2,
            pending: 1,
            assigned: 2,
            onTheWay: 1,
            arrived: 1,
            completed: 9,
            cancelled: 2,
            active: 7,
            unassignedAttentionCount: 1,
            statusBreakdown: {
                pending: 1,
                searching: 2,
                assigned: 2,
                on_the_way: 1,
                arrived: 1,
                completed: 9,
                cancelled: 2,
            },
        },
        scheduledStats: {
            todayConfirmed: 3,
            upcomingConfirmed: 5,
            inProgress: 2,
            completed: 20,
            cancelled: 1,
            overdueAttentionCount: 1,
            statusBreakdown: {
                confirmed: 8,
                in_progress: 2,
                completed: 20,
                cancelled: 1,
                expired: 4,
                pending_payment: 2,
            },
        },
        serviceActivity: [
            { monthKey: "2026-08", scheduledBookings: 6, emergencyRequests: 3 },
            { monthKey: "2026-12", scheduledBookings: 10, emergencyRequests: 5 },
        ],
        commissionOverview: {
            walletExists: true,
            ownerKey: "SYSTEM:ADMIN_POOL",
            currency: "INR",
            availableBalancePaise: 40000,
            pendingBalancePaise: 8000,
            totalServiceEarningsPaise: 80000,
            currentMonthEarningsPaise: 12000,
            monthlyHistory: [
                {
                    monthKey: "2026-10",
                    scheduledCommissionPaise: 8000,
                    emergencyCommissionPaise: 0,
                    totalCommissionPaise: 8000,
                },
                {
                    monthKey: "2026-12",
                    scheduledCommissionPaise: 12000,
                    emergencyCommissionPaise: 0,
                    totalCommissionPaise: 12000,
                },
            ],
        },
        recentRecords: {
            applications: [
                {
                    applicationId: appId,
                    userId: mechanicId,
                    workshopName: "Apex Garage",
                    status: "pending",
                    occurredAt: new Date("2026-12-15T05:00:00Z"),
                },
            ],
            emergencies: [
                {
                    requestId: emId,
                    customerId,
                    mechanicId,
                    issueTitle: "Flat Tyre on NH47",
                    issueCategory: "flat_tyre",
                    status: "on_the_way",
                    occurredAt: new Date("2026-12-15T06:00:00Z"),
                },
            ],
            bookings: [
                {
                    bookingId: bkId,
                    customerId,
                    mechanicId,
                    serviceType: "Full Inspection",
                    scheduledDateDayKey: "2026-12-15",
                    slot: "morning",
                    status: "confirmed",
                    occurredAt: new Date("2026-12-15T04:00:00Z"),
                },
            ],
            complaints: [
                {
                    complaintId: cmpId,
                    complaintRef: "CMP-ABC123",
                    customerId,
                    mechanicId,
                    serviceType: "scheduled",
                    status: "pending",
                    occurredAt: new Date("2026-12-15T06:30:00Z"),
                },
            ],
        },
    });

    const userRepo = makeFakeUserRepo(users, callLog.findByIdsArgs);
    const subUseCase: IGetMyAdminSubscriptionUseCase = {
        async execute() {
            return {
                status: "active",
                planName: "Annual Global Admin",
                startsAt: new Date("2026-01-01T00:00:00Z"),
                expiresAt: new Date("2027-01-01T00:00:00Z"),
                remainingDays: 17,
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                canAccessAdmin: true,
                subscription: null,
                eligibility: { canPurchaseInitial: false, canRenew: true },
                latestPayment: null,
            };
        },
    };
    const complaintRepo: Pick<IComplaintRepository, "getAdminStats"> = {
        async getAdminStats() {
            return {
                total: 12,
                pending: 3,
                underReview: 2,
                awaitingMechanicResponse: 1,
                substantiated: 4,
                dismissed: 2,
            };
        },
    };

    const useCase = new GetAdminDashboardUseCase(
        repo,
        userRepo,
        subUseCase,
        complaintRepo,
        () => nowIst
    );

    const dto = await useCase.execute(adminId);

    // Summary & IST dates
    assert.equal(dto.summary.totalCustomers, 42);
    assert.equal(dto.summary.approvedMechanics, 15);
    assert.equal(dto.summary.onlineMechanics, 5);
    assert.equal(dto.summary.activeEmergencies, 7);
    assert.equal(dto.summary.todaysScheduledBookings, 3);
    assert.equal(dto.summary.pendingApplications, 6);
    assert.equal(dto.summary.pendingComplaints, 3);

    // Verify IST boundaries (Dec 15 00:00+05:30 = Dec 14 18:30Z)
    assert.equal(
        callLog.todayStartIstArg?.toISOString(),
        "2026-12-14T18:30:00.000Z"
    );
    assert.equal(
        callLog.tomorrowStartIstArg?.toISOString(),
        "2026-12-15T18:30:00.000Z"
    );

    // Six chronological months Jul..Dec 2026 with zero-filled gaps
    assert.deepEqual(
        dto.serviceActivity.map((m) => m.monthKey),
        ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
    );
    assert.equal(dto.serviceActivity[0]!.scheduledBookings, 0);
    assert.equal(dto.serviceActivity[1]!.scheduledBookings, 6);
    assert.equal(dto.serviceActivity[5]!.emergencyRequests, 5);

    assert.deepEqual(
        dto.earningsHistory.map((m) => m.monthKey),
        ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
    );
    assert.equal(dto.earningsHistory[3]!.scheduledCommissionPaise, 8000);
    assert.equal(dto.earningsHistory[5]!.totalCommissionPaise, 12000);

    // Mutually exclusive distribution sum equals approvedMechanics
    const distSum = dto.mechanicOverview.distribution.reduce(
        (sum, slice) => sum + slice.count,
        0
    );
    assert.equal(distSum, dto.mechanicOverview.approvedMechanics);

    // Recent activity descending order & single batch user lookup
    assert.equal(callLog.findByIdsArgs.length, 1);
    assert.equal(dto.recentActivity.length, 4);
    assert.equal(dto.recentActivity[0]!.type, "customer_complaint");
    assert.equal(dto.recentActivity[1]!.type, "emergency_request");
    assert.equal(dto.recentActivity[2]!.type, "mechanic_application");
    assert.equal(dto.recentActivity[3]!.type, "scheduled_booking");

    // Complaint overview populated
    assert.equal(dto.complaintOverview?.recentlyResolved, 6);

    // Optional complaint repository omitted -> complaintOverview omitted cleanly
    const useCaseNoComplaints = new GetAdminDashboardUseCase(
        repo,
        userRepo,
        subUseCase,
        undefined,
        () => nowIst
    );
    const dtoNoComplaints = await useCaseNoComplaints.execute(adminId);
    assert.equal(dtoNoComplaints.complaintOverview, undefined);
    assert.equal(
        dtoNoComplaints.requiresAttention.some((a) => a.id === "open-complaints"),
        false
    );
});

test("GetAdminDashboardUseCase propagates repository errors without mutating data and handles empty stats", async () => {
    const adminId = oid();
    const { repo: emptyRepo, callLog } = createFakeRepo({});
    const userRepo = makeFakeUserRepo(
        [makeUser(adminId, "admin", ["admin"])],
        callLog.findByIdsArgs
    );
    const subUseCase: IGetMyAdminSubscriptionUseCase = {
        async execute() {
            return {
                status: "grandfathered",
                remainingDays: 0,
                isGrandfatheredAdmin: true,
                adminSuspended: false,
                canAccessAdmin: true,
                subscription: null,
                eligibility: { canPurchaseInitial: false, canRenew: false },
                latestPayment: null,
            };
        },
    };

    const emptyDto = await new GetAdminDashboardUseCase(
        emptyRepo,
        userRepo,
        subUseCase
    ).execute(adminId);
    assert.equal(emptyDto.summary.totalCustomers, 0);
    assert.equal(emptyDto.serviceActivity.length, 6);
    assert.equal(emptyDto.earningsHistory.length, 6);
    assert.equal(emptyDto.recentActivity.length, 0);

    const { repo: failingRepo } = createFakeRepo({
        failOnMethod: "getAdminCommissionOverview",
    });
    await assert.rejects(
        () =>
            new GetAdminDashboardUseCase(
                failingRepo,
                userRepo,
                subUseCase
            ).execute(adminId),
        /Simulated failure in getAdminCommissionOverview/
    );
});
