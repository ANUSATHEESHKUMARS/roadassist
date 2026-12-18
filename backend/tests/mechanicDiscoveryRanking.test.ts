import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express from "express";

import { ACCESS_TOKEN_COOKIE_NAME } from "../src/application/constants/cookieConfig.js";
import { RatingSummaryService } from "../src/application/services/RatingSummaryService.js";
import { DiscoverAvailableMechanicsUseCase } from "../src/application/useCase/booking/DiscoverAvailableMechanicsUseCase.js";
import type { IMechanicCategoryRepository } from "../src/domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicRatingSummaryRepository } from "../src/domain/repositories/IMechanicRatingSummaryRepository.js";
import type {
    AggregatedPublishedRatingStats,
    IMechanicReviewRepository,
    MechanicWrittenReviewPreview,
} from "../src/domain/repositories/IMechanicReviewRepository.js";
import type { IMechanicScheduleRepository } from "../src/domain/repositories/IMechanicScheduleRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { MechanicCategory } from "../src/domain/User/entities/MechanicCategory.js";
import { MechanicRatingSummary } from "../src/domain/User/entities/MechanicRatingSummary.js";
import { MechanicReview } from "../src/domain/User/entities/MechanicReview.js";
import {
    DailySchedule,
    MechanicSchedule,
} from "../src/domain/User/entities/MechanicSchedule.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import {
    createEmptyRatingDistribution,
    type RatingDistribution,
} from "../src/domain/User/Types/ReviewTypes.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { JwtTokenService } from "../src/infrastructure/services/JwtTokenService.js";
import { DiscoverMechanicsController } from "../src/presentation/controllers/Booking/DiscoverMechanicsController.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { asyncHandler } from "../src/shared/helper/asyncHandler.js";

function oid(): string {
    const hex = "0123456789abcdef";
    let out = "";
    for (let i = 0; i < 24; i += 1) {
        out += hex[Math.floor(Math.random() * 16)];
    }
    return out;
}

function getFutureDateKey(daysAhead = 2): string {
    const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
    return target.toISOString().slice(0, 10);
}

const ALL_DAYS: DailySchedule[] = (
    [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
    ] as const
).map((day) => ({
    day,
    morning: true,
    afternoon: true,
}));

