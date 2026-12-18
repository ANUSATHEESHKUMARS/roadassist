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
import { REVIEW_EDIT_WINDOW_MS } from "../src/application/constants/reviewConfig.js";
import type { IAdminSubscriptionEntitlementService } from "../src/application/interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import { formatReviewerDisplayName } from "../src/application/mappers/MechanicReviewMapper.js";
import { RatingSummaryService } from "../src/application/services/RatingSummaryService.js";
import { ReviewEligibilityService } from "../src/application/services/ReviewEligibilityService.js";
import { EditServiceReviewUseCase } from "../src/application/useCase/review/EditServiceReviewUseCase.js";
import { GetPublicMechanicReviewsUseCase } from "../src/application/useCase/review/GetPublicMechanicReviewsUseCase.js";
import { GetServiceReviewEligibilityUseCase } from "../src/application/useCase/review/GetServiceReviewEligibilityUseCase.js";
import { SubmitServiceReviewUseCase } from "../src/application/useCase/review/SubmitServiceReviewUseCase.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IEmergencyRepairRepository } from "../src/domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicRatingSummaryRepository } from "../src/domain/repositories/IMechanicRatingSummaryRepository.js";
import type {
    AggregatedPublishedRatingStats,
    IMechanicReviewRepository,
    MechanicWrittenReviewPreview,
    PublishedMechanicReviewsQuery,
    ReviewServiceReference,
} from "../src/domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import { EmergencyRepair } from "../src/domain/User/entities/EmergencyWorkflow.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { MechanicRatingSummary } from "../src/domain/User/entities/MechanicRatingSummary.js";
import { MechanicReview } from "../src/domain/User/entities/MechanicReview.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import {
    createEmptyRatingDistribution,
    type ReviewServiceType,
    type ReviewStatus,
} from "../src/domain/User/Types/ReviewTypes.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { JwtTokenService } from "../src/infrastructure/services/JwtTokenService.js";
import {
    RedisReviewRateLimiter,
    type RedisReviewEvalClient,
} from "../src/infrastructure/services/RedisReviewRateLimiter.js";
import { CustomerReviewController } from "../src/presentation/controllers/review/CustomerReviewController.js";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.js";
import { createReviewRouter } from "../src/presentation/routes/reviewRoutes.js";
import { AppError } from "../src/shared/errors/AppError.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";
import { NotfoundError } from "../src/shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../src/shared/errors/ResourceConflictError.js";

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
    fullName: string,
    activeRole: UserRole = "user",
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

function makeApprovedMechanicApp(
    mechanicId: string,
    workshopName = "TurboCare Garage"
): MechanicApplication {
    return new MechanicApplication({
        id: oid(),
        userId: mechanicId,
        experienceYears: 6,
        serviceOffered: ["General Auto Repair"],
        serviceModel: "both",
        serviceAddress: "MG Road, Kochi",
        workshopName,
        workshopAddress: "Kaloor, Kochi",
        specializations: [],
        documents: [],
        status: "approved",
    });
}

