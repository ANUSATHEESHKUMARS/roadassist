import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";

import {
    GetAdminEmergencyLiveLocationUseCase,
    GetAdminEmergencyServiceReportUseCase,
    GetAdminJobDetailsUseCase,
    GetAdminJobOverviewStatsUseCase,
    GetAdminJobsUseCase,
} from "../src/application/useCase/admin/AdminJobMonitoringUseCases.js";
import { AdminJobQueryValidator } from "../src/application/validators/AdminJobQueryValidator.js";
import type { IMechanicLocationStore } from "../src/application/interfaces/mechanic/IMechanicLocationStore.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type {
    AdminEmergencyJobDetailRecord,
    AdminJobAttentionThresholds,
    AdminJobListCriteria,
    AdminJobListingRow,
    AdminJobOverviewStats,
    AdminScheduledJobDetailRecord,
    IAdminJobMonitoringRepository,
} from "../src/domain/repositories/admin/IAdminJobMonitoringRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
} from "../src/domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import {
    EmergencyEstimate,
    EmergencyInspection,
    EmergencyPayment,
    EmergencyRepair,
    EmergencyServiceReport,
} from "../src/domain/User/entities/EmergencyWorkflow.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { Payment } from "../src/domain/User/entities/Payment.js";
import { PaymentAllocation } from "../src/domain/User/entities/PaymentAllocation.js";
import { User } from "../src/domain/User/entities/User.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { SocketAdminJobMonitorNotifier } from "../src/infrastructure/services/SocketAdminJobMonitorNotifier.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { socketAuthMiddleware } from "../src/presentation/middlewares/SocketAuthMiddleware.js";
import { AdminTrackingSocketHandler } from "../src/presentation/socket/AdminTrackingSocketHandler.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

function oid(): string {
    return new Types.ObjectId().toString();
}

