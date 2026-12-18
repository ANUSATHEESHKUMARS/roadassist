import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";

import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import { GetUserDashboardUseCase } from "../src/application/useCase/user/GetUserDashboardUseCase.js";
import type {
    IUserBookingDashboardRepository,
} from "../src/domain/repositories/IBookingRepository.js";
import type {
    IUserEmergencyDashboardRepository,
} from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type {
    CustomerEmergencyExpenseSummary,
    IEmergencyCustomerPaymentReadRepository,
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyRepairRepository,
} from "../src/domain/repositories/IEmergencyWorkflowRepositories.js";
import type {
    CustomerScheduledExpenseSummary,
    IUserPaymentDashboardRepository,
} from "../src/domain/repositories/IPaymentRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IUserVehicleDashboardRepository } from "../src/domain/repositories/IVehicleRepository.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import {
    EmergencyEstimate,
    EmergencyInspection,
    EmergencyPayment,
    EmergencyRepair,
} from "../src/domain/User/entities/EmergencyWorkflow.js";
import { Payment } from "../src/domain/User/entities/Payment.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import type { BookingSlot, BookingStatus } from "../src/domain/User/Types/BookingTypes.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.js";
import { JwtTokenService } from "../src/infrastructure/services/JwtTokenService.js";
import { UserDashboardController } from "../src/presentation/controllers/user/UserDashboardController.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";
import { parseIndiaDateKeyToDate } from "../src/shared/utils/timezone.js";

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
    activeRole: UserRole = "user",
    roles: UserRole[] = [activeRole],
    status: "active" | "blocked" = "active",
    fullName = "Anu Customer"
): User {
    return new User(
        fullName,
        `${id}@roadassist.test`,
        "9876543210",
        undefined,
        roles,
        id,
        undefined,
        "LOCAL",
        status,
        activeRole
    );
}

interface DashboardFixture {
    vehicles?: Vehicle[];
    bookings?: Booking[];
    emergencies?: EmergencyRequest[];
    scheduledPayments?: Payment[];
    emergencyPayments?: EmergencyPayment[];
    users?: User[];
    inspections?: EmergencyInspection[];
    estimates?: EmergencyEstimate[];
    repairs?: EmergencyRepair[];
    signedUrls?: Record<string, string | Error>;
    now?: Date;
}