function makeUser(
    id: string,
    fullName: string,
    activeRole: UserRole = "mechanic",
    roles: UserRole[] = [activeRole],
    status: "active" | "blocked" = "active"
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

function makeMechanicApp(
    mechanicId: string,
    options?: {
        latitude?: number;
        longitude?: number;
        radiusKm?: number;
        experienceYears?: number;
        workshopName?: string;
        status?: "approved" | "pending";
        vehicleTypes?: ("car" | "bike" | "auto" | "ev")[];
        serviceOffered?: string[];
    }
): MechanicApplication {
    return new MechanicApplication({
        id: oid(),
        userId: mechanicId,
        experienceYears: options?.experienceYears ?? 5,
        serviceOffered: options?.serviceOffered ?? ["General Service"],
        supportedVehicleTypes: options?.vehicleTypes ?? ["car"],
        serviceModel: "both",
        serviceAddress: "Kochi",
        latitude: options?.latitude ?? 9.9312,
        longitude: options?.longitude ?? 76.2673,
        workshopName: options?.workshopName ?? "Workshop",
        workshopAddress: "Kaloor, Kochi",
        workshopLatitude: options?.latitude ?? 9.9312,
        workshopLongitude: options?.longitude ?? 76.2673,
        serviceRadiusKm: options?.radiusKm ?? 25,
        specializations: [],
        documents: [],
        status: options?.status ?? "approved",
    });
}

function makeSummary(
    mechanicId: string,
    distribution: RatingDistribution
): MechanicRatingSummary {
    return MechanicRatingSummary.fromDistribution({
        id: oid(),
        mechanicId,
        ratingDistribution: distribution,
    });
}

function createDiscoveryHarness() {
    const users = new Map<string, User>();
    const vehicles = new Map<string, Vehicle>();
    const apps: MechanicApplication[] = [];
    const schedules: MechanicSchedule[] = [];
    const conflictingIds = new Set<string>();
    const summaries = new Map<string, MechanicRatingSummary>();
    const reviews: MechanicReview[] = [];
    const categories: MechanicCategory[] = [];

    let findByIdCalls = 0;
    const findByIdsCallArgs: string[][] = [];
    const summaryBatchArgs: string[][] = [];
    const previewBatchArgs: string[][] = [];
    let upsertSummaryCalls = 0;

    const userRepository = {
        async findById(userId: string) {
            findByIdCalls += 1;
            return users.get(userId) ?? null;
        },
        async findByIds(userIds: string[]) {
            findByIdsCallArgs.push([...userIds]);
            return userIds
                .map((id) => users.get(id))
                .filter((u): u is User => Boolean(u));
        },
    } as unknown as IUserRepository;

    const vehicleRepository = {
        async findById(vehicleId: string) {
            return vehicles.get(vehicleId) ?? null;
        },
    } as unknown as IVehicleRepository;

    const appRepository = {
        async findByStatus(status: string) {
            return apps.filter((a) => a.status === status);
        },
    } as unknown as IMechanicApplicationRepository;

    const scheduleRepository = {
        async findActiveByMechanicIds(mechanicIds: string[]) {
            const set = new Set(mechanicIds);
            return schedules.filter((s) => s.isActive && set.has(s.mechanicId));
        },
    } as unknown as IMechanicScheduleRepository;

    const bookingRepository = {
        async expireStaleReservations() {
            return 0;
        },
        async findConflictingMechanicIds(mechanicIds: string[]) {
            const matched = new Set<string>();
            for (const id of mechanicIds) {
                if (conflictingIds.has(id)) {
                    matched.add(id);
                }
            }
            return matched;
        },
    } as unknown as IBookingRepository;

    const categoryRepository = {
        async findAll() {
            return categories;
        },
    } as unknown as IMechanicCategoryRepository;

    const ratingSummaryRepository: IMechanicRatingSummaryRepository = {
        async findByMechanicId(mechanicId: string) {
            return summaries.get(mechanicId) ?? null;
        },
        async findByMechanicIds(mechanicIds: readonly string[]) {
            summaryBatchArgs.push([...mechanicIds]);
            const result = new Map<string, MechanicRatingSummary>();
            for (const id of mechanicIds) {
                const found = summaries.get(id);
                if (found) {
                    result.set(id, found);
                }
            }
            return result;
        },
        async upsertSummary(summary: MechanicRatingSummary) {
            upsertSummaryCalls += 1;
            summaries.set(summary.mechanicId, summary);
            return summary;
        },
    };

    const reviewRepository = {
        async findLatestPublishedWrittenPreviewsByMechanicIds(
            mechanicIds: readonly string[]
        ): Promise<Map<string, MechanicWrittenReviewPreview>> {
            previewBatchArgs.push([...mechanicIds]);
            const idSet = new Set(mechanicIds);
            const sorted = reviews
                .filter(
                    (r) =>
                        idSet.has(r.mechanicId) &&
                        r.status === "published" &&
                        typeof r.comment === "string" &&
                        r.comment.trim().length > 0
                )
                .sort((a, b) => {
                    const diff =
                        (b.createdAt?.getTime() ?? 0) -
                        (a.createdAt?.getTime() ?? 0);
                    return diff !== 0
                        ? diff
                        : (b.id ?? "").localeCompare(a.id ?? "");
                });

            const map = new Map<string, MechanicWrittenReviewPreview>();
            for (const rev of sorted) {
                if (!map.has(rev.mechanicId)) {
                    map.set(rev.mechanicId, {
                        id: rev.id!,
                        mechanicId: rev.mechanicId,
                        customerId: rev.customerId,
                        serviceType: rev.serviceType,
                        rating: rev.rating,
                        comment: rev.comment!,
                        createdAt: rev.createdAt!,
                        ...(rev.editedAt ? { editedAt: rev.editedAt } : {}),
                    });
                }
            }
            return map;
        },
        async aggregatePublishedStatsByMechanic(
            mechanicId: string
        ): Promise<AggregatedPublishedRatingStats> {
            return {
                mechanicId,
                ratingSum: 0,
                totalRatings: 0,
                ratingDistribution: createEmptyRatingDistribution(),
            };
        },
    } as unknown as IMechanicReviewRepository;

    const ratingSummaryService = new RatingSummaryService(
        reviewRepository,
        ratingSummaryRepository
    );

    const useCase = new DiscoverAvailableMechanicsUseCase(
        userRepository,
        vehicleRepository,
        appRepository,
        scheduleRepository,
        bookingRepository,
        categoryRepository,
        ratingSummaryRepository,
        reviewRepository,
        ratingSummaryService
    );

    const controller = new DiscoverMechanicsController(useCase);

    return {
        users,
        vehicles,
        apps,
        schedules,
        conflictingIds,
        summaries,
        reviews,
        userRepository,
        useCase,
        controller,
        resetCounters: () => {
            findByIdCalls = 0;
            findByIdsCallArgs.length = 0;
            summaryBatchArgs.length = 0;
            previewBatchArgs.length = 0;
            upsertSummaryCalls = 0;
        },
        getCounters: () => ({
            findByIdCalls,
            findByIdsCallArgs,
            summaryBatchArgs,
            previewBatchArgs,
            upsertSummaryCalls,
        }),
    };
}

function seedCustomerVehicle(
    h: ReturnType<typeof createDiscoveryHarness>,
    customerId: string
): string {
    const vehicleId = oid();
    h.users.set(customerId, makeUser(customerId, "Anu Customer", "user"));
    h.vehicles.set(
        vehicleId,
        new Vehicle(
            customerId,
            "KL07CD1234",
            "car",
            "Honda",
            "City",
            2022,
            "petrol",
            "White",
            undefined,
            undefined,
            undefined,
            vehicleId
        )
    );
    return vehicleId;
}

function addCandidateMechanic(
    h: ReturnType<typeof createDiscoveryHarness>,
    mechanicId: string,
    fullName: string,
    opts?: Parameters<typeof makeMechanicApp>[1] & {
        userStatus?: "active" | "blocked";
        roles?: UserRole[];
        scheduleActive?: boolean;
        hasConflict?: boolean;
    }
) {
    h.users.set(
        mechanicId,
        makeUser(
            mechanicId,
            fullName,
            "mechanic",
            opts?.roles ?? ["mechanic"],
            opts?.userStatus ?? "active"
        )
    );
    h.apps.push(makeMechanicApp(mechanicId, opts));
    h.schedules.push(
        new MechanicSchedule(
            mechanicId,
            ALL_DAYS,
            "09:00",
            "13:00",
            "14:00",
            "18:00",
            opts?.scheduleActive ?? true,
            oid(),
            undefined,
            undefined,
            []
        )
    );
    if (opts?.hasConflict) {
        h.conflictingIds.add(mechanicId);
    }
}

test("Eligibility regression: high ratings never bypass approved, active, role, vehicle, service, radius, schedule, or conflict rules", async () => {
    const h = createDiscoveryHarness();
    const customerId = oid();
    const vehicleId = seedCustomerVehicle(h, customerId);

    const eligibleMech = oid();
    const pendingAppMech = oid();
    const blockedMech = oid();
    const noRoleMech = oid();
    const wrongVehicleMech = oid();
    const wrongServiceMech = oid();
    const inactiveScheduleMech = oid();
    const outOfRadiusMech = oid();
    const conflictingMech = oid();

    addCandidateMechanic(h, eligibleMech, "Eligible Mech", {
        latitude: 9.932,
        longitude: 76.268,
    });
    addCandidateMechanic(h, pendingAppMech, "Pending App Mech", {
        status: "pending",
    });
    addCandidateMechanic(h, blockedMech, "Blocked Mech", {
        userStatus: "blocked",
    });
    addCandidateMechanic(h, noRoleMech, "No Role Mech", {
        roles: ["user"],
    });
    addCandidateMechanic(h, wrongVehicleMech, "Bike Only Mech", {
        vehicleTypes: ["bike"],
    });
    addCandidateMechanic(h, wrongServiceMech, "EV Only Service", {
        serviceOffered: ["EV Battery Diagnostics"],
    });
    addCandidateMechanic(h, inactiveScheduleMech, "Inactive Schedule Mech", {
        scheduleActive: false,
    });
    addCandidateMechanic(h, outOfRadiusMech, "Far Away Mech", {
        latitude: 10.5,
        longitude: 76.5,
        radiusKm: 5,
    });
    addCandidateMechanic(h, conflictingMech, "Booked Mech", {
        hasConflict: true,
    });

    // Give EVERY ineligible mechanic a huge 5-star summary -> still must be excluded!
    for (const badId of [
        pendingAppMech,
        blockedMech,
        noRoleMech,
        wrongVehicleMech,
        wrongServiceMech,
        inactiveScheduleMech,
        outOfRadiusMech,
        conflictingMech,
    ]) {
        h.summaries.set(
            badId,
            makeSummary(badId, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 200 })
        );
    }

    const res = await h.useCase.execute(customerId, {
        scheduledDate: getFutureDateKey(2),
        slot: "morning",
        vehicleId,
        serviceType: "General Service",
        latitude: 9.9312,
        longitude: 76.2673,
        sortBy: "recommended",
    });

    assert.equal(res.mechanics.length, 1);
    assert.equal(res.mechanics[0]?.mechanicId, eligibleMech);
    assert.deepEqual(res.mechanics[0]?.ratingSummary, {
        averageRating: null,
        totalRatings: 0,
        hasRatings: false,
    });
    assert.equal(res.mechanics[0]?.recentReview, null);
    assert.equal(h.getCounters().upsertSummaryCalls, 0);
});