function createHarness() {
    const adminId = oid();
    const superAdminId = oid();
    const customerId = oid();
    const mechanicId = oid();
    const blockedAdminId = oid();
    const vehicleId = oid();

    const emCompletedId = oid();
    const emOnTheWayId = oid();
    const emUnassignedOldId = oid();
    const scheduledCompletedId = oid();
    const scheduledPendingOldId = oid();

    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const thirtyHoursAgo = new Date(now.getTime() - 30 * 60 * 60 * 1000);

    const users = new Map<string, User>([
        [
            adminId,
            new User(
                "Platform Admin",
                "admin@roadassist.in",
                "9000000001",
                "secret-hash",
                ["user", "admin"],
                adminId,
                undefined,
                "LOCAL",
                "active",
                "admin"
            ),
        ],
        [
            superAdminId,
            new User(
                "Root SuperAdmin",
                "super@roadassist.in",
                "9000000002",
                "secret-hash",
                ["user", "superadmin"],
                superAdminId,
                undefined,
                "LOCAL",
                "active",
                "superadmin"
            ),
        ],
        [
            blockedAdminId,
            new User(
                "Blocked Admin",
                "blocked@roadassist.in",
                "9000000003",
                undefined,
                ["admin"],
                blockedAdminId,
                undefined,
                "LOCAL",
                "blocked",
                "admin"
            ),
        ],
        [
            customerId,
            new User(
                "Asha Nair",
                "asha@roadassist.in",
                "9876543210",
                "hashed-pw",
                ["user"],
                customerId,
                undefined,
                "LOCAL",
                "active",
                "user"
            ),
        ],
        [
            mechanicId,
            new User(
                "Vikram Singh",
                "vikram@roadassist.in",
                "9876500000",
                "hashed-pw",
                ["user", "mechanic"],
                mechanicId,
                undefined,
                "LOCAL",
                "active",
                "mechanic"
            ),
        ],
    ]);

    const vehicle = new Vehicle(
        customerId,
        "KL07CD1234",
        "car",
        "Hyundai",
        "i20",
        2022,
        "petrol",
        "Silver",
        undefined,
        undefined,
        undefined,
        vehicleId
    );

    const mechanicApp = new MechanicApplication({
        id: oid(),
        userId: mechanicId,
        experienceYears: 6,
        specializations: [],
        workshopName: "Singh Auto Care",
        status: "approved",
    });

    const emCompleted = new EmergencyRequest(
        customerId,
        vehicleId,
        { latitude: 9.9312, longitude: 76.2673, address: "MG Road, Kochi" },
        "engine",
        "Engine overheating",
        "Coolant leak near radiator",
        [],
        "completed",
        mechanicId,
        [],
        emCompletedId,
        twoHoursAgo,
        now,
        new Date(twoHoursAgo.getTime() + 5 * 60_000),
        new Date(twoHoursAgo.getTime() + 10 * 60_000),
        new Date(twoHoursAgo.getTime() + 25 * 60_000),
        now
    );

    const emOnTheWay = new EmergencyRequest(
        customerId,
        vehicleId,
        { latitude: 10.0159, longitude: 76.3419, address: "Edappally Toll" },
        "flat_tyre",
        "Front tyre burst",
        "Need spare change",
        [],
        "on_the_way",
        mechanicId,
        [],
        emOnTheWayId,
        twoHoursAgo,
        now,
        new Date(twoHoursAgo.getTime() + 3 * 60_000),
        new Date(twoHoursAgo.getTime() + 6 * 60_000)
    );

    const emUnassignedOld = new EmergencyRequest(
        customerId,
        vehicleId,
        { latitude: 9.98, longitude: 76.29, address: "Palarivattom" },
        "battery",
        "Battery completely drained",
        "Needs jumpstart",
        [],
        "searching",
        null,
        [],
        emUnassignedOldId,
        twoHoursAgo,
        twoHoursAgo
    );

    const inspection = new EmergencyInspection({
        id: oid(),
        emergencyRequestId: emCompletedId,
        mechanicId,
        vehicleId,
        status: "completed",
        vehicleConditionSummary: "Radiator hose ruptured",
        findings: [
            {
                component: "Radiator Hose",
                issue: "Split clamp",
                severity: "high",
                recommendedAction: "Replace hose & flush coolant",
            },
        ],
        requiredRepairs: ["Hose replacement", "Coolant refill"],
        startedAt: new Date(twoHoursAgo.getTime() + 26 * 60_000),
        completedAt: new Date(twoHoursAgo.getTime() + 35 * 60_000),
    });

    const estimateId = oid();
    const estimate = new EmergencyEstimate({
        id: estimateId,
        emergencyRequestId: emCompletedId,
        mechanicId,
        customerId,
        inspectionId: inspection.id!,
        revision: 1,
        inspectionCharge: 250,
        items: [
            {
                category: "part",
                description: "Radiator hose",
                quantity: 1,
                unitPrice: 650,
                totalPrice: 650,
            },
            {
                category: "labour",
                description: "Coolant flush & installation",
                quantity: 1,
                unitPrice: 500,
                totalPrice: 500,
            },
        ],
        partsTotal: 650,
        labourTotal: 500,
        additionalTotal: 0,
        totalAmount: 1400,
        estimatedCompletionMinutes: 45,
        status: "paid",
        submittedAt: new Date(twoHoursAgo.getTime() + 36 * 60_000),
        approvedAt: new Date(twoHoursAgo.getTime() + 40 * 60_000),
        paidAt: new Date(twoHoursAgo.getTime() + 42 * 60_000),
    });

    const emergencyPayment = new EmergencyPayment({
        id: oid(),
        emergencyRequestId: emCompletedId,
        estimateId,
        estimateRevision: 1,
        customerId,
        mechanicId,
        amount: 1400,
        amountPaise: 140000,
        currency: "INR",
        razorpayOrderId: "order_em_1",
        razorpayPaymentId: "pay_em_1",
        razorpaySignature: "SECRET_SIGNATURE_MUST_NOT_LEAK",
        status: "paid",
        idempotencyKey: "idem_em_1",
        paidAt: new Date(twoHoursAgo.getTime() + 42 * 60_000),
    });

    const repair = new EmergencyRepair({
        id: oid(),
        emergencyRequestId: emCompletedId,
        mechanicId,
        estimateId,
        status: "completed",
        progressLogs: [{ note: "Replaced hose", loggedAt: now }],
        workPerformed: "Replaced ruptured hose and refilled coolant",
        partsUsed: [{ name: "Radiator hose", quantity: 1 }],
        startedAt: new Date(twoHoursAgo.getTime() + 45 * 60_000),
        completedAt: now,
    });

    const serviceReport = new EmergencyServiceReport({
        id: oid(),
        reportReference: `SR-${emCompletedId.slice(-8).toUpperCase()}`,
        emergencyRequestId: emCompletedId,
        serviceDate: now,
        completedAt: now,
        issueCategory: "engine",
        issueTitle: "Engine overheating",
        issueDescription: "Coolant leak near radiator",
        serviceAddress: "MG Road, Kochi",
        latitude: 9.9312,
        longitude: 76.2673,
        customer: {
            userId: customerId,
            fullName: "Asha Nair",
            email: "asha@roadassist.in",
            phoneNumber: "9876543210",
        },
        mechanic: {
            mechanicId,
            fullName: "Vikram Singh",
            email: "vikram@roadassist.in",
            phoneNumber: "9876500000",
            workshopName: "Singh Auto Care",
        },
        vehicle: {
            vehicleId,
            brand: "Hyundai",
            model: "i20",
            registrationNumber: "KL07CD1234",
            vehicleType: "car",
            year: 2022,
            fuelType: "petrol",
            color: "Silver",
        },
        inspection: inspection.toObject(),
        approvedEstimate: estimate.toObject(),
        estimateHistoryCount: 1,
        payment: {
            paymentId: emergencyPayment.id!,
            amount: 1400,
            currency: "INR",
            status: "paid",
            razorpayOrderId: "order_em_1",
            razorpayPaymentId: "pay_em_1",
            ...(emergencyPayment.paidAt ? { paidAt: emergencyPayment.paidAt } : {}),
        },
        repair: repair.toObject(),
    });

    const scheduledCompleted = Booking.create({
        id: scheduledCompletedId,
        userId: customerId,
        vehicleId,
        mechanicId,
        bookingType: "scheduled",
        serviceType: "Periodic Oil Change",
        problemDescription: "Full synthetic oil replacement",
        serviceAddress: "Kakkanad, Kochi",
        latitude: 10.015,
        longitude: 76.34,
        scheduledDate: twoHoursAgo,
        slot: "morning",
        bookingAmount: 800,
        status: "completed",
        requestedAt: thirtyHoursAgo,
        confirmedAt: twoHoursAgo,
        startedAt: new Date(twoHoursAgo.getTime() + 20 * 60_000),
        completedAt: now,
        createdAt: thirtyHoursAgo,
    });

    const scheduledPendingOld = Booking.create({
        id: scheduledPendingOldId,
        userId: customerId,
        vehicleId,
        mechanicId,
        bookingType: "scheduled",
        serviceType: "Brake Pad Check",
        serviceAddress: "Vyttila, Kochi",
        scheduledDate: now,
        slot: "afternoon",
        bookingAmount: 800,
        status: "pending",
        requestedAt: thirtyHoursAgo,
        createdAt: thirtyHoursAgo,
    });

    const scheduledPayment = Payment.create({
        id: oid(),
        bookingId: scheduledCompletedId,
        userId: customerId,
        mechanicId,
        amount: 800,
        amountPaise: 80000,
        currency: "INR",
        razorpayOrderId: "order_bk_1",
        razorpayPaymentId: "pay_bk_1",
        razorpaySignature: "SECRET_BOOKING_SIGNATURE",
        status: "paid",
        idempotencyKey: "idem_bk_1",
        paidAt: twoHoursAgo,
    });

    const scheduledAllocation = PaymentAllocation.create({
        id: oid(),
        paymentId: scheduledPayment.id!,
        bookingId: scheduledCompletedId,
        mechanicId,
        totalAmount: 800,
        mechanicShare: 700,
        adminShare: 40,
        superAdminShare: 60,
        currency: "INR",
        status: "allocated",
        settlementStatus: "settled",
        allocatedAt: twoHoursAgo,
        settledAt: now,
    });

    const liveLocationMap = new Map<string, any>([
        [
            emOnTheWayId,
            {
                requestId: emOnTheWayId,
                mechanicId,
                latitude: 10.009,
                longitude: 76.332,
                accuracy: 12,
                heading: 45,
                speed: 32,
                updatedAt: now.toISOString(),
            },
        ],
    ]);

    const spy = {
        userFindByIdsCalls: 0,
        vehicleFindByIdsCalls: 0,
        lastCriteria: null as AdminJobListCriteria | null,
    };

    const userRepository: IUserRepository = {
        async save(u) { return u; },
        async findbyemail() { return null; },
        async findAll() { return Array.from(users.values()); },
        async createGoogleUser() { throw new Error("not used"); },
        async findById(id) { return users.get(id) ?? null; },
        async updateStatus() { return null; },
        async updatePassword() { return null; },
        async addRole() { return null; },
        async updateActiveRole() { return null; },
        async findByIds(ids) {
            spy.userFindByIdsCalls += 1;
            return ids.map((id) => users.get(id)).filter((u): u is User => Boolean(u));
        },
        async findIdsByNameSearch() { return []; },
    };

    const vehicleRepository: IVehicleRepository = {
        async create(v) { return v; },
        async findByUserId() { return [vehicle]; },
        async findById(id) { return id === vehicleId ? vehicle : null; },
        async findByIds(ids) {
            spy.vehicleFindByIdsCalls += 1;
            return ids.includes(vehicleId) ? [vehicle] : [];
        },
        async update() { return null; },
        async delete() { return false; },
    };

    const mechanicApplicationRepository = {
        async findByUserIds(ids: string[]) {
            return ids.includes(mechanicId) ? [mechanicApp] : [];
        },
    } as unknown as IMechanicApplicationRepository;

    const emergencyRows: AdminJobListingRow[] = [
        {
            jobType: "emergency",
            request: emCompleted,
            latestEstimate: estimate,
            latestPayment: emergencyPayment,
            inspection,
            repair,
        },
        {
            jobType: "emergency",
            request: emOnTheWay,
            latestEstimate: null,
            latestPayment: null,
            inspection: null,
            repair: null,
        },
        {
            jobType: "emergency",
            request: emUnassignedOld,
            latestEstimate: null,
            latestPayment: null,
            inspection: null,
            repair: null,
        },
    ];

    const scheduledRows: AdminJobListingRow[] = [
        {
            jobType: "scheduled",
            booking: scheduledCompleted,
            latestPayment: scheduledPayment,
            allocation: scheduledAllocation,
        },
        {
            jobType: "scheduled",
            booking: scheduledPendingOld,
            latestPayment: null,
            allocation: null,
        },
    ];

    const monitoringRepo: IAdminJobMonitoringRepository = {
        async getOverviewStats(
            thresholds: AdminJobAttentionThresholds
        ): Promise<AdminJobOverviewStats> {
            const attentionCount =
                [emCompleted, emOnTheWay, emUnassignedOld].filter(
                    (r) =>
                        (r.status === "pending" || r.status === "searching") &&
                        !r.assignedMechanicId &&
                        r.createdAt!.getTime() <=
                            thresholds.emergencyUnassignedBefore.getTime()
                ).length +
                [scheduledCompleted, scheduledPendingOld].filter(
                    (b) =>
                        b.status === "pending" &&
                        b.createdAt!.getTime() <=
                            thresholds.scheduledDelayedBefore.getTime()
                ).length;

            return {
                totalJobs: 5,
                emergencyJobs: 3,
                scheduledJobs: 2,
                pendingJobs: 1,
                activeJobs: 1,
                completedJobs: 2,
                cancelledJobs: 0,
                awaitingAssignmentJobs: 1,
                attentionRequiredJobs: attentionCount,
                emergencyStatusBreakdown: {
                    pending: 0,
                    searching: 1,
                    assigned: 0,
                    on_the_way: 1,
                    arrived: 0,
                    cancelled: 0,
                    completed: 1,
                },
                scheduledStatusBreakdown: {
                    completed: 1,
                    pending: 1,
                },
            };
        },
        async findJobs(criteria: AdminJobListCriteria) {
            spy.lastCriteria = criteria;
            let combined: AdminJobListingRow[] = [];
            if (criteria.jobType === "all" || criteria.jobType === "emergency") {
                combined = combined.concat(
                    emergencyRows.filter((row) =>
                        criteria.emergencyStatuses
                            ? criteria.emergencyStatuses.includes(
                                  (row as any).request.status
                              )
                            : true
                    )
                );
            }
            if (criteria.jobType === "all" || criteria.jobType === "scheduled") {
                combined = combined.concat(
                    scheduledRows.filter((row) =>
                        criteria.scheduledStatuses
                            ? criteria.scheduledStatuses.includes(
                                  (row as any).booking.status
                              )
                            : true
                    )
                );
            }
            const total = combined.length;
            const start = (criteria.page - 1) * criteria.limit;
            return {
                items: combined.slice(start, start + criteria.limit),
                total,
            };
        },
        async findEmergencyJobById(
            id: string
        ): Promise<AdminEmergencyJobDetailRecord | null> {
            if (id === emCompletedId) {
                return {
                    jobType: "emergency",
                    request: emCompleted,
                    inspection,
                    estimates: [estimate],
                    payment: emergencyPayment,
                    repair,
                    serviceReport,
                };
            }
            if (id === emOnTheWayId) {
                return {
                    jobType: "emergency",
                    request: emOnTheWay,
                    inspection: null,
                    estimates: [],
                    payment: null,
                    repair: null,
                    serviceReport: null,
                };
            }
            return null;
        },
        async findScheduledBookingById(
            id: string
        ): Promise<AdminScheduledJobDetailRecord | null> {
            if (id === scheduledCompletedId) {
                return {
                    jobType: "scheduled",
                    booking: scheduledCompleted,
                    payment: scheduledPayment,
                    allocation: scheduledAllocation,
                };
            }
            return null;
        },
    };

    const emergencyRequestRepository = {
        async findById(id: string) {
            if (id === emCompletedId) return emCompleted;
            if (id === emOnTheWayId) return emOnTheWay;
            if (id === emUnassignedOldId) return emUnassignedOld;
            return null;
        },
    } as unknown as IEmergencyRequestRepository;

    const mechanicLocationStore: IMechanicLocationStore = {
        async save(loc) {
            liveLocationMap.set(loc.requestId, loc);
        },
        async get(id) {
            return liveLocationMap.get(id) ?? null;
        },
        async delete(id) {
            liveLocationMap.delete(id);
        },
    };

    return {
        ids: {
            adminId,
            superAdminId,
            blockedAdminId,
            customerId,
            mechanicId,
            emCompletedId,
            emOnTheWayId,
            emUnassignedOldId,
            scheduledCompletedId,
        },
        users,
        spy,
        liveLocationMap,
        userRepository,
        vehicleRepository,
        mechanicApplicationRepository,
        monitoringRepo,
        emergencyRequestRepository,
        mechanicLocationStore,
        inspectionRepo: {} as IEmergencyInspectionRepository,
        estimateRepo: {} as IEmergencyEstimateRepository,
        emergencyPaymentRepo: {} as IEmergencyPaymentRepository,
    };
}