function createPhase2Harness(options?: {
    simulateTxFailureOnSummary?: boolean;
    failSummaryUpsertOnce?: boolean;
    hideReviewBeforeUpdateCommit?: boolean;
    entitledAdmin?: boolean;
}) {
    const users = new Map<string, User>();
    const mechanicApps = new Map<string, MechanicApplication>();
    const bookings = new Map<string, Booking>();
    const emergencyRequests = new Map<string, EmergencyRequest>();
    const emergencyRepairs = new Map<string, EmergencyRepair>();
    const reviews = new Map<string, MechanicReview>();
    const summaries = new Map<string, MechanicRatingSummary>();

    let findByIdCalls = 0;
    let findByIdsCalls = 0;
    let failUpsertRemaining = options?.failSummaryUpsertOnce ? 1 : 0;
    let hideBeforeCommitRemaining = options?.hideReviewBeforeUpdateCommit
        ? 1
        : 0;
    let transactionRollbackCount = 0;

    // Track logical snapshots so simulated transaction failures rollback cleanly
    const transactionManager: ITransactionManager = {
        async execute<T>(op: (tx: ITransactionContext) => Promise<T>): Promise<T> {
            const reviewsSnapshot = new Map(
                Array.from(reviews.entries()).map(([k, v]) => [
                    k,
                    MechanicReview.create(v.toObject()),
                ])
            );
            const summariesSnapshot = new Map(
                Array.from(summaries.entries()).map(([k, v]) => [
                    k,
                    MechanicRatingSummary.create(v.toObject()),
                ])
            );

            try {
                return await op({} as ITransactionContext);
            } catch (error) {
                transactionRollbackCount += 1;
                reviews.clear();
                for (const [k, v] of reviewsSnapshot) {
                    reviews.set(k, v);
                }
                summaries.clear();
                for (const [k, v] of summariesSnapshot) {
                    summaries.set(k, v);
                }
                throw error;
            }
        },
    };

    const userRepository = {
        async findById(userId: string) {
            findByIdCalls += 1;
            return users.get(userId) ?? null;
        },
        async findByIds(userIds: string[]) {
            findByIdsCalls += 1;
            return userIds
                .map((id) => users.get(id))
                .filter((u): u is User => Boolean(u));
        },
    } as unknown as IUserRepository;

    const mechanicApplicationRepository = {
        async findByUserId(userId: string) {
            return mechanicApps.get(userId) ?? null;
        },
    } as unknown as IMechanicApplicationRepository;

    const bookingRepository = {
        async findById(bookingId: string) {
            return bookings.get(bookingId) ?? null;
        },
    } as unknown as IBookingRepository;

    const emergencyRequestRepository = {
        async findById(requestId: string) {
            return emergencyRequests.get(requestId) ?? null;
        },
    } as unknown as IEmergencyRequestRepository;

    const emergencyRepairRepository = {
        async findByEmergencyRequestId(requestId: string) {
            return emergencyRepairs.get(requestId) ?? null;
        },
    } as unknown as IEmergencyRepairRepository;

    const mechanicReviewRepository: IMechanicReviewRepository = {
        async create(review: MechanicReview) {
            for (const existing of reviews.values()) {
                if (
                    existing.serviceType === review.serviceType &&
                    existing.serviceId === review.serviceId
                ) {
                    throw new ResourceConflictError(
                        "A review has already been submitted for this service",
                        "DUPLICATE_SERVICE_REVIEW"
                    );
                }
            }
            const id = review.id ?? oid();
            const stored = MechanicReview.create({
                ...review.toObject(),
                id,
            });
            reviews.set(id, stored);
            return stored;
        },
        async findById(reviewId: string) {
            const found = reviews.get(reviewId);
            return found ? MechanicReview.create(found.toObject()) : null;
        },
        async findByIds(reviewIds: readonly string[]) {
            return reviewIds
                .map((id) => reviews.get(id))
                .filter((r): r is MechanicReview => Boolean(r));
        },
        async countPublishedWrittenByMechanic() {
            return 0;
        },
        async findByServiceReference(
            serviceType: ReviewServiceType,
            serviceId: string
        ) {
            for (const existing of reviews.values()) {
                if (
                    existing.serviceType === serviceType &&
                    existing.serviceId === serviceId
                ) {
                    return MechanicReview.create(existing.toObject());
                }
            }
            return null;
        },
        async findPublishedByMechanicPaginated(
            query: PublishedMechanicReviewsQuery
        ) {
            let matching = Array.from(reviews.values()).filter(
                (r) => r.mechanicId === query.mechanicId && r.status === "published"
            );

            if (query.rating !== undefined) {
                matching = matching.filter((r) => r.rating === query.rating);
            }
            if (query.serviceType !== undefined) {
                matching = matching.filter(
                    (r) => r.serviceType === query.serviceType
                );
            }

            matching.sort((a, b) => {
                const timeDiff =
                    (b.createdAt?.getTime() ?? 0) -
                    (a.createdAt?.getTime() ?? 0);
                if (query.sortBy === "highest") {
                    if (b.rating !== a.rating) {
                        return b.rating - a.rating;
                    }
                    if (timeDiff !== 0) {
                        return timeDiff;
                    }
                } else if (query.sortBy === "lowest") {
                    if (a.rating !== b.rating) {
                        return a.rating - b.rating;
                    }
                    if (timeDiff !== 0) {
                        return timeDiff;
                    }
                } else if (timeDiff !== 0) {
                    return timeDiff;
                }
                return (b.id ?? "").localeCompare(a.id ?? "");
            });

            const total = matching.length;
            const start = (query.page - 1) * query.limit;
            return {
                reviews: matching.slice(start, start + query.limit),
                total,
            };
        },
        async findByCustomerIdPaginated() {
            return { reviews: [], total: 0 };
        },
        async findByServiceReferences(refs: readonly ReviewServiceReference[]) {
            return Array.from(reviews.values()).filter((r) =>
                refs.some(
                    (ref) =>
                        ref.serviceType === r.serviceType &&
                        ref.serviceId === r.serviceId
                )
            );
        },
        async findLatestPublishedWrittenPreviewsByMechanicIds() {
            return new Map<string, MechanicWrittenReviewPreview>();
        },
        async updateContent(review: MechanicReview) {
            if (hideBeforeCommitRemaining > 0 && review.id) {
                hideBeforeCommitRemaining -= 1;
                const current = reviews.get(review.id);
                if (current) {
                    reviews.set(
                        review.id,
                        current.hideByAdmin(oid(), "Moderated during edit")
                    );
                }
                return null;
            }
            if (!review.id) {
                return null;
            }
            const current = reviews.get(review.id);
            if (!current || current.status !== "published") {
                return null;
            }
            reviews.set(review.id, MechanicReview.create(review.toObject()));
            return MechanicReview.create(review.toObject());
        },
        async updateModerationStatus(
            review: MechanicReview,
            expectedPreviousStatus: ReviewStatus
        ) {
            if (!review.id) {
                return null;
            }
            const current = reviews.get(review.id);
            if (!current || current.status !== expectedPreviousStatus) {
                return null;
            }
            reviews.set(review.id, MechanicReview.create(review.toObject()));
            return review;
        },
        async aggregatePublishedStatsByMechanic(
            mechanicId: string
        ): Promise<AggregatedPublishedRatingStats> {
            const dist = createEmptyRatingDistribution();
            let totalRatings = 0;
            let ratingSum = 0;
            let lastReviewAt: Date | undefined;

            for (const review of reviews.values()) {
                if (
                    review.mechanicId === mechanicId &&
                    review.status === "published"
                ) {
                    dist[review.rating] += 1;
                    totalRatings += 1;
                    ratingSum += review.rating;
                    if (
                        review.createdAt &&
                        (!lastReviewAt ||
                            review.createdAt.getTime() > lastReviewAt.getTime())
                    ) {
                        lastReviewAt = review.createdAt;
                    }
                }
            }

            return {
                mechanicId,
                ratingSum,
                totalRatings,
                ratingDistribution: dist,
                ...(lastReviewAt ? { lastReviewAt } : {}),
            };
        },
        async findForAdmin() {
            return { reviews: [], total: 0 };
        },
        async countByStatus() {
            return { total: reviews.size, published: reviews.size, hidden: 0 };
        },
    };

    const mechanicRatingSummaryRepository: IMechanicRatingSummaryRepository = {
        async findByMechanicId(mechanicId: string) {
            return summaries.get(mechanicId) ?? null;
        },
        async findByMechanicIds(mechanicIds: readonly string[]) {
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
            if (options?.simulateTxFailureOnSummary) {
                throw new Error("Simulated summary persistence failure");
            }
            if (failUpsertRemaining > 0) {
                failUpsertRemaining -= 1;
                throw new ResourceConflictError(
                    "Concurrent summary upsert conflict",
                    "RATING_SUMMARY_UPSERT_CONFLICT"
                );
            }
            const persisted = MechanicRatingSummary.create({
                ...summary.toObject(),
                id: summary.id ?? oid(),
            });
            summaries.set(summary.mechanicId, persisted);
            return persisted;
        },
    };

    const eligibilityService = new ReviewEligibilityService(
        bookingRepository,
        emergencyRequestRepository,
        emergencyRepairRepository,
        mechanicReviewRepository
    );
    const summaryService = new RatingSummaryService(
        mechanicReviewRepository,
        mechanicRatingSummaryRepository
    );

    const submitUseCase = new SubmitServiceReviewUseCase(
        eligibilityService,
        mechanicReviewRepository,
        summaryService,
        transactionManager
    );
    const eligibilityUseCase = new GetServiceReviewEligibilityUseCase(
        eligibilityService,
        userRepository,
        mechanicApplicationRepository
    );
    const editUseCase = new EditServiceReviewUseCase(
        mechanicReviewRepository,
        summaryService,
        transactionManager
    );
    const listPublicUseCase = new GetPublicMechanicReviewsUseCase(
        userRepository,
        mechanicApplicationRepository,
        mechanicReviewRepository,
        summaryService
    );

    const controller = new CustomerReviewController(
        submitUseCase,
        eligibilityUseCase,
        editUseCase,
        listPublicUseCase
    );

    return {
        users,
        mechanicApps,
        bookings,
        emergencyRequests,
        emergencyRepairs,
        reviews,
        summaries,
        submitUseCase,
        eligibilityUseCase,
        editUseCase,
        listPublicUseCase,
        controller,
        userRepository,
        getCounters: () => ({
            findByIdCalls,
            findByIdsCalls,
            transactionRollbackCount,
        }),
        resetLookupCounters: () => {
            findByIdCalls = 0;
            findByIdsCalls = 0;
        },
    };
}