test("Ranking, previews & unrated mechanics: 1x5★ vs 100x4.9★, all 5 sort modes, precision, hidden & rating-only exclusions", async () => {
    const h = createDiscoveryHarness();
    const customerId = oid();
    const reviewer1 = oid();
    const reviewerMissing = oid();
    const vehicleId = seedCustomerVehicle(h, customerId);
    h.users.set(reviewer1, makeUser(reviewer1, "Rahul Kumar", "user"));

    const mechOneFive = oid(); // 1 x 5★ = 5.0 (Bayesian ~4.09)
    const mechManyHigh = oid(); // 90x5 + 10x4 = 490/100 = 4.9 (Bayesian ~4.82)
    const mechUnrated = oid(); // 0 ratings, nearest, highest experience (15 yrs)
    const mechPrecisionA = oid(); // 13/3 = 4.3333... (exp 2)
    const mechPrecisionB = oid(); // 43/10 = 4.30 (exp 6)

    // Lat offsets near 9.9312, 76.2673 -> progressively farther
    addCandidateMechanic(h, mechUnrated, "Unrated Nearest", {
        latitude: 9.9313,
        longitude: 76.2673,
        experienceYears: 15,
    });
    addCandidateMechanic(h, mechOneFive, "One Five Star", {
        latitude: 9.935,
        longitude: 76.2673,
        experienceYears: 4,
    });
    addCandidateMechanic(h, mechManyHigh, "Hundred High Rated", {
        latitude: 9.945,
        longitude: 76.2673,
        experienceYears: 9,
    });
    addCandidateMechanic(h, mechPrecisionA, "Precision Higher", {
        latitude: 9.95,
        longitude: 76.2673,
        experienceYears: 2,
    });
    addCandidateMechanic(h, mechPrecisionB, "Precision Lower", {
        latitude: 9.955,
        longitude: 76.2673,
        experienceYears: 6,
    });

    h.summaries.set(
        mechOneFive,
        makeSummary(mechOneFive, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 })
    );
    h.summaries.set(
        mechManyHigh,
        makeSummary(mechManyHigh, { 1: 0, 2: 0, 3: 0, 4: 10, 5: 90 })
    );
    h.summaries.set(
        mechPrecisionA,
        makeSummary(mechPrecisionA, { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 })
    );
    h.summaries.set(
        mechPrecisionB,
        makeSummary(mechPrecisionB, { 1: 0, 2: 0, 3: 1, 4: 5, 5: 4 })
    );

    // Reviews for previews:
    // - mechManyHigh: newer hidden review (ignored!), newer rating-only review (ignored!), older published written review (selected!)
    const longComment = "Very detailed engine check. ".repeat(15); // > 240 chars -> truncated in preview
    h.reviews.push(
        MechanicReview.create({
            id: oid(),
            mechanicId: mechManyHigh,
            customerId: reviewer1,
            serviceType: "scheduled",
            serviceId: oid(),
            rating: 1,
            comment: "Hidden abusive review",
            feedbackTags: [],
            status: "hidden",
            moderationReason: "Spam",
            moderatedBy: oid(),
            moderatedAt: new Date(),
            moderationHistory: [],
            createdAt: new Date("2026-12-17T12:00:00Z"),
        }),
        MechanicReview.create({
            id: oid(),
            mechanicId: mechManyHigh,
            customerId: reviewer1,
            serviceType: "emergency",
            serviceId: oid(),
            rating: 5,
            comment: undefined, // rating-only -> never used as written preview
            feedbackTags: ["on_time"],
            status: "published",
            moderationHistory: [],
            createdAt: new Date("2026-12-17T11:00:00Z"),
        }),
        MechanicReview.create({
            id: oid(),
            mechanicId: mechManyHigh,
            customerId: reviewer1,
            serviceType: "scheduled",
            serviceId: oid(),
            rating: 5,
            comment: longComment,
            feedbackTags: ["quality_service"],
            status: "published",
            moderationHistory: [],
            createdAt: new Date("2026-12-16T10:00:00Z"),
        }),
        // Missing reviewer user -> "Verified Customer" fallback
        MechanicReview.create({
            id: oid(),
            mechanicId: mechOneFive,
            customerId: reviewerMissing,
            serviceType: "scheduled",
            serviceId: oid(),
            rating: 5,
            comment: "Smooth experience",
            feedbackTags: [],
            status: "published",
            moderationHistory: [],
            createdAt: new Date("2026-12-15T10:00:00Z"),
        })
    );

    const baseQuery = {
        scheduledDate: getFutureDateKey(2),
        slot: "morning" as const,
        vehicleId,
        serviceType: "General Service",
        latitude: 9.9312,
        longitude: 76.2673,
    };

    // 1. Recommended (Bayesian): 100x4.9 (~4.82) -> A (4.333) -> B (4.3) -> 1x5 (~4.09) -> unrated (4.0)
    // Wait: PrecisionB (ratingSum=43, count=10 => (43+40)/20 = 4.15) vs PrecisionA (ratingSum=13, count=3 => (13+40)/13 = 4.0769) vs OneFive ((5+40)/11 = 4.0909)!
    // So Bayesian recommended order is: mechManyHigh (~4.818) > mechPrecisionB (4.15) > mechOneFive (4.091) > mechPrecisionA (4.077) > mechUnrated (4.0)
    const rec = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "recommended",
    });
    assert.deepEqual(
        rec.mechanics.map((m) => m.mechanicId),
        [mechManyHigh, mechPrecisionB, mechOneFive, mechPrecisionA, mechUnrated]
    );

    // Check preview rules on mechManyHigh & mechOneFive & unrated
    const topCard = rec.mechanics[0]!;
    assert.deepEqual(topCard.ratingSummary, {
        averageRating: 4.9,
        totalRatings: 100,
        hasRatings: true,
    });
    assert.ok(topCard.recentReview);
    assert.equal(topCard.recentReview.reviewerDisplayName, "Rahul K.");
    assert.ok(topCard.recentReview.comment.endsWith("..."));
    assert.ok(topCard.recentReview.comment.length <= 240);

    const oneFiveCard = rec.mechanics.find((m) => m.mechanicId === mechOneFive)!;
    assert.equal(
        oneFiveCard.recentReview?.reviewerDisplayName,
        "Verified Customer"
    );
    assert.equal(oneFiveCard.recentReview?.comment, "Smooth experience");

    // 2. Highest Rated: rated mechanics strictly before unrated (5.0 > 4.9 > 4.33 > 4.3 > unrated)
    const highest = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "highest_rated",
    });
    assert.deepEqual(
        highest.mechanics.map((m) => m.mechanicId),
        [mechOneFive, mechManyHigh, mechPrecisionA, mechPrecisionB, mechUnrated]
    );

    // 3. Nearest
    const nearest = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "nearest",
    });
    assert.deepEqual(
        nearest.mechanics.map((m) => m.mechanicId),
        [mechUnrated, mechOneFive, mechManyHigh, mechPrecisionA, mechPrecisionB]
    );

    // 4. Most Ratings
    const mostRatings = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "most_ratings",
    });
    assert.deepEqual(
        mostRatings.mechanics.map((m) => m.mechanicId),
        [mechManyHigh, mechPrecisionB, mechPrecisionA, mechOneFive, mechUnrated]
    );

    // 5. Experience
    const experience = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "experience",
    });
    assert.deepEqual(
        experience.mechanics.map((m) => m.mechanicId),
        [mechUnrated, mechManyHigh, mechPrecisionB, mechOneFive, mechPrecisionA]
    );

    // Verify zero internal ranking scores or customer PII leaked
    const serialized = JSON.stringify(rec);
    for (const secret of [
        "\"ratingSum\":",
        "\"weightedScore\":",
        "bayesian",
        "moderationHistory",
        "moderationReason",
        reviewer1,
        reviewerMissing,
        "@roadassist.test",
    ]) {
        assert.equal(serialized.includes(secret), false);
    }
});