function createDashboardRepos(fixture: DashboardFixture) {
    const vehicles = fixture.vehicles ?? [];
    const bookings = fixture.bookings ?? [];
    const emergencies = fixture.emergencies ?? [];
    const scheduledPayments = fixture.scheduledPayments ?? [];
    const emergencyPayments = fixture.emergencyPayments ?? [];
    const users = fixture.users ?? [];
    const inspections = fixture.inspections ?? [];
    const estimates = fixture.estimates ?? [];
    const repairs = fixture.repairs ?? [];

    let mutationsCount = 0;

    const slotWeight = (slot: BookingSlot): number => {
        if (slot === "morning") return 1;
        if (slot === "full_day") return 2;
        return 3;
    };

    const vehicleRepo: IUserVehicleDashboardRepository = {
        async countByUserId(userId: string) {
            return vehicles.filter((v) => v.userId === userId).length;
        },
        async findPreviewByUserId(userId: string, limit: number) {
            return vehicles
                .filter((v) => v.userId === userId)
                .slice(-limit)
                .reverse();
        },
        async findByIds(vehicleIds: string[]) {
            return vehicles.filter((v) => v.id && vehicleIds.includes(v.id));
        },
    };

    const bookingRepo: IUserBookingDashboardRepository = {
        async countScheduledByUserId(userId: string, statuses: BookingStatus[]) {
            return bookings.filter(
                (b) =>
                    b.userId === userId &&
                    b.bookingType === "scheduled" &&
                    statuses.includes(b.status)
            ).length;
        },
        async findActiveScheduledByUserId(userId: string, limit: number) {
            return bookings
                .filter(
                    (b) =>
                        b.userId === userId &&
                        b.bookingType === "scheduled" &&
                        ["confirmed", "in_progress"].includes(b.status)
                )
                .sort((a, b) => {
                    const diff = a.scheduledDate.getTime() - b.scheduledDate.getTime();
                    if (diff !== 0) return diff;
                    const slotDiff = slotWeight(a.slot) - slotWeight(b.slot);
                    if (slotDiff !== 0) return slotDiff;
                    return (a.id ?? "").localeCompare(b.id ?? "");
                })
                .slice(0, limit);
        },
        async findUpcomingScheduledByUserId(
            userId: string,
            fromDate: Date,
            limit: number
        ) {
            return bookings
                .filter(
                    (b) =>
                        b.userId === userId &&
                        b.bookingType === "scheduled" &&
                        b.status === "confirmed" &&
                        b.scheduledDate.getTime() >= fromDate.getTime()
                )
                .sort((a, b) => {
                    const diff = a.scheduledDate.getTime() - b.scheduledDate.getTime();
                    if (diff !== 0) return diff;
                    const slotDiff = slotWeight(a.slot) - slotWeight(b.slot);
                    if (slotDiff !== 0) return slotDiff;
                    return (a.id ?? "").localeCompare(b.id ?? "");
                })
                .slice(0, limit);
        },
        async findRecentScheduledActivityByUserId(userId: string, limit: number) {
            const mine = bookings.filter(
                (b) => b.userId === userId && b.bookingType === "scheduled"
            );
            const byCreated = [...mine]
                .sort(
                    (a, b) =>
                        (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
                )
                .slice(0, limit);
            const byCompleted = mine
                .filter((b) => b.status === "completed" && b.completedAt)
                .sort(
                    (a, b) =>
                        (b.completedAt?.getTime() ?? 0) -
                        (a.completedAt?.getTime() ?? 0)
                )
                .slice(0, limit);
            const seen = new Set<string>();
            return [...byCreated, ...byCompleted].filter((b) => {
                if (!b.id || seen.has(b.id)) return false;
                seen.add(b.id);
                return true;
            });
        },
    };

    const emergencyRepo: IUserEmergencyDashboardRepository = {
        async findActiveByUserId(userId: string) {
            return (
                emergencies.find(
                    (e) =>
                        e.userId === userId &&
                        ["pending", "searching", "assigned", "on_the_way", "arrived"].includes(
                            e.status
                        )
                ) ?? null
            );
        },
        async countByUserIdAndStatuses(userId: string, statuses) {
            return emergencies.filter(
                (e) => e.userId === userId && statuses.includes(e.status)
            ).length;
        },
        async findRecentActivityByUserId(userId: string, limit: number) {
            const mine = emergencies.filter((e) => e.userId === userId);
            const byCreated = [...mine]
                .sort(
                    (a, b) =>
                        (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
                )
                .slice(0, limit);
            const byCompleted = mine
                .filter((e) => e.status === "completed" && e.completedAt)
                .sort(
                    (a, b) =>
                        (b.completedAt?.getTime() ?? 0) -
                        (a.completedAt?.getTime() ?? 0)
                )
                .slice(0, limit);
            const seen = new Set<string>();
            return [...byCreated, ...byCompleted].filter((e) => {
                if (!e.id || seen.has(e.id)) return false;
                seen.add(e.id);
                return true;
            });
        },
    };

    const formatIstMonthKey = (date: Date): string => {
        const parts = new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
        }).formatToParts(date);
        const year = parts.find((p) => p.type === "year")?.value ?? "2026";
        const month = parts.find((p) => p.type === "month")?.value ?? "01";
        return `${year}-${month}`;
    };

    const paymentRepo: IUserPaymentDashboardRepository = {
        async getCustomerExpenseSummary(
            userId: string,
            startDate: Date,
            endExclusiveDate: Date
        ): Promise<CustomerScheduledExpenseSummary> {
            const mine = scheduledPayments.filter((p) => p.userId === userId);
            const paid = mine.filter((p) => p.status === "paid");
            const pendingRefunds = mine.filter((p) =>
                ["refund_requested", "refund_pending"].includes(p.status)
            );
            const monthlyMap = new Map<string, number>();
            for (const p of paid) {
                if (
                    p.paidAt &&
                    p.paidAt.getTime() >= startDate.getTime() &&
                    p.paidAt.getTime() < endExclusiveDate.getTime()
                ) {
                    const key = formatIstMonthKey(p.paidAt);
                    monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + p.amountPaise);
                }
            }

            return {
                settledTotalPaise: paid.reduce((acc, p) => acc + p.amountPaise, 0),
                monthlyTotals: Array.from(monthlyMap.entries()).map(
                    ([monthKey, totalPaise]) => ({ monthKey, totalPaise })
                ),
                pendingRefundCount: pendingRefunds.length,
                pendingRefundPaise: pendingRefunds.reduce(
                    (acc, p) => acc + p.amountPaise,
                    0
                ),
            };
        },
        async findRecentCustomerActivity(userId: string, limit: number) {
            return scheduledPayments
                .filter((p) => p.userId === userId)
                .slice(0, limit);
        },
    };

    const emergencyPaymentRepo: IEmergencyCustomerPaymentReadRepository = {
        async findLatestByEmergencyRequestId(requestId: string) {
            return (
                emergencyPayments
                    .filter((p) => p.emergencyRequestId === requestId)
                    .at(-1) ?? null
            );
        },
        async getCustomerExpenseSummary(
            customerId: string,
            startDate: Date,
            endExclusiveDate: Date
        ): Promise<CustomerEmergencyExpenseSummary> {
            const mine = emergencyPayments.filter(
                (p) => p.customerId === customerId
            );
            const paid = mine.filter((p) => p.status === "paid");
            const monthlyMap = new Map<string, number>();
            for (const p of paid) {
                if (
                    p.paidAt &&
                    p.paidAt.getTime() >= startDate.getTime() &&
                    p.paidAt.getTime() < endExclusiveDate.getTime()
                ) {
                    const key = formatIstMonthKey(p.paidAt);
                    monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + p.amountPaise);
                }
            }

            return {
                settledTotalPaise: paid.reduce((acc, p) => acc + p.amountPaise, 0),
                monthlyTotals: Array.from(monthlyMap.entries()).map(
                    ([monthKey, totalPaise]) => ({ monthKey, totalPaise })
                ),
                reconciliationCount: mine.filter(
                    (p) => p.status === "requires_reconciliation"
                ).length,
            };
        },
        async findRecentCustomerActivity(customerId: string, limit: number) {
            return emergencyPayments
                .filter((p) => p.customerId === customerId)
                .slice(0, limit);
        },
    };

    const userRepo: IUserRepository = {
        async save(u) {
            mutationsCount += 1;
            return u;
        },
        async findbyemail() {
            return null;
        },
        async findAll() {
            return users;
        },
        async createGoogleUser() {
            throw new Error("unused");
        },
        async findById(id) {
            return users.find((u) => u.userId === id) ?? null;
        },
        async updateStatus() {
            mutationsCount += 1;
            return null;
        },
        async updatePassword() {
            mutationsCount += 1;
            return null;
        },
        async addRole() {
            mutationsCount += 1;
            return null;
        },
        async updateActiveRole() {
            mutationsCount += 1;
            return null;
        },
        async findByIds(ids) {
            return users.filter((u) => u.userId && ids.includes(u.userId));
        },
        async findIdsByNameSearch() {
            return [];
        },
    };

    const fileStorage: IFileStorageService = {
        async upload() {
            mutationsCount += 1;
            return "";
        },
        async getUrl(key: string) {
            const mapped = fixture.signedUrls?.[key];
            if (mapped instanceof Error) {
                throw mapped;
            }
            if (typeof mapped === "string") {
                return mapped;
            }
            return `https://cdn.roadassist.test/${key}?sig=signed`;
        },
        async delete() {
            mutationsCount += 1;
        },
    };

    const inspectionRepo: IEmergencyInspectionRepository = {
        async create(i) {
            return i;
        },
        async findByEmergencyRequestId(reqId) {
            return (
                inspections.find((i) => i.emergencyRequestId === reqId) ?? null
            );
        },
        async updateWithStatusGuard() {
            return null;
        },
    };

    const estimateRepo: IEmergencyEstimateRepository = {
        async create(e) {
            return e;
        },
        async findById() {
            return null;
        },
        async findAllByEmergencyRequestId(reqId) {
            return estimates.filter((e) => e.emergencyRequestId === reqId);
        },
        async findLatestByEmergencyRequestId(reqId) {
            return (
                estimates.filter((e) => e.emergencyRequestId === reqId).at(-1) ??
                null
            );
        },
        async updateStatusWithGuard() {
            return null;
        },
        async markRejectedRevisionsSuperseded() {
            return 0;
        },
    };

    const repairRepo: IEmergencyRepairRepository = {
        async create(r) {
            return r;
        },
        async findByEmergencyRequestId(reqId) {
            return repairs.find((r) => r.emergencyRequestId === reqId) ?? null;
        },
        async appendProgressLog() {
            return null;
        },
        async updateStatusWithGuard() {
            return null;
        },
    };

    const useCase = new GetUserDashboardUseCase(
        vehicleRepo,
        bookingRepo,
        emergencyRepo,
        paymentRepo,
        emergencyPaymentRepo,
        userRepo,
        fileStorage,
        inspectionRepo,
        estimateRepo,
        repairRepo,
        () => fixture.now ?? new Date("2026-02-15T10:00:00+05:30")
    );

    return {
        useCase,
        vehicleRepo,
        bookingRepo,
        emergencyRepo,
        paymentRepo,
        emergencyPaymentRepo,
        userRepo,
        fileStorage,
        didMutate: () => mutationsCount > 0,
    };
}