test("Admin Job Monitoring: authorizes active admin and blocks user, mechanic, superadmin, and blocked admin", async () => {
    const h = createHarness();
    const useCase = new GetAdminJobOverviewStatsUseCase(
        h.monitoringRepo,
        h.userRepository
    );

    const stats = await useCase.execute(h.ids.adminId);
    assert.equal(stats.totalJobs, 5);
    assert.equal(stats.attentionRequiredJobs, 2);

    await assert.rejects(() => useCase.execute(h.ids.customerId), ForbiddenError);
    await assert.rejects(() => useCase.execute(h.ids.mechanicId), ForbiddenError);
    await assert.rejects(() => useCase.execute(h.ids.superAdminId), ForbiddenError);
    await assert.rejects(() => useCase.execute(h.ids.blockedAdminId), ForbiddenError);

    // Role switch check: admin whose activeRole changed to user is denied
    const adminUser = h.users.get(h.ids.adminId)!;
    adminUser.activeRole = "user";
    await assert.rejects(() => useCase.execute(h.ids.adminId), ForbiddenError);

    // Middleware authorizeRoles("admin") checks role membership
    const mw = authorizeRoles("admin");
    let mwErr: unknown = null;
    mw(
        {
            user: {
                userId: h.ids.superAdminId,
                roles: ["superadmin"],
                activeRole: "superadmin",
            },
        } as any,
        {} as any,
        (err?: unknown) => {
            mwErr = err ?? null;
        }
    );
    assert.ok(mwErr instanceof ForbiddenError);
});