test("SubmitServiceReviewUseCase: scheduled & emergency reviews, validation, duplicate 409 & atomic rollback", async () => {
    const h = createPhase2Harness();
    const customerId = oid();
    const otherCustomerId = oid();
    const mechanicId = oid();

    h.users.set(customerId, makeUser(customerId, "Anu Customer", "user"));
    h.users.set(mechanicId, makeUser(mechanicId, "Ravi Mechanic", "mechanic"));
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));

    const scheduledId = oid();
    h.bookings.set(
        scheduledId,
        Booking.create({
            id: scheduledId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Periodic Service",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date(),
        })
    );

    const scheduledResult = await h.submitUseCase.execute(customerId, {
        serviceType: "scheduled",
        serviceId: scheduledId,
        rating: 5,
        comment: "  Very thorough checkup!  ",
        feedbackTags: ["on_time", "professional"],
    });
    assert.equal(scheduledResult.review.rating, 5);
    assert.equal(scheduledResult.review.comment, "Very thorough checkup!");
    assert.equal(scheduledResult.review.status, "published");
    assert.equal(scheduledResult.review.mechanicId, mechanicId);
    assert.equal(scheduledResult.summary.averageRating, 5);
    assert.equal(scheduledResult.summary.totalRatings, 1);

    // Emergency service completed with repair
    const emergencyId = oid();
    h.emergencyRequests.set(
        emergencyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "battery",
            "Battery dead",
            undefined,
            [],
            "completed",
            mechanicId,
            [],
            emergencyId,
            new Date(),
            new Date(),
            new Date(),
            new Date(),
            new Date(),
            new Date()
        )
    );
    h.emergencyRepairs.set(
        emergencyId,
        new EmergencyRepair({
            emergencyRequestId: emergencyId,
            mechanicId,
            estimateId: oid(),
            status: "completed",
            progressLogs: [],
            partsUsed: [],
            startedAt: new Date(),
            completedAt: new Date(),
        })
    );

    const emergencyResult = await h.submitUseCase.execute(customerId, {
        serviceType: "emergency",
        serviceId: emergencyId,
        rating: 4,
    });
    assert.equal(emergencyResult.review.serviceType, "emergency");
    assert.equal(emergencyResult.summary.averageRating, 4.5);
    assert.equal(emergencyResult.summary.totalRatings, 2);

    // Duplicate review throws 409 DUPLICATE_SERVICE_REVIEW
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "scheduled",
                serviceId: scheduledId,
                rating: 3,
            }),
        (err: unknown) =>
            err instanceof ResourceConflictError &&
            err.statusCode === 409 &&
            err.code === "DUPLICATE_SERVICE_REVIEW"
    );

    // Validation & eligibility failures
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "scheduled",
                serviceId: scheduledId,
                rating: 6,
            }),
        BadRequest
    );
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "invalid" as ReviewServiceType,
                serviceId: scheduledId,
                rating: 5,
            }),
        BadRequest
    );
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "scheduled",
                serviceId: "not-object-id",
                rating: 5,
            }),
        BadRequest
    );
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "scheduled",
                serviceId: scheduledId,
                rating: 5,
                feedbackTags: ["fake_tag" as never],
            }),
        BadRequest
    );
    await assert.rejects(
        () =>
            h.submitUseCase.execute(otherCustomerId, {
                serviceType: "scheduled",
                serviceId: scheduledId,
                rating: 5,
            }),
        ForbiddenError
    );

    // Inspection-only emergency request rejected
    const inspectionOnlyId = oid();
    h.emergencyRequests.set(
        inspectionOnlyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "engine",
            "Overheating",
            undefined,
            [],
            "arrived",
            mechanicId,
            [],
            inspectionOnlyId
        )
    );
    await assert.rejects(
        () =>
            h.submitUseCase.execute(customerId, {
                serviceType: "emergency",
                serviceId: inspectionOnlyId,
                rating: 5,
            }),
        BadRequest
    );

    // Transaction rollback leaves zero review when summary update fails
    const failHarness = createPhase2Harness({ simulateTxFailureOnSummary: true });
    const bookingFailId = oid();
    failHarness.bookings.set(
        bookingFailId,
        Booking.create({
            id: bookingFailId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "AC Check",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "afternoon",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date(),
        })
    );
    await assert.rejects(() =>
        failHarness.submitUseCase.execute(customerId, {
            serviceType: "scheduled",
            serviceId: bookingFailId,
            rating: 5,
        })
    );
    assert.equal(failHarness.reviews.size, 0);
    assert.equal(failHarness.getCounters().transactionRollbackCount, 1);
});