test("Pagination, sorting before slicing, legacy compatibility & batch query counts across 12 eligible mechanics", async () => {
    const h = createDiscoveryHarness();
    const customerId = oid();
    const vehicleId = seedCustomerVehicle(h, customerId);
    const reviewerId = oid();
    h.users.set(reviewerId, makeUser(reviewerId, "Meera Nair", "user"));

    const mechIds: string[] = [];
    for (let i = 0; i < 12; i += 1) {
        const id = oid();
        mechIds.push(id);
        addCandidateMechanic(h, id, `Mechanic ${i + 1}`, {
            latitude: 9.9312 + i * 0.002,
            longitude: 76.2673,
            experienceYears: i + 1,
        });
        // Give later distance mechanics MORE 5-star reviews so Recommended order differs from Nearest!
        const fiveStarCount = i + 1;
        h.summaries.set(
            id,
            makeSummary(id, { 1: 0, 2: 0, 3: 0, 4: 0, 5: fiveStarCount })
        );
        h.reviews.push(
            MechanicReview.create({
                id: oid(),
                mechanicId: id,
                customerId: reviewerId,
                serviceType: "scheduled",
                serviceId: oid(),
                rating: 5,
                comment: `Review for #${i + 1}`,
                feedbackTags: [],
                status: "published",
                moderationHistory: [],
                createdAt: new Date(Date.now() - i * 1000),
            })
        );
    }

    const baseQuery = {
        scheduledDate: getFutureDateKey(2),
        slot: "morning" as const,
        vehicleId,
        serviceType: "General Service",
        latitude: 9.9312,
        longitude: 76.2673,
    };

    // 1. Legacy compatibility (no page/limit/sortBy): returns all 12 sorted nearest-first without silent truncation
    h.resetCounters();
    const legacy = await h.useCase.execute(customerId, baseQuery);
    assert.equal(legacy.mechanics.length, 12);
    assert.equal(legacy.mechanics[0]?.mechanicId, mechIds[0]);
    assert.equal(legacy.pagination?.total, 12);
    assert.equal(legacy.pagination?.totalPages, 1);

    // 2. Enhanced default paginated mode (sortBy provided, page/limit omitted -> page=1, limit=10)
    h.resetCounters();
    const page1 = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "recommended",
    });
    assert.equal(page1.mechanics.length, 10);
    // Global sort puts Mechanic 12 (12 x 5★) first BEFORE slicing page 1!
    assert.equal(page1.mechanics[0]?.mechanicId, mechIds[11]);
    assert.deepEqual(page1.pagination, {
        page: 1,
        limit: 10,
        total: 12,
        totalPages: 2,
        hasNextPage: true,
        hasPrevPage: false,
    });

    // Verify batch behavior:
    // - 1 batch rating summary lookup for ALL 12 eligible mechanics
    // - 1 batch preview lookup strictly for the 10 paged mechanics (NOT all 12!)
    // - 0 individual findById calls, only batch findByIds calls!
    const counters = h.getCounters();
    assert.equal(counters.summaryBatchArgs.length, 1);
    assert.equal(counters.summaryBatchArgs[0]?.length, 12);
    assert.equal(counters.previewBatchArgs.length, 1);
    assert.equal(counters.previewBatchArgs[0]?.length, 10);
    assert.equal(counters.findByIdCalls, 0);
    assert.equal(counters.findByIdsCallArgs.length, 2); // 1 for 12 mechanic users, 1 for paged reviewers

    // 3. Last partial page (page 2, limit 10 -> 2 items)
    const page2 = await h.useCase.execute(customerId, {
        ...baseQuery,
        sortBy: "recommended",
        page: 2,
        limit: 10,
    });
    assert.equal(page2.mechanics.length, 2);
    assert.equal(page2.mechanics[0]?.mechanicId, mechIds[1]);
    assert.equal(page2.mechanics[1]?.mechanicId, mechIds[0]);
    assert.deepEqual(page2.pagination, {
        page: 2,
        limit: 10,
        total: 12,
        totalPages: 2,
        hasNextPage: false,
        hasPrevPage: true,
    });

    // 4. Out-of-range page (page 5)
    const outOfRange = await h.useCase.execute(customerId, {
        ...baseQuery,
        page: 5,
        limit: 10,
    });
    assert.equal(outOfRange.mechanics.length, 0);
    assert.equal(outOfRange.pagination?.total, 12);
    assert.equal(outOfRange.pagination?.hasNextPage, false);
    assert.equal(outOfRange.pagination?.hasPrevPage, true);

    // 5. Max limit 50 works, > 50 / decimals / negative / invalid sortBy rejected
    const maxLimit = await h.useCase.execute(customerId, {
        ...baseQuery,
        page: 1,
        limit: 50,
    });
    assert.equal(maxLimit.mechanics.length, 12);

    await assert.rejects(
        () => h.useCase.execute(customerId, { ...baseQuery, limit: 51 }),
        BadRequest
    );
    await assert.rejects(
        () => h.useCase.execute(customerId, { ...baseQuery, page: 0 }),
        BadRequest
    );
    await assert.rejects(
        () => h.useCase.execute(customerId, { ...baseQuery, page: 1.5 }),
        BadRequest
    );
    await assert.rejects(
        () =>
            h.useCase.execute(customerId, {
                ...baseQuery,
                sortBy: "cheapest" as never,
            }),
        BadRequest
    );
});