test("AdminJobQueryValidator validates filters, IST date ranges, pagination bounds, and cross-type statuses", () => {
    const emergencyQuery = AdminJobQueryValidator.validateAndNormalize({
        jobType: "all",
        status: "on_the_way",
        fromDate: "2026-11-01",
        toDate: "2026-11-30",
        page: 2,
        limit: 120,
        sort: "scheduled",
    });

    assert.equal(emergencyQuery.jobType, "all");
    assert.deepEqual(emergencyQuery.emergencyStatuses, ["on_the_way"]);
    assert.deepEqual(emergencyQuery.scheduledStatuses, []);
    assert.equal(emergencyQuery.page, 2);
    assert.equal(emergencyQuery.limit, 50); // clamped to MAX_LIMIT
    assert.ok(emergencyQuery.fromDate && emergencyQuery.toDate);
    assert.ok(emergencyQuery.toDate.getTime() > emergencyQuery.fromDate.getTime());

    assert.throws(
        () =>
            AdminJobQueryValidator.validateAndNormalize({
                jobType: "emergency",
                status: "confirmed",
            }),
        BadRequest
    );
    assert.throws(
        () =>
            AdminJobQueryValidator.validateAndNormalize({
                fromDate: "2026-11-10",
                toDate: "2026-11-01",
            }),
        BadRequest
    );
    assert.throws(
        () => AdminJobQueryValidator.validateObjectId("not-an-id", "job"),
        BadRequest
    );
});