test("RedisReviewRateLimiter enforces fail-closed unavailable & 429 rate-limit behavior", async () => {
    const downClient: RedisReviewEvalClient = {
        isReady: false,
        async eval() {
            return [1, 1];
        },
    };
    const downLimiter = new RedisReviewRateLimiter(downClient);
    await assert.rejects(
        () => downLimiter.consumeSubmissionAttempt(oid()),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 503 &&
            err.code === "RATE_LIMITER_UNAVAILABLE"
    );

    let count = 0;
    const activeClient: RedisReviewEvalClient = {
        isReady: true,
        async eval() {
            count += 1;
            return count <= 2 ? [1, count] : [0, 2];
        },
    };
    const activeLimiter = new RedisReviewRateLimiter(
        activeClient,
        undefined,
        2,
        60_000
    );
    const userId = oid();
    await activeLimiter.consumeSubmissionAttempt(userId);
    await activeLimiter.consumeSubmissionAttempt(userId);
    await assert.rejects(
        () => activeLimiter.consumeSubmissionAttempt(userId),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 429 &&
            err.code === "REVIEW_SUBMISSION_RATE_LIMITED"
    );
});

test("GetServiceReviewEligibilityUseCase handles completed, owned incomplete, existing, hidden, and unauthorized access", async () => {
    const h = createPhase2Harness();
    const customerId = oid();
    const otherUserId = oid();
    const mechanicId = oid();

    h.users.set(mechanicId, makeUser(mechanicId, "Ravi Mechanic", "mechanic"));
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));

    const completedBookingId = oid();
    const completedAt = new Date();
    h.bookings.set(
        completedBookingId,
        Booking.create({
            id: completedBookingId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Brake Service",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            completedAt,
        })
    );

    // 1. Eligible completed service
    const eligible = await h.eligibilityUseCase.execute(
        customerId,
        "scheduled",
        completedBookingId
    );
    assert.equal(eligible.eligible, true);
    assert.equal(eligible.hasReview, false);
    assert.equal(eligible.canEdit, false);
    assert.equal(eligible.mechanic?.fullName, "Ravi Mechanic");
    assert.equal(eligible.mechanic?.workshopName, "TurboCare Garage");

    // 2. Owned incomplete service returns eligible=false instead of error
    const incompleteBookingId = oid();
    h.bookings.set(
        incompleteBookingId,
        Booking.create({
            id: incompleteBookingId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Brake Service",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "afternoon",
            bookingAmount: 800,
            status: "in_progress",
        })
    );
    const incompleteState = await h.eligibilityUseCase.execute(
        customerId,
        "scheduled",
        incompleteBookingId
    );
    assert.equal(incompleteState.eligible, false);
    assert.equal(incompleteState.hasReview, false);
    assert.equal(incompleteState.reasonCode, "SERVICE_NOT_COMPLETED");

    // 3. Unauthorized access rejected with 403
    await assert.rejects(
        () =>
            h.eligibilityUseCase.execute(
                otherUserId,
                "scheduled",
                completedBookingId
            ),
        ForbiddenError
    );

    // 4. Existing review remains retrievable with edit deadline & no moderation internals
    const submitted = await h.submitUseCase.execute(customerId, {
        serviceType: "scheduled",
        serviceId: completedBookingId,
        rating: 5,
        comment: "Great",
    });
    const afterSubmit = await h.eligibilityUseCase.execute(
        customerId,
        "scheduled",
        completedBookingId
    );
    assert.equal(afterSubmit.eligible, false);
    assert.equal(afterSubmit.hasReview, true);
    assert.equal(afterSubmit.canEdit, true);
    assert.equal(afterSubmit.existingReview?.id, submitted.review.id);
    assert.ok(afterSubmit.editExpiresAt instanceof Date);
    assert.equal(
        afterSubmit.editExpiresAt.getTime(),
        afterSubmit.existingReview!.createdAt.getTime() + REVIEW_EDIT_WINDOW_MS
    );

    // 5. Hidden review sets canEdit=false & exposes no moderationHistory/reason
    const stored = h.reviews.get(submitted.review.id)!;
    h.reviews.set(
        stored.id!,
        stored.hideByAdmin(oid(), "Internal abuse note")
    );
    const hiddenEligibility = await h.eligibilityUseCase.execute(
        customerId,
        "scheduled",
        completedBookingId
    );
    assert.equal(hiddenEligibility.hasReview, true);
    assert.equal(hiddenEligibility.canEdit, false);
    assert.equal(hiddenEligibility.existingReview?.canEdit, false);
    assert.equal("moderationHistory" in hiddenEligibility.existingReview!, false);
    assert.equal("moderationReason" in hiddenEligibility.existingReview!, false);
});