test("GET /api/user/dashboard enforces auth, user activeRole, blocked status, client userId isolation, and private no-store cache headers", async () => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "dashboard-test-access-secret";
    process.env.REFRESH_TOKEN_SECRET_KEY = "dashboard-test-refresh-secret";

    const normalUserId = oid();
    const otherUserId = oid();
    const mechanicUserId = oid();
    const adminUserId = oid();
    const superAdminUserId = oid();
    const blockedUserId = oid();

    const users = [
        makeUser(normalUserId, "user", ["user"], "active", "Normal Driver"),
        makeUser(otherUserId, "user", ["user"], "active", "Other Driver"),
        makeUser(mechanicUserId, "mechanic", ["user", "mechanic"], "active"),
        makeUser(adminUserId, "admin", ["user", "admin"], "active"),
        makeUser(superAdminUserId, "superadmin", ["superadmin"], "active"),
        makeUser(blockedUserId, "user", ["user"], "blocked"),
    ];

    const otherVehicle = new Vehicle(
        otherUserId,
        "KL-01-XX-9999",
        "car",
        "Kia",
        "Seltos",
        2024,
        "petrol",
        "Black",
        "vehicles/other-secret.jpg",
        "private/other-insurance.pdf",
        "private/other-puc.pdf",
        oid()
    );

    const { useCase, userRepo, didMutate } = createDashboardRepos({
        users,
        vehicles: [otherVehicle],
    });

    const tokenService = new JwtTokenService();
    const controller = new UserDashboardController(useCase);

    const app = express();
    app.use(cookieParser());
    app.get(
        "/api/user/dashboard",
        authMiddleware(tokenService, userRepo),
        authorizeRoles("user"),
        asyncHandler(controller.getDashboard)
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

        // Unauthenticated -> 401
        const unauthRes = await fetch(`${baseUrl}/api/user/dashboard`);
        assert.equal(unauthRes.status, 401);

        // Non-user active roles -> 403
        for (const nonUser of [
            users[2]!,
            users[3]!,
            users[4]!,
        ]) {
            const res = await fetch(`${baseUrl}/api/user/dashboard`, {
                headers: { cookie: makeCookie(nonUser) },
            });
            assert.equal(res.status, 403, `Expected 403 for role ${nonUser.activeRole}`);
        }

        // Blocked user -> 403
        const blockedRes = await fetch(`${baseUrl}/api/user/dashboard`, {
            headers: { cookie: makeCookie(users[5]!) },
        });
        assert.equal(blockedRes.status, 403);

        // Attempted client-supplied userId override must NOT expose otherUserId data
        const okRes = await fetch(
            `${baseUrl}/api/user/dashboard?userId=${otherUserId}`,
            {
                headers: { cookie: makeCookie(users[0]!) },
            }
        );
        assert.equal(okRes.status, 200);
        assert.equal(
            okRes.headers.get("cache-control"),
            "no-store, no-cache, must-revalidate, private"
        );
        assert.equal(okRes.headers.get("pragma"), "no-cache");

        const payload = (await okRes.json()) as {
            success: boolean;
            data: {
                summary: { totalVehicles: number; settledExpensesPaise: number };
                vehicles: unknown[];
                monthlyExpenses: Array<{ settledExpensesPaise: number }>;
            };
        };
        assert.equal(payload.success, true);
        assert.equal(payload.data.summary.totalVehicles, 0);
        assert.equal(payload.data.summary.settledExpensesPaise, 0);
        assert.equal(payload.data.vehicles.length, 0);
        assert.equal(payload.data.monthlyExpenses.length, 6);
        assert.ok(
            payload.data.monthlyExpenses.every((m) => m.settledExpensesPaise === 0)
        );
        assert.equal(didMutate(), false);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test("GetUserDashboardUseCase computes booking counts, upcoming slot sorting, completed services, vehicles, and excludes private data", async () => {
    const userId = oid();
    const otherUserId = oid();
    const mechanicId = oid();
    const users = [
        makeUser(userId, "user"),
        makeUser(mechanicId, "mechanic", ["user", "mechanic"], "active", "Ramesh Mechanic"),
    ];

    const vehicles = Array.from({ length: 5 }, (_, idx) =>
        new Vehicle(
            userId,
            `KL-07-AA-000${idx + 1}`,
            idx === 4 ? "ev" : "car",
            `Brand${idx + 1}`,
            `Model${idx + 1}`,
            2020 + idx,
            idx === 4 ? "electric" : "petrol",
            "Blue",
            idx === 3 ? "vehicles/broken.jpg" : `vehicles/v${idx + 1}.jpg`,
            `private/ins-${idx + 1}.pdf`,
            `private/puc-${idx + 1}.pdf`,
            `veh_${idx + 1}`
        )
    );
    const otherVehicle = new Vehicle(
        otherUserId,
        "KL-99-ZZ-9999",
        "car",
        "OtherBrand",
        "OtherModel",
        2025,
        "diesel",
        "Red",
        undefined,
        undefined,
        undefined,
        "veh_other"
    );

    const makeBooking = (
        id: string,
        dayKey: string,
        slot: BookingSlot,
        status: BookingStatus,
        bookingType: "scheduled" | "emergency" = "scheduled"
    ) =>
        Booking.create({
            id,
            userId,
            vehicleId: "veh_1",
            mechanicId,
            bookingType,
            serviceType: `Service ${id}`,
            serviceAddress: "Secret Home Address 123",
            scheduledDate: parseIndiaDateKeyToDate(dayKey),
            slot,
            bookingAmount: 800,
            status,
            createdAt: new Date("2026-02-01T10:00:00Z"),
            ...(status === "completed"
                ? { completedAt: new Date("2026-02-10T10:00:00Z") }
                : {}),
        });

    const bookings = [
        // Overdue confirmed (excluded from upcoming, included in active)
        makeBooking("b_overdue", "2026-02-10", "morning", "confirmed"),
        // In progress (excluded from upcoming, included in active)
        makeBooking("b_progress", "2026-02-15", "morning", "in_progress"),
        // Upcoming today / future confirmed (morning < full_day < afternoon ordering)
        makeBooking("b_today_afternoon", "2026-02-15", "afternoon", "confirmed"),
        makeBooking("b_today_fullday", "2026-02-15", "full_day", "confirmed"),
        makeBooking("b_today_morning", "2026-02-15", "morning", "confirmed"),
        makeBooking("b_tomorrow", "2026-02-16", "morning", "confirmed"),
        // Excluded statuses from active bookings
        makeBooking("b_pending_pay", "2026-02-17", "morning", "pending_payment"),
        makeBooking("b_pending", "2026-02-17", "afternoon", "pending"),
        makeBooking("b_accepted", "2026-02-18", "morning", "accepted"),
        makeBooking("b_rejected", "2026-02-18", "morning", "rejected"),
        makeBooking("b_cancelled", "2026-02-18", "morning", "cancelled"),
        makeBooking("b_expired", "2026-02-18", "morning", "expired"),
        // Completed scheduled
        makeBooking("b_done_1", "2026-02-01", "morning", "completed"),
        // Unrelated bookingType (must not count as scheduled active or completed scheduled)
        makeBooking("b_emerg_type", "2026-02-15", "morning", "completed", "emergency"),
    ];

    const emergencies = [
        new EmergencyRequest(
            userId,
            "veh_1",
            { latitude: 9.9, longitude: 76.2, address: "Private Roadside" },
            "battery",
            "Battery Dead",
            undefined,
            [],
            "completed",
            mechanicId,
            [],
            "em_done_1",
            new Date("2026-02-05T10:00:00Z"),
            new Date("2026-02-05T12:00:00Z"),
            undefined,
            undefined,
            undefined,
            new Date("2026-02-05T12:00:00Z")
        ),
    ];

    const { useCase } = createDashboardRepos({
        users,
        vehicles: [...vehicles, otherVehicle],
        bookings,
        emergencies,
        signedUrls: {
            "vehicles/broken.jpg": new Error("S3 unavailable"),
        },
        now: new Date("2026-02-15T12:00:00+05:30"),
    });

    const result = await useCase.execute(userId);

    // Total vehicles count from count query
    assert.equal(result.summary.totalVehicles, 5);
    // Active scheduled: confirmed (5) + in_progress (1) = 6 (excludes pending_payment/pending/accepted/completed)
    assert.equal(result.summary.activeScheduledBookings, 6);
    assert.equal(result.summary.completedScheduledServices, 1);
    assert.equal(result.summary.completedEmergencyServices, 1);
    assert.equal(result.summary.totalCompletedServices, 2);

    // Upcoming appointments: max 3, excludes overdue & in_progress, sorted ascending by date & slot
    assert.deepEqual(
        result.upcomingBookings.map((b) => b.bookingId),
        ["b_today_morning", "b_today_fullday", "b_today_afternoon"]
    );
    assert.equal(result.upcomingBookings[0]?.mechanic?.fullName, "Ramesh Mechanic");
    assert.equal(
        Object.prototype.hasOwnProperty.call(
            result.upcomingBookings[0]?.mechanic ?? {},
            "email"
        ),
        false
    );
    assert.equal(
        Object.prototype.hasOwnProperty.call(
            result.upcomingBookings[0]?.mechanic ?? {},
            "phoneNumber"
        ),
        false
    );

    // Active booking summary flags overdue confirmed bookings clearly
    const overdueEntry = result.activeBookings.find(
        (b) => b.bookingId === "b_overdue"
    );
    assert.equal(overdueEntry?.isOverdue, true);

    // Compact vehicles preview: max 4, handles S3 signing failure gracefully, omits certs
    assert.equal(result.vehicles.length, 4);
    assert.equal(
        result.vehicles.find((v) => v.vehicleId === "veh_4")?.vehicleImageUrl,
        undefined
    );
    assert.ok(
        result.vehicles
            .find((v) => v.vehicleId === "veh_5")
            ?.vehicleImageUrl?.startsWith("https://")
    );
    const firstVehJson = JSON.stringify(result.vehicles[0]);
    assert.equal(firstVehJson.includes("insuranceCertificateImage"), false);
    assert.equal(firstVehJson.includes("pucCertificateImage"), false);
    assert.equal(firstVehJson.includes("private/"), false);
});

test("GetUserDashboardUseCase computes integer paise expenses, six-month IST year-transition analytics, and accurate recent activity", async () => {
    const userId = oid();
    const mechanicId = oid();
    const users = [makeUser(userId, "user"), makeUser(mechanicId, "mechanic")];

    const scheduledPayments = [
        // 2025-12 in IST (Nov 30 19:00 UTC is Dec 1 00:30 IST!) -> verifies IST boundary
        Payment.create({
            id: "sp_1",
            bookingId: "bk_1",
            userId,
            mechanicId,
            amount: 800,
            amountPaise: 80000,
            currency: "INR",
            razorpayOrderId: "order_1",
            status: "paid",
            idempotencyKey: "k_1",
            paidAt: new Date("2025-11-30T19:00:00Z"),
        }),
        // Pending / Failed / Refunded / Refund requested -> excluded from settled expenses
        Payment.create({
            id: "sp_pending",
            bookingId: "bk_2",
            userId,
            mechanicId,
            amount: 800,
            amountPaise: 80000,
            currency: "INR",
            razorpayOrderId: "order_2",
            status: "pending",
            idempotencyKey: "k_2",
        }),
        Payment.create({
            id: "sp_failed",
            bookingId: "bk_3",
            userId,
            mechanicId,
            amount: 800,
            amountPaise: 80000,
            currency: "INR",
            razorpayOrderId: "order_3",
            status: "failed",
            idempotencyKey: "k_3",
        }),
        Payment.create({
            id: "sp_refunded",
            bookingId: "bk_4",
            userId,
            mechanicId,
            amount: 800,
            amountPaise: 80000,
            currency: "INR",
            razorpayOrderId: "order_4",
            status: "refunded",
            idempotencyKey: "k_4",
            paidAt: new Date("2026-02-01T08:00:00Z"),
            refundedAt: new Date("2026-02-02T09:00:00Z"),
        }),
        Payment.create({
            id: "sp_req_refund",
            bookingId: "bk_5",
            userId,
            mechanicId,
            amount: 800,
            amountPaise: 80000,
            currency: "INR",
            razorpayOrderId: "order_5",
            status: "refund_requested",
            idempotencyKey: "k_5",
        }),
    ];

    const emergencyPayments = [
        new EmergencyPayment({
            id: "ep_1",
            emergencyRequestId: "em_1",
            estimateId: "est_1",
            estimateRevision: 1,
            customerId: userId,
            mechanicId,
            amount: 1250,
            amountPaise: 125050,
            currency: "INR",
            razorpayOrderId: "eorder_1",
            status: "paid",
            idempotencyKey: "ek_1",
            paidAt: new Date("2026-01-15T10:00:00Z"),
        }),
        // Requires reconciliation -> excluded from settled total, counted in notices
        new EmergencyPayment({
            id: "ep_recon",
            emergencyRequestId: "em_2",
            estimateId: "est_2",
            estimateRevision: 1,
            customerId: userId,
            mechanicId,
            amount: 999,
            amountPaise: 99900,
            currency: "INR",
            razorpayOrderId: "eorder_2",
            status: "requires_reconciliation",
            idempotencyKey: "ek_2",
        }),
    ];

    const bookings = [
        Booking.create({
            id: "bk_1",
            userId,
            vehicleId: "veh_1",
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Periodic Maintenance",
            serviceAddress: "Kochi",
            scheduledDate: parseIndiaDateKeyToDate("2026-02-01"),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            createdAt: new Date("2026-01-25T10:00:00Z"),
            completedAt: new Date("2026-02-03T10:00:00Z"),
        }),
    ];

    const emergencies = [
        new EmergencyRequest(
            userId,
            "veh_1",
            { latitude: 10.0, longitude: 76.3 },
            "engine",
            "Engine Stall",
            undefined,
            [],
            "completed",
            mechanicId,
            [],
            "em_1",
            new Date("2026-02-04T10:00:00Z"),
            new Date("2026-02-04T12:00:00Z"),
            undefined,
            undefined,
            undefined,
            new Date("2026-02-05T10:00:00Z")
        ),
    ];

    const { useCase } = createDashboardRepos({
        users,
        bookings,
        emergencies,
        scheduledPayments,
        emergencyPayments,
        now: new Date("2026-02-15T10:00:00+05:30"),
    });

    const result = await useCase.execute(userId);

    // Total settled expenses: 80000 (scheduled) + 125050 (emergency) = 205050 paise
    assert.equal(result.summary.settledExpensesPaise, 205050);
    assert.equal(result.paymentNotices.pendingRefundCount, 1);
    assert.equal(result.paymentNotices.pendingRefundPaise, 80000);
    assert.equal(result.paymentNotices.reconciliationCount, 1);

    // 6-month chronological order across year boundary (2025-09 -> 2026-02)
    assert.deepEqual(
        result.monthlyExpenses.map((m) => m.monthKey),
        ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]
    );
    assert.equal(result.monthlyExpenses[3]?.scheduledExpensesPaise, 80000);
    assert.equal(result.monthlyExpenses[4]?.emergencyExpensesPaise, 125050);
    assert.equal(result.monthlyExpenses[5]?.settledExpensesPaise, 0);

    // Recent activity: max 5, descending by actual event timestamp,
    // preserves paidAt event for subsequently refunded payment + records refund event
    assert.equal(result.recentActivity.length, 5);
    assert.deepEqual(
        result.recentActivity.map((a) => a.id),
        [
            "emergency_completed:em_1",
            "emergency_created:em_1",
            "booking_completed:bk_1",
            "scheduled_payment_refunded:sp_refunded",
            "scheduled_payment_paid:sp_refunded",
        ]
    );
});

test("GetUserDashboardUseCase returns sanitized active emergency workflow stage and propagates repository errors", async () => {
    const userId = oid();
    const mechanicId = oid();
    const vehicleId = oid();
    const reqId = oid();

    const users = [
        makeUser(userId, "user"),
        makeUser(mechanicId, "mechanic", ["user", "mechanic"], "active", "Suresh Mechanic"),
    ];
    const vehicle = new Vehicle(
        userId,
        "KL-07-MM-1111",
        "car",
        "Toyota",
        "Innova",
        2022,
        "diesel",
        "White",
        undefined,
        undefined,
        undefined,
        vehicleId
    );
    const activeEmergency = new EmergencyRequest(
        userId,
        vehicleId,
        { latitude: 9.93, longitude: 76.26, address: "Private Lat/Lng Street" },
        "brake",
        "Brake Failure",
        undefined,
        [],
        "arrived",
        mechanicId,
        [],
        reqId,
        new Date("2026-02-15T09:00:00+05:30")
    );
    const estimate = new EmergencyEstimate({
        id: oid(),
        emergencyRequestId: reqId,
        customerId: userId,
        inspectionId: oid(),
        mechanicId,
        revision: 1,
        inspectionCharge: 300,
        items: [],
        partsTotal: 0,
        labourTotal: 500,
        additionalTotal: 0,
        totalAmount: 800,
        status: "submitted",
        submittedAt: new Date("2026-02-15T09:30:00+05:30"),
    });

    const { useCase } = createDashboardRepos({
        users,
        vehicles: [vehicle],
        emergencies: [activeEmergency],
        estimates: [estimate],
    });

    const res = await useCase.execute(userId);
    assert.ok(res.activeEmergency);
    assert.equal(res.activeEmergency?.requestId, reqId);
    assert.equal(res.activeEmergency?.status, "arrived");
    assert.equal(res.activeEmergency?.workflowStage, "estimate_submitted");
    assert.equal(res.activeEmergency?.mechanic?.fullName, "Suresh Mechanic");
    assert.equal(res.activeEmergency?.trackingPath, `/user/emergency-requests/${reqId}`);

    const activeJson = JSON.stringify(res.activeEmergency);
    assert.equal(activeJson.includes("9.93"), false);
    assert.equal(activeJson.includes("Private Lat/Lng"), false);
    assert.equal(activeJson.includes("9876543210"), false);

    const baseFailureDeps = createDashboardRepos({
        users,
        vehicles: [vehicle],
    });
    const failingUseCase = new GetUserDashboardUseCase(
        {
            async countByUserId() {
                throw new Error("DB_CONNECTION_LOST");
            },
            async findPreviewByUserId() {
                return [];
            },
            async findByIds() {
                return [];
            },
        },
        baseFailureDeps.bookingRepo,
        baseFailureDeps.emergencyRepo,
        baseFailureDeps.paymentRepo,
        baseFailureDeps.emergencyPaymentRepo,
        baseFailureDeps.userRepo,
        baseFailureDeps.fileStorage
    );

    await assert.rejects(() => failingUseCase.execute(userId), /DB_CONNECTION_LOST/);
});

test("GetUserDashboardUseCase handles searching, assigned, on_the_way active emergencies and excludes completed/cancelled emergencies", async () => {
    const userId = oid();
    const mechanicId = oid();
    const vehicleId = oid();
    const users = [
        makeUser(userId, "user"),
        makeUser(mechanicId, "mechanic", ["user", "mechanic"], "active", "Kiran Mechanic"),
    ];
    const vehicle = new Vehicle(
        userId,
        "KL-07-CD-2222",
        "bike",
        "Yamaha",
        "MT-15",
        2023,
        "petrol",
        "Black",
        undefined,
        undefined,
        undefined,
        vehicleId
    );

    for (const status of ["searching", "assigned", "on_the_way"] as const) {
        const reqId = oid();
        const req = new EmergencyRequest(
            userId,
            vehicleId,
            { latitude: 10.1, longitude: 76.4 },
            "flat_tyre",
            "Flat Tyre",
            undefined,
            [],
            status,
            status === "searching" ? null : mechanicId,
            [],
            reqId,
            new Date("2026-02-15T08:00:00+05:30")
        );
        const { useCase } = createDashboardRepos({
            users,
            vehicles: [vehicle],
            emergencies: [req],
        });
        const out = await useCase.execute(userId);
        assert.ok(out.activeEmergency);
        assert.equal(out.activeEmergency?.status, status);
        assert.equal(out.activeEmergency?.workflowStage, status);
        if (status === "searching") {
            assert.equal(out.activeEmergency?.mechanic, null);
        } else {
            assert.equal(out.activeEmergency?.mechanic?.fullName, "Kiran Mechanic");
        }
    }

    // Completed and cancelled emergencies must yield activeEmergency = null
    for (const inactiveStatus of ["completed", "cancelled"] as const) {
        const req = new EmergencyRequest(
            userId,
            vehicleId,
            { latitude: 10.1, longitude: 76.4 },
            "flat_tyre",
            "Flat Tyre",
            undefined,
            [],
            inactiveStatus,
            mechanicId,
            [],
            oid(),
            new Date("2026-02-14T08:00:00+05:30")
        );
        const { useCase } = createDashboardRepos({
            users,
            vehicles: [vehicle],
            emergencies: [req],
        });
        const out = await useCase.execute(userId);
        assert.equal(out.activeEmergency, null);
    }
});