test("GetAdminJobsUseCase paginates unified jobs with batch queries (no N+1) and computes attention badges", async () => {
    const h = createHarness();
    const useCase = new GetAdminJobsUseCase(
        h.monitoringRepo,
        h.userRepository,
        h.vehicleRepository
    );

    const page1 = await useCase.execute(h.ids.adminId, {
        jobType: "all",
        page: 1,
        limit: 3,
    });
    assert.equal(page1.total, 5);
    assert.equal(page1.items.length, 3);
    assert.equal(page1.totalPages, 2);
    assert.equal(h.spy.userFindByIdsCalls, 1);
    assert.equal(h.spy.vehicleFindByIdsCalls, 1);

    const unassignedFlagged = page1.items.find(
        (item) => item.jobId === h.ids.emUnassignedOldId
    );
    assert.ok(unassignedFlagged);
    assert.equal(unassignedFlagged.needsAttention, true);
    assert.match(unassignedFlagged.jobReference, /^EM-/);

    const completedEm = page1.items.find(
        (item) => item.jobId === h.ids.emCompletedId
    );
    assert.equal(completedEm?.subWorkflowStage, "completed");
    assert.equal(completedEm?.amount, 1400);
    assert.equal(completedEm?.paymentStatus, "paid");

    // Ensure no passwords leak on summary DTOs
    const serialized = JSON.stringify(page1);
    assert.equal(serialized.includes("hashed-pw"), false);
    assert.equal(serialized.includes("SECRET_"), false);
});