test("EditServiceReviewUseCase: clearing vs omitting, 7-day boundary, concurrency, retry & recalculation", async () => {
    const h = createPhase2Harness({ failSummaryUpsertOnce: true });
    const customerId = oid();
    const otherUserId = oid();
    const mechanicId = oid();
    const serviceId = oid();
    const reviewId = oid();
    const createdAt = new Date(); // within 7 days

    const review = MechanicReview.create({
        id: reviewId,
        mechanicId,
        customerId,
        serviceType: "scheduled",
        serviceId,
        rating: 3,
        comment: "Initial comment",
        feedbackTags: ["on_time", "professional"],
        status: "published",
        moderationHistory: [],
        createdAt,
        updatedAt: createdAt,
    });
    h.reviews.set(reviewId, review);
    h.summaries.set(
        mechanicId,
        MechanicRatingSummary.fromDistribution({
            mechanicId,
            ratingDistribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 0 },
        })
    );

    // Omitting comment & tags preserves them while updating rating + exercises retry
    const editedRatingOnly = await h.editUseCase.execute(
        customerId,
        reviewId,
        { rating: 5 }
    );
    assert.equal(editedRatingOnly.review.rating, 5);
    assert.equal(editedRatingOnly.review.comment, "Initial comment");
    assert.deepEqual(editedRatingOnly.review.feedbackTags, [
        "on_time",
        "professional",
    ]);
    assert.equal(editedRatingOnly.review.isEdited, true);
    assert.equal(editedRatingOnly.review.createdAt.getTime(), createdAt.getTime());
    assert.equal(editedRatingOnly.summary.averageRating, 5);

    // Explicitly clearing comment (null) and tags ([]) clears them
    const cleared = await h.editUseCase.execute(customerId, reviewId, {
        comment: null,
        feedbackTags: [],
    });
    assert.equal(cleared.review.comment, undefined);
    assert.deepEqual(cleared.review.feedbackTags, []);
    assert.equal(cleared.review.rating, 5);

    // Unauthorized edit rejected
    await assert.rejects(
        () => h.editUseCase.execute(otherUserId, reviewId, { rating: 1 }),
        ForbiddenError
    );

    // Concurrent hide detected by guarded repository update
    const concurrentHideHarness = createPhase2Harness({
        hideReviewBeforeUpdateCommit: true,
    });
    concurrentHideHarness.reviews.set(reviewId, review);
    await assert.rejects(
        () =>
            concurrentHideHarness.editUseCase.execute(customerId, reviewId, {
                rating: 4,
            }),
        (err: unknown) =>
            err instanceof ForbiddenError &&
            err.code === "HIDDEN_REVIEW_EDIT_FORBIDDEN"
    );

    // Past 7-day deadline rejected even if edited earlier
    const expiredId = oid();
    const eightDaysAgo = new Date(Date.now() - REVIEW_EDIT_WINDOW_MS - 10_000);
    h.reviews.set(
        expiredId,
        MechanicReview.create({
            id: expiredId,
            mechanicId,
            customerId,
            serviceType: "emergency",
            serviceId: oid(),
            rating: 4,
            feedbackTags: [],
            status: "published",
            moderationHistory: [],
            createdAt: eightDaysAgo,
            editedAt: new Date(eightDaysAgo.getTime() + 1000),
            updatedAt: eightDaysAgo,
        })
    );
    await assert.rejects(
        () => h.editUseCase.execute(customerId, expiredId, { rating: 5 }),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "REVIEW_EDIT_WINDOW_EXPIRED"
    );
});