test("HTTP Integration: GET & POST /api/bookings/discover enforces auth, role, CSRF, validation & ranking", async () => {
    process.env.ACCESS_TOKEN_SECRET_KEY ??= "phase3-discover-access-secret-123456";
    process.env.REFRESH_TOKEN_SECRET_KEY ??= "phase3-discover-refresh-secret-123456";
    process.env.CSRF_SECRET ??= "phase3-discover-csrf-secret-123456";

    const h = createDiscoveryHarness();
    const customerId = oid();
    const mechanicId = oid();
    const vehicleId = seedCustomerVehicle(h, customerId);
    addCandidateMechanic(h, mechanicId, "Arjun Motors Mechanic");
    h.summaries.set(
        mechanicId,
        makeSummary(mechanicId, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 5 })
    );

    const jwtService = new JwtTokenService();
    const csrfService = new HmacCsrfTokenService(
        process.env.CSRF_SECRET!,
        3600
    );
    const csrfResolver = new CsrfSessionContextResolver(jwtService);
    const allowedOrigins = new Set<string>();

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(originValidationMiddleware(allowedOrigins));
    app.use(csrfProtectionMiddleware(csrfService, csrfResolver));

    const router = express.Router();
    router.get(
        "/discover",
        authMiddleware(jwtService, h.userRepository),
        authorizeRoles("user"),
        asyncHandler(h.controller.discover)
    );
    router.post(
        "/discover",
        authMiddleware(jwtService, h.userRepository),
        authorizeRoles("user"),
        asyncHandler(h.controller.discover)
    );
    app.use("/api/bookings", router);
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    allowedOrigins.add(baseUrl);

    const sid = `sid_${customerId}`;
    const token = jwtService.generateAccessToken({
        userId: customerId,
        email: `${customerId}@roadassist.test`,
        roles: ["user"],
        activeRole: "user",
        sid,
    });
    const csrfToken = csrfService.issueToken({
        scope: "auth",
        userId: customerId,
        sessionId: sid,
    }).token;
    const cookie = `${ACCESS_TOKEN_COOKIE_NAME}=${token}`;
    const dateKey = getFutureDateKey(2);

    try {
        // 1. Unauthenticated -> 401
        const unauthRes = await fetch(
            `${baseUrl}/api/bookings/discover?scheduledDate=${dateKey}&slot=morning&vehicleId=${vehicleId}&serviceType=General+Service&latitude=9.9312&longitude=76.2673`
        );
        assert.equal(unauthRes.status, 401);

        // 2. GET with enhanced query params -> 200
        const getOk = await fetch(
            `${baseUrl}/api/bookings/discover?scheduledDate=${dateKey}&slot=morning&vehicleId=${vehicleId}&serviceType=General+Service&latitude=9.9312&longitude=76.2673&sortBy=recommended&page=1&limit=5`,
            { headers: { Cookie: cookie } }
        );
        assert.equal(getOk.status, 200);
        const getJson = (await getOk.json()) as {
            success: boolean;
            data: {
                mechanics: Array<{ ratingSummary: { averageRating: number; totalRatings: number; hasRatings: boolean } }>;
                pagination: { page: number; limit: number; total: number };
            };
        };
        assert.equal(getJson.success, true);
        assert.equal(getJson.data.mechanics[0]?.ratingSummary.averageRating, 5);
        assert.equal(getJson.data.pagination.limit, 5);

        // 3. Invalid pagination via GET (limit=51) -> 400
        const badLimitGet = await fetch(
            `${baseUrl}/api/bookings/discover?scheduledDate=${dateKey}&slot=morning&vehicleId=${vehicleId}&serviceType=General+Service&latitude=9.9312&longitude=76.2673&limit=51`,
            { headers: { Cookie: cookie } }
        );
        assert.equal(badLimitGet.status, 400);

        // 4. POST without CSRF -> 403
        const noCsrfPost = await fetch(`${baseUrl}/api/bookings/discover`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: cookie,
            },
            body: JSON.stringify({
                scheduledDate: dateKey,
                slot: "morning",
                vehicleId,
                serviceType: "General Service",
                latitude: 9.9312,
                longitude: 76.2673,
            }),
        });
        assert.equal(noCsrfPost.status, 403);

        // 5. POST with CSRF -> 200
        const postOk = await fetch(`${baseUrl}/api/bookings/discover`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: cookie,
                "X-CSRF-Token": csrfToken,
            },
            body: JSON.stringify({
                scheduledDate: dateKey,
                slot: "morning",
                vehicleId,
                serviceType: "General Service",
                latitude: 9.9312,
                longitude: 76.2673,
                sortBy: "most_ratings",
                page: 1,
                limit: 10,
            }),
        });
        assert.equal(postOk.status, 200);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test("DI container injects Phase 1 rating summary & review dependencies into DiscoverAvailableMechanicsUseCase", () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const containerSource = fs.readFileSync(
        path.resolve(currentDir, "../src/di/container.ts"),
        "utf-8"
    );

    assert.match(
        containerSource,
        /new DiscoverAvailableMechanicsUseCase\([\s\S]*mechanicRatingSummaryRepository,[\s\S]*mechanicReviewRepository,[\s\S]*ratingSummaryService[\s\S]*\)/
    );
});