test("GetAdminJobDetailsUseCase & GetAdminEmergencyServiceReportUseCase return accurate workflows, allocation, and redact signatures", async () => {
    const h = createHarness();
    const detailsUseCase = new GetAdminJobDetailsUseCase(
        h.monitoringRepo,
        h.userRepository,
        h.vehicleRepository,
        h.mechanicApplicationRepository
    );
    const reportUseCase = new GetAdminEmergencyServiceReportUseCase(
        h.monitoringRepo,
        h.emergencyRequestRepository,
        h.userRepository,
        h.vehicleRepository,
        h.mechanicApplicationRepository,
        h.inspectionRepo,
        h.estimateRepo,
        h.emergencyPaymentRepo
    );

    const emergencyDetails = await detailsUseCase.execute(
        h.ids.adminId,
        "emergency",
        h.ids.emCompletedId
    );
    assert.equal(emergencyDetails.jobType, "emergency");
    if (emergencyDetails.jobType === "emergency") {
        assert.equal(emergencyDetails.serviceReportAvailable, true);
        assert.equal(emergencyDetails.liveTrackingEligible, false);
        assert.equal(emergencyDetails.estimateHistory.length, 1);
        assert.equal(emergencyDetails.payment?.razorpayPaymentId, "pay_em_1");
        assert.ok(emergencyDetails.timeline.some((e) => e.key === "repair_completed"));
        assert.equal(
            JSON.stringify(emergencyDetails).includes("SECRET_SIGNATURE_MUST_NOT_LEAK"),
            false
        );
    }

    const scheduledDetails = await detailsUseCase.execute(
        h.ids.adminId,
        "scheduled",
        h.ids.scheduledCompletedId
    );
    assert.equal(scheduledDetails.jobType, "scheduled");
    if (scheduledDetails.jobType === "scheduled") {
        assert.match(scheduledDetails.jobReference, /^BK-/);
        assert.deepEqual(
            {
                totalAmount: scheduledDetails.allocation?.totalAmount,
                mechanicShare: scheduledDetails.allocation?.mechanicShare,
                adminShare: scheduledDetails.allocation?.adminShare,
                superAdminShare: scheduledDetails.allocation?.superAdminShare,
            },
            {
                totalAmount: 800,
                mechanicShare: 700,
                adminShare: 40,
                superAdminShare: 60,
            }
        );
        assert.equal(
            JSON.stringify(scheduledDetails).includes("SECRET_BOOKING_SIGNATURE"),
            false
        );
    }

    const report = await reportUseCase.execute(h.ids.adminId, h.ids.emCompletedId);
    assert.equal(report.emergencyRequestId, h.ids.emCompletedId);
    assert.equal(report.approvedEstimate.totalAmount, 1400);

    // Report unavailable before completion
    await assert.rejects(
        () => reportUseCase.execute(h.ids.adminId, h.ids.emOnTheWayId),
        ConflictError
    );
});