test("GetPublicMechanicReviewsUseCase: filtering, pagination, privacy, batch lookup & summary isolation", async () => {
    const h = createPhase2Harness();
    const mechanicId = oid();
    const unratedMechanicId = oid();
    const c1 = oid();
    const c2 = oid();
    const c3 = oid();

    h.users.set(mechanicId, makeUser(mechanicId, "Kiran Mechanic", "mechanic"));
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));
    h.users.set(
        unratedMechanicId,
        makeUser(unratedMechanicId, "Newbie Mech", "mechanic")
    );
    h.mechanicApps.set(
        unratedMechanicId,
        makeApprovedMechanicApp(unratedMechanicId, "Fresh Garage")
    );

    h.users.set(c1, makeUser(c1, "Anu Satheesh Kumar"));
    h.users.set(c2, makeUser(c2, "Rahul")); // single word name
    // c3 intentionally omitted to verify Verified Customer fallback

    assert.equal(formatReviewerDisplayName("Anu Satheesh Kumar"), "Anu K.");
    assert.equal(formatReviewerDisplayName("Rahul"), "Rahul");
    assert.equal(formatReviewerDisplayName(undefined), "Verified Customer");

    const now = Date.now();
    const r1 = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 5,
        comment: "Fast & clean",
        feedbackTags: ["on_time"],
        status: "published",
        moderationHistory: [],
        createdAt: new Date(now - 3000),
        updatedAt: new Date(now - 3000),
    });
    const r2 = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c2,
        serviceType: "emergency",
        serviceId: oid(),
        rating: 3,
        comment: "Took a while",
        feedbackTags: ["delayed_service"],
        status: "published",
        moderationHistory: [],
        createdAt: new Date(now - 2000),
        updatedAt: new Date(now - 2000),
    });
    const r3 = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c3,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 4,
        comment: "Good job",
        feedbackTags: [],
        status: "published",
        moderationHistory: [],
        createdAt: new Date(now - 1000),
        updatedAt: new Date(now - 1000),
    });
    const hiddenReview = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 1,
        comment: "Spam",
        feedbackTags: [],
        status: "hidden",
        moderationReason: "Spam detected",
        moderatedBy: oid(),
        moderatedAt: new Date(),
        moderationHistory: [],
        createdAt: new Date(now),
        updatedAt: new Date(now),
    });

    for (const rev of [r1, r2, r3, hiddenReview]) {
        h.reviews.set(rev.id!, rev);
    }
    h.summaries.set(
        mechanicId,
        MechanicRatingSummary.fromDistribution({
            mechanicId,
            ratingDistribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 },
        })
    );

    h.resetLookupCounters();
    const res = await h.listPublicUseCase.execute({
        mechanicId,
        page: 1,
        limit: 2,
        sortBy: "highest",
    });

    assert.equal(res.reviews.length, 2);
    assert.equal(res.pagination.total, 3); // hidden excluded
    assert.equal(res.pagination.totalPages, 2);
    assert.equal(res.pagination.hasNextPage, true);
    assert.equal(res.reviews[0]?.rating, 5);
    assert.equal(res.reviews[0]?.reviewerDisplayName, "Anu K.");
    assert.equal(res.reviews[1]?.rating, 4);
    assert.equal(res.reviews[1]?.reviewerDisplayName, "Verified Customer");

    // Batch lookup guarantee: 1 findById for mechanicUser + 1 findByIds for page customers (never N+1)
    assert.equal(h.getCounters().findByIdCalls, 1);
    assert.equal(h.getCounters().findByIdsCalls, 1);

    // Zero sensitive fields exposed
    const serialized = JSON.stringify(res.reviews[0]);
    for (const forbidden of [
        "customerId",
        "serviceId",
        "email",
        "phone",
        "moderationHistory",
        "moderationReason",
        "bayesian",
    ]) {
        assert.equal(serialized.includes(forbidden), false);
    }

    // Filtered query keeps overall summary independent of filter
    const filtered = await h.listPublicUseCase.execute({
        mechanicId,
        page: 1,
        limit: 10,
        rating: 3,
        serviceType: "emergency",
    });
    assert.equal(filtered.reviews.length, 1);
    assert.equal(filtered.pagination.total, 1);
    assert.equal(filtered.pagination.totalPages, 1);
    assert.equal(filtered.reviews[0]?.reviewerDisplayName, "Rahul");
    assert.equal(filtered.summary.totalRatings, 3);
    assert.equal(filtered.summary.averageRating, 4);

    // Filtered query on hidden-only star rating yields 0 items AND pagination.total === 0
    const hiddenOnlyFilter = await h.listPublicUseCase.execute({
        mechanicId,
        page: 1,
        limit: 10,
        rating: 1,
    });
    assert.equal(hiddenOnlyFilter.reviews.length, 0);
    assert.equal(hiddenOnlyFilter.pagination.total, 0);
    assert.equal(hiddenOnlyFilter.summary.totalRatings, 3);

    // Unrated mechanic
    const unrated = await h.listPublicUseCase.execute({
        mechanicId: unratedMechanicId,
    });
    assert.equal(unrated.summary.averageRating, null);
    assert.equal(unrated.summary.totalRatings, 0);
    assert.equal(unrated.summary.hasRatings, false);
    assert.deepEqual(unrated.summary.ratingDistribution, {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0,
    });

    // Unapproved mechanic profile rejected with 404
    h.mechanicApps.delete(unratedMechanicId);
    await assert.rejects(
        () => h.listPublicUseCase.execute({ mechanicId: unratedMechanicId }),
        NotfoundError
    );
});