test("GetAdminEmergencyLiveLocationUseCase handles active tracking, Redis TTL expiry, and non-tracking statuses", async () => {
    const h = createHarness();
    const useCase = new GetAdminEmergencyLiveLocationUseCase(
        h.emergencyRequestRepository,
        h.userRepository,
        h.mechanicLocationStore
    );

    const active = await useCase.execute(h.ids.adminId, h.ids.emOnTheWayId);
    assert.equal(active.trackingEligible, true);
    assert.equal(active.locationAvailable, true);
    assert.equal(active.ttlSeconds, 300);
    assert.equal(active.mechanicLocation?.latitude, 10.009);

    // Simulate Redis TTL expiration
    h.liveLocationMap.delete(h.ids.emOnTheWayId);
    const expired = await useCase.execute(h.ids.adminId, h.ids.emOnTheWayId);
    assert.equal(expired.trackingEligible, true);
    assert.equal(expired.locationAvailable, false);
    assert.equal(expired.mechanicLocation, null);
    assert.ok(expired.unavailableReason);

    // Completed job must disallow live tracking
    const completed = await useCase.execute(h.ids.adminId, h.ids.emCompletedId);
    assert.equal(completed.trackingEligible, false);
    assert.equal(completed.locationAvailable, false);
    assert.equal(completed.mechanicLocation, null);
});

test("Socket auth, AdminTrackingSocketHandler, and SocketAdminJobMonitorNotifier enforce role isolation and eligibility", async () => {
    const h = createHarness();

    const makeTokenService = (userId: string): ITokenService =>
        ({
            verifyAccessToken: () => ({ userId }),
        }) as unknown as ITokenService;

    // SocketAuthMiddleware accepts active admin and rejects superadmin / blocked admin
    await new Promise<void>((resolve, reject) => {
        const socket: any = {
            handshake: { headers: { cookie: "accessToken=t" }, auth: {} },
            data: {},
        };
        socketAuthMiddleware(makeTokenService(h.ids.adminId), h.userRepository)(
            socket,
            (err) => {
                if (err) reject(err);
                else {
                    assert.equal(socket.data.activeRole, "admin");
                    resolve();
                }
            }
        );
    });

    await new Promise<void>((resolve) => {
        const socket: any = {
            handshake: { headers: { cookie: "accessToken=t" }, auth: {} },
            data: {},
        };
        socketAuthMiddleware(makeTokenService(h.ids.superAdminId), h.userRepository)(
            socket,
            (err) => {
                assert.ok(err);
                assert.match(err.message, /Socket access not allowed/i);
                resolve();
            }
        );
    });

    await new Promise<void>((resolve) => {
        const socket: any = {
            handshake: { headers: { cookie: "accessToken=t" }, auth: {} },
            data: {},
        };
        socketAuthMiddleware(makeTokenService(h.ids.blockedAdminId), h.userRepository)(
            socket,
            (err) => {
                assert.ok(err);
                resolve();
            }
        );
    });

    // SocketAdminJobMonitorNotifier emits sanitized events ONLY to admin:monitoring
    const roomEmits: Array<{ room: string; event: string; payload: any }> = [];
    const fakeIo: any = {
        to(room: string) {
            return {
                emit(event: string, payload: any) {
                    roomEmits.push({ room, event, payload });
                },
            };
        },
    };
    const notifier = new SocketAdminJobMonitorNotifier(fakeIo);
    notifier.notifyJobUpdated({
        jobType: "scheduled",
        jobId: h.ids.scheduledCompletedId,
        status: "completed",
        event: "booking_completed",
    });
    assert.equal(roomEmits.length, 1);
    assert.equal(roomEmits[0]!.room, "admin:monitoring");
    assert.equal(roomEmits[0]!.event, "admin_job_updated");
    assert.equal(roomEmits[0]!.payload.jobId, h.ids.scheduledCompletedId);
    assert.equal("latitude" in roomEmits[0]!.payload, false);

    // AdminTrackingSocketHandler: allows on_the_way and pushes Redis snapshot, blocks completed
    const handler = new AdminTrackingSocketHandler(
        h.emergencyRequestRepository,
        h.userRepository,
        h.mechanicLocationStore
    );

    const listeners = new Map<string, (data: any) => Promise<void>>();
    const joinedRooms: string[] = [];
    const socketEmits: Array<{ event: string; payload: any }> = [];
    const adminSocket: any = {
        data: {
            userId: h.ids.adminId,
            activeRole: "admin",
            roles: ["user", "admin"],
        },
        on(event: string, fn: (data: any) => Promise<void>) {
            listeners.set(event, fn);
        },
        async join(room: string) {
            joinedRooms.push(room);
        },
        async leave(room: string) {
            const idx = joinedRooms.indexOf(room);
            if (idx >= 0) joinedRooms.splice(idx, 1);
        },
        emit(event: string, payload: any) {
            socketEmits.push({ event, payload });
        },
    };

    handler.register(adminSocket);
    const joinFn = listeners.get("join_admin_emergency_tracking")!;
    await joinFn({ requestId: h.ids.emOnTheWayId });
    assert.deepEqual(joinedRooms, [`emergency-tracking:${h.ids.emOnTheWayId}`]);
    assert.equal(socketEmits[0]!.event, "admin_emergency_tracking_joined");
    assert.equal(socketEmits[1]!.event, "mechanic_location_updated");
    assert.equal(socketEmits[1]!.payload.latitude, 10.009);

    socketEmits.length = 0;
    await joinFn({ requestId: h.ids.emCompletedId });
    assert.equal(socketEmits[0]!.event, "admin_emergency_tracking_error");
    assert.equal(joinedRooms.includes(`emergency-tracking:${h.ids.emCompletedId}`), false);
});