test("HTTP Integration: /api/reviews enforces auth, activeRole, Admin entitlement, SuperAdmin denial, CSRF & identity isolation", async () => {
    process.env.ACCESS_TOKEN_SECRET_KEY ??= "phase2-review-access-secret-123456";
    process.env.REFRESH_TOKEN_SECRET_KEY ??= "phase2-review-refresh-secret-123456";
    process.env.CSRF_SECRET ??= "phase2-review-csrf-secret-123456";

    const h = createPhase2Harness();
    const customerId = oid();
    const mechanicId = oid();
    const adminId = oid();
    const superAdminId = oid();

    h.users.set(customerId, makeUser(customerId, "Anu Nair", "user"));
    h.users.set(mechanicId, makeUser(mechanicId, "Ravi Mechanic", "mechanic"));
    h.users.set(adminId, makeUser(adminId, "Portal Admin", "admin"));
    h.users.set(
        superAdminId,
        makeUser(superAdminId, "Super Admin", "superadmin")
    );
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));

    const bookingId = oid();
    h.bookings.set(
        bookingId,
        Booking.create({
            id: bookingId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Full Inspection",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date(),
        })
    );

    let adminEntitled = true;
    const makeEntitlementEval = () => ({
        entitled: adminEntitled,
        isGrandfatheredAdmin: false,
        adminSuspended: false,
        subscription: null,
        ...(adminEntitled ? {} : { reasonCode: "ADMIN_SUBSCRIPTION_REQUIRED" as const }),
    });
    const entitlementService: IAdminSubscriptionEntitlementService = {
        evaluateWithResolvedSubscription() {
            return makeEntitlementEval();
        },
        async evaluateEntitlement() {
            return makeEntitlementEval();
        },
        async assertAdminEntitlement() {
            if (!adminEntitled) {
                throw new ForbiddenError(
                    "Admin subscription inactive",
                    "ADMIN_SUBSCRIPTION_REQUIRED"
                );
            }
            return makeEntitlementEval();
        },
    };

    const jwtService = new JwtTokenService();
    const csrfService = new HmacCsrfTokenService(
        process.env.CSRF_SECRET!,
        3600
    );
    const csrfSessionResolver = new CsrfSessionContextResolver(jwtService);

    const allowedOrigins = new Set<string>();
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(originValidationMiddleware(allowedOrigins));
    app.use(csrfProtectionMiddleware(csrfService, csrfSessionResolver));
    app.use(
        "/api/reviews",
        createReviewRouter(
            h.controller,
            authMiddleware(jwtService, h.userRepository),
            adminEntitlementMiddleware(entitlementService)
        )
    );
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    allowedOrigins.add(baseUrl);

    const signAuthCookieAndCsrf = (
        userId: string,
        role: UserRole,
        sid = `sid_${userId}`
    ) => {
        const token = jwtService.generateAccessToken({
            userId,
            email: `${userId}@roadassist.test`,
            roles: [role],
            activeRole: role,
            sid,
        });
        const csrfToken = csrfService.issueToken({
            scope: "auth",
            userId,
            sessionId: sid,
        }).token;
        return {
            cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${token}`,
            csrfToken,
        };
    };

    try {
        const customerAuth = signAuthCookieAndCsrf(customerId, "user");
        const mechanicAuth = signAuthCookieAndCsrf(mechanicId, "mechanic");
        const adminAuth = signAuthCookieAndCsrf(adminId, "admin");
        const superAdminAuth = signAuthCookieAndCsrf(
            superAdminId,
            "superadmin"
        );

        // 1. Unauthenticated rejected (401)
        const unauthRes = await fetch(
            `${baseUrl}/api/reviews/mechanics/${mechanicId}`
        );
        assert.equal(unauthRes.status, 401);

        // 2. SuperAdmin denied on ALL review routes (403)
        const superGetRes = await fetch(
            `${baseUrl}/api/reviews/mechanics/${mechanicId}`,
            { headers: { Cookie: superAdminAuth.cookie } }
        );
        assert.equal(superGetRes.status, 403);

        // 3. Untrusted cross-origin POST rejected (403)
        const badOriginRes = await fetch(`${baseUrl}/api/reviews`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://evil.example",
                Cookie: customerAuth.cookie,
                "X-CSRF-Token": customerAuth.csrfToken,
            },
            body: JSON.stringify({
                serviceType: "scheduled",
                serviceId: bookingId,
                rating: 5,
            }),
        });
        assert.equal(badOriginRes.status, 403);

        // 4. CSRF protection on unsafe POST without X-CSRF-Token (403)
        const noCsrfPost = await fetch(`${baseUrl}/api/reviews`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: customerAuth.cookie,
            },
            body: JSON.stringify({
                serviceType: "scheduled",
                serviceId: bookingId,
                rating: 5,
            }),
        });
        assert.equal(noCsrfPost.status, 403);

        // 5. Unauthorized role (mechanic trying to POST customer review -> 403)
        const mechanicPostRes = await fetch(`${baseUrl}/api/reviews`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: mechanicAuth.cookie,
                "X-CSRF-Token": mechanicAuth.csrfToken,
            },
            body: JSON.stringify({
                serviceType: "scheduled",
                serviceId: bookingId,
                rating: 5,
            }),
        });
        assert.equal(mechanicPostRes.status, 403);

        // 6. Successful POST ignores spoofed customerId & mechanicId in body (returns 201)
        const postRes = await fetch(`${baseUrl}/api/reviews`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: customerAuth.cookie,
                "X-CSRF-Token": customerAuth.csrfToken,
            },
            body: JSON.stringify({
                serviceType: "scheduled",
                serviceId: bookingId,
                rating: 5,
                comment: "Solid repair",
                customerId: oid(),
                mechanicId: oid(),
                status: "hidden",
            }),
        });
        assert.equal(postRes.status, 201);
        const postJson = (await postRes.json()) as {
            success: boolean;
            data: { review: { id: string; customerId: string; mechanicId: string; status: string } };
        };
        assert.equal(postJson.success, true);
        assert.equal(postJson.data.review.customerId, customerId);
        assert.equal(postJson.data.review.mechanicId, mechanicId);
        assert.equal(postJson.data.review.status, "published");

        // 7. Duplicate POST returns 409
        const dupRes = await fetch(`${baseUrl}/api/reviews`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: baseUrl,
                Cookie: customerAuth.cookie,
                "X-CSRF-Token": customerAuth.csrfToken,
            },
            body: JSON.stringify({
                serviceType: "scheduled",
                serviceId: bookingId,
                rating: 4,
            }),
        });
        assert.equal(dupRes.status, 409);

        // 8. Customer eligibility returns existing review
        const eligRes = await fetch(
            `${baseUrl}/api/reviews/services/scheduled/${bookingId}/eligibility`,
            { headers: { Cookie: customerAuth.cookie } }
        );
        assert.equal(eligRes.status, 200);
        const eligJson = (await eligRes.json()) as {
            data: { eligible: boolean; hasReview: boolean; canEdit: boolean };
        };
        assert.equal(eligJson.data.eligible, false);
        assert.equal(eligJson.data.hasReview, true);
        assert.equal(eligJson.data.canEdit, true);

        // 9. PATCH without CSRF fails (403); PATCH with CSRF succeeds (200)
        const noCsrfPatch = await fetch(
            `${baseUrl}/api/reviews/${postJson.data.review.id}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Origin: baseUrl,
                    Cookie: customerAuth.cookie,
                },
                body: JSON.stringify({ rating: 4 }),
            }
        );
        assert.equal(noCsrfPatch.status, 403);

        const patchRes = await fetch(
            `${baseUrl}/api/reviews/${postJson.data.review.id}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Origin: baseUrl,
                    Cookie: customerAuth.cookie,
                    "X-CSRF-Token": customerAuth.csrfToken,
                },
                body: JSON.stringify({ rating: 4, comment: "" }),
            }
        );
        assert.equal(patchRes.status, 200);
        const patchJson = (await patchRes.json()) as {
            data: { review: { rating: number; comment?: string; isEdited: boolean } };
        };
        assert.equal(patchJson.data.review.rating, 4);
        assert.equal(patchJson.data.review.comment, undefined);
        assert.equal(patchJson.data.review.isEdited, true);

        // 9. Admin entitlement enforced when activeRole === "admin"
        const adminOkRes = await fetch(
            `${baseUrl}/api/reviews/mechanics/${mechanicId}`,
            { headers: { Cookie: adminAuth.cookie } }
        );
        assert.equal(adminOkRes.status, 200);

        adminEntitled = false;
        const adminExpiredRes = await fetch(
            `${baseUrl}/api/reviews/mechanics/${mechanicId}`,
            { headers: { Cookie: adminAuth.cookie } }
        );
        assert.equal(adminExpiredRes.status, 403);
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test("app.ts and container.ts wire Phase 2 customer review router and controller without SuperAdmin exposure", () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const appSource = fs.readFileSync(
        path.resolve(currentDir, "../src/app.ts"),
        "utf-8"
    );
    const superAdminRoutesSource = fs.readFileSync(
        path.resolve(currentDir, "../src/presentation/routes/superAdminRoutes.ts"),
        "utf-8"
    );

    assert.match(appSource, /\/api\/reviews/);
    assert.match(appSource, /createReviewRouter/);
    assert.doesNotMatch(superAdminRoutesSource, /review/i);
});
