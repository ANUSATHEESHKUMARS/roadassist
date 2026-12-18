import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";

import {
    REVIEW_BAYESIAN_CONFIDENCE_WEIGHT,
    REVIEW_BAYESIAN_REFERENCE_RATING,
    REVIEW_EDIT_WINDOW_MS,
    REVIEW_MAX_COMMENT_LENGTH,
} from "../src/application/constants/reviewConfig.ts";
import {
    RatingSummaryService,
    type DiscoverySortableCandidate,
} from "../src/application/services/RatingSummaryService.ts";
import { ReviewEligibilityService } from "../src/application/services/ReviewEligibilityService.ts";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../src/application/validators/ReviewValidator.ts";
import { DomainError } from "../src/domain/errors/DomainError.ts";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.ts";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.ts";
import type { IEmergencyRepairRepository } from "../src/domain/repositories/IEmergencyWorkflowRepositories.ts";
import type { IMechanicRatingSummaryRepository } from "../src/domain/repositories/IMechanicRatingSummaryRepository.ts";
import type {
    AggregatedPublishedRatingStats,
    IMechanicReviewRepository,
    MechanicWrittenReviewPreview,
    ReviewServiceReference,
} from "../src/domain/repositories/IMechanicReviewRepository.ts";
import { Booking } from "../src/domain/User/entities/Booking.ts";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.ts";
import { EmergencyRepair } from "../src/domain/User/entities/EmergencyWorkflow.ts";
import { MechanicRatingSummary } from "../src/domain/User/entities/MechanicRatingSummary.ts";
import { MechanicReview } from "../src/domain/User/entities/MechanicReview.ts";
import { MechanicReviewReport } from "../src/domain/User/entities/MechanicReviewReport.ts";
import {
    createEmptyRatingDistribution,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../src/domain/User/Types/ReviewTypes.ts";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.ts";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.ts";
import { BadRequest } from "../src/shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.ts";
import { ResourceConflictError } from "../src/shared/errors/ResourceConflictError.ts";

function oid(): string {
    return new Types.ObjectId().toString();
}

function createInMemoryRepos() {
    const bookings = new Map<string, Booking>();
    const emergencyRequests = new Map<string, EmergencyRequest>();
    const emergencyRepairs = new Map<string, EmergencyRepair>();
    const reviews = new Map<string, MechanicReview>();
    const summaries = new Map<string, MechanicRatingSummary>();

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
            return reviews.get(reviewId) ?? null;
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
                    return existing;
                }
            }
            return null;
        },
        async findPublishedByMechanicPaginated() {
            return { reviews: [], total: 0 };
        },
        async findByCustomerIdPaginated() {
            return { reviews: [], total: 0 };
        },
        async findByServiceReferences(refs: readonly ReviewServiceReference[]) {
            return Array.from(reviews.values()).filter((rev) =>
                refs.some(
                    (ref) =>
                        ref.serviceType === rev.serviceType &&
                        ref.serviceId === rev.serviceId
                )
            );
        },
        async findLatestPublishedWrittenPreviewsByMechanicIds() {
            return new Map<string, MechanicWrittenReviewPreview>();
        },
        async updateContent(review: MechanicReview) {
            if (!review.id || !reviews.has(review.id)) {
                return null;
            }
            reviews.set(review.id, review);
            return review;
        },
        async updateModerationStatus(
            review: MechanicReview,
            expectedPreviousStatus: ReviewStatus
        ) {
            if (!review.id) {
                return null;
            }
            const existing = reviews.get(review.id);
            if (!existing || existing.status !== expectedPreviousStatus) {
                return null;
            }
            reviews.set(review.id, review);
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
            let published = 0;
            let hidden = 0;
            for (const review of reviews.values()) {
                if (review.status === "published") {
                    published += 1;
                } else {
                    hidden += 1;
                }
            }
            return { total: published + hidden, published, hidden };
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

    return {
        bookings,
        emergencyRequests,
        emergencyRepairs,
        reviews,
        summaries,
        mechanicReviewRepository,
        mechanicRatingSummaryRepository,
        eligibilityService,
        summaryService,
    };
}

test("Domain validation: MechanicReview star rating, comments, tags & ReviewValidator rules", () => {
    const mechanicId = oid();
    const customerId = oid();
    const serviceId = oid();

    for (const star of [1, 2, 3, 4, 5] as const) {
        const review = MechanicReview.createNew({
            mechanicId,
            customerId,
            serviceType: "scheduled",
            serviceId,
            rating: star,
            comment: "  Prompt repair and clear explanation.  ",
            feedbackTags: ["on_time", "professional"],
        });
        assert.equal(review.rating, star);
        assert.equal(review.comment, "Prompt repair and clear explanation.");
        assert.deepEqual(review.feedbackTags, ["on_time", "professional"]);
        assert.equal(review.status, "published");
    }

    // Blank comment normalizes to undefined
    const noComment = MechanicReview.createNew({
        mechanicId,
        customerId,
        serviceType: "emergency",
        serviceId,
        rating: 4,
        comment: "    ",
    });
    assert.equal(noComment.comment, undefined);

    // Invalid star ratings
    for (const invalidRating of [0, 6, -1, 4.5, Number.NaN, Infinity]) {
        assert.throws(
            () =>
                MechanicReview.createNew({
                    mechanicId,
                    customerId,
                    serviceType: "scheduled",
                    serviceId,
                    rating: invalidRating,
                }),
            (err: unknown) =>
                err instanceof DomainError &&
                err.code === "INVALID_REVIEW_RATING"
        );
        assert.throws(
            () => ReviewValidator.validateStarRating(invalidRating),
            (err: unknown) =>
                err instanceof BadRequest &&
                err.code === "INVALID_REVIEW_RATING"
        );
    }

    // Non-numeric rating via transport validator
    assert.throws(
        () => ReviewValidator.validateStarRating("5"),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "INVALID_REVIEW_RATING"
    );

    // Max comment boundary (1000 allowed, 1001 rejected)
    const exactMax = "a".repeat(REVIEW_MAX_COMMENT_LENGTH);
    const maxReview = MechanicReview.createNew({
        mechanicId,
        customerId,
        serviceType: "scheduled",
        serviceId,
        rating: 5,
        comment: exactMax,
    });
    assert.equal(maxReview.comment?.length, REVIEW_MAX_COMMENT_LENGTH);

    assert.throws(
        () =>
            MechanicReview.createNew({
                mechanicId,
                customerId,
                serviceType: "scheduled",
                serviceId,
                rating: 5,
                comment: "a".repeat(REVIEW_MAX_COMMENT_LENGTH + 1),
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "REVIEW_COMMENT_TOO_LONG"
    );

    // Unsupported feedback tags rejected
    assert.throws(
        () =>
            MechanicReview.createNew({
                mechanicId,
                customerId,
                serviceType: "scheduled",
                serviceId,
                rating: 5,
                feedbackTags: ["unsupported_tag"],
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "UNSUPPORTED_FEEDBACK_TAG"
    );

    // Duplicate feedback tags rejected
    assert.throws(
        () =>
            MechanicReview.createNew({
                mechanicId,
                customerId,
                serviceType: "scheduled",
                serviceId,
                rating: 5,
                feedbackTags: ["on_time", "on_time"],
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "DUPLICATE_FEEDBACK_TAG"
    );
    assert.throws(
        () =>
            ReviewValidator.validateOptionalFeedbackTags([
                "on_time",
                "on_time",
            ]),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "DUPLICATE_FEEDBACK_TAG"
    );

    // Self-review prevention in domain entity
    assert.throws(
        () =>
            MechanicReview.createNew({
                mechanicId: customerId,
                customerId,
                serviceType: "scheduled",
                serviceId,
                rating: 5,
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "MECHANIC_SELF_REVIEW_FORBIDDEN"
    );

    // Domain error translation maps forbidden/conflict/bad_request properly
    assert.throws(
        () =>
            translateReviewDomainError(
                new DomainError("Self review", "MECHANIC_SELF_REVIEW_FORBIDDEN")
            ),
        (err: unknown) =>
            err instanceof ForbiddenError && err.statusCode === 403
    );
    assert.throws(
        () =>
            translateReviewDomainError(
                new DomainError("Dup review", "DUPLICATE_SERVICE_REVIEW")
            ),
        (err: unknown) =>
            err instanceof ResourceConflictError && err.statusCode === 409
    );

    // Transport validator checks
    assert.equal(ReviewValidator.validateObjectId(mechanicId, "mechanicId"), mechanicId);
    assert.throws(() => ReviewValidator.validateObjectId("bad-id", "mechanicId"), BadRequest);
    assert.equal(ReviewValidator.validateServiceType("Scheduled"), "scheduled");
    assert.throws(() => ReviewValidator.validateServiceType("other"), BadRequest);
    assert.equal(ReviewValidator.validateDiscoverySortOption(undefined), "recommended");
    assert.equal(ReviewValidator.validateDiscoverySortOption("highest_rated"), "highest_rated");
    assert.throws(() => ReviewValidator.validateDiscoverySortOption("price"), BadRequest);
    assert.deepEqual(ReviewValidator.validatePagination(2, 100), {
        page: 2,
        limit: 50,
    });
    assert.throws(() => ReviewValidator.validatePagination(0, 10), BadRequest);
    assert.throws(() => ReviewValidator.validateRequiredModerationReason("   "), BadRequest);

    // MechanicReviewReport domain validation & resolution
    const report = MechanicReviewReport.createNew({
        reviewId: oid(),
        mechanicId,
        reporterId: mechanicId,
        reporterRole: "mechanic",
        reason: "abusive_language",
        details: "  Contains profanity  ",
    });
    assert.equal(report.status, "open");
    assert.equal(report.details, "Contains profanity");
    const resolvedReport = report.resolve(oid(), "action_taken", "Hidden");
    assert.equal(resolvedReport.status, "action_taken");
    assert.throws(
        () => resolvedReport.resolve(oid(), "dismissed"),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "REVIEW_REPORT_ALREADY_RESOLVED"
    );
});

test("Review eligibility: scheduled & emergency completion, ownership, self-review, duplicates & retrieval", async () => {
    const harness = createInMemoryRepos();
    const customerId = oid();
    const otherCustomerId = oid();
    const mechanicId = oid();

    const completedBookingId = oid();
    harness.bookings.set(
        completedBookingId,
        Booking.create({
            id: completedBookingId,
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

    const eligibleScheduled =
        await harness.eligibilityService.assertEligibleForNewReview(
            customerId,
            "scheduled",
            completedBookingId
        );
    assert.equal(eligibleScheduled.mechanicId, mechanicId);
    assert.equal(eligibleScheduled.customerId, customerId);

    // Second completed scheduled booking with same mechanic must also be allowed
    const secondBookingId = oid();
    harness.bookings.set(
        secondBookingId,
        Booking.create({
            id: secondBookingId,
            userId: customerId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Wheel Alignment",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "afternoon",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date(),
        })
    );

    // Incomplete, cancelled, and expired scheduled bookings rejected
    for (const status of ["in_progress", "cancelled", "expired"] as const) {
        const id = oid();
        harness.bookings.set(
            id,
            Booking.create({
                id,
                userId: customerId,
                vehicleId: oid(),
                mechanicId,
                bookingType: "scheduled",
                serviceType: "Service",
                serviceAddress: "Kochi",
                scheduledDate: new Date(),
                slot: "morning",
                bookingAmount: 800,
                status,
            })
        );
        await assert.rejects(
            () =>
                harness.eligibilityService.assertEligibleForNewReview(
                    customerId,
                    "scheduled",
                    id
                ),
            (err: unknown) =>
                err instanceof BadRequest &&
                err.code === "SERVICE_NOT_COMPLETED"
        );
    }

    // Wrong customer rejected
    await assert.rejects(
        () =>
            harness.eligibilityService.assertEligibleForNewReview(
                otherCustomerId,
                "scheduled",
                completedBookingId
            ),
        (err: unknown) =>
            err instanceof ForbiddenError &&
            err.code === "SERVICE_OWNERSHIP_FORBIDDEN"
    );

    // Multi-role mechanic self-review rejected
    const selfBookingId = oid();
    harness.bookings.set(
        selfBookingId,
        Booking.create({
            id: selfBookingId,
            userId: mechanicId,
            vehicleId: oid(),
            mechanicId,
            bookingType: "scheduled",
            serviceType: "Self Service",
            serviceAddress: "Kochi",
            scheduledDate: new Date(),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date(),
        })
    );
    await assert.rejects(
        () =>
            harness.eligibilityService.assertEligibleForNewReview(
                mechanicId,
                "scheduled",
                selfBookingId
            ),
        (err: unknown) =>
            err instanceof ForbiddenError &&
            err.code === "MECHANIC_SELF_REVIEW_FORBIDDEN"
    );

    // Emergency service completed WITH completed repair accepted
    const emergencyId = oid();
    harness.emergencyRequests.set(
        emergencyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "battery",
            "Battery dead",
            "Car won't start",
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
    harness.emergencyRepairs.set(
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

    const eligibleEmergency =
        await harness.eligibilityService.assertEligibleForNewReview(
            customerId,
            "emergency",
            emergencyId
        );
    assert.equal(eligibleEmergency.mechanicId, mechanicId);
    assert.equal(eligibleEmergency.serviceType, "emergency");

    // Emergency request marked completed while repair is still in_progress rejected
    const incompleteRepairEmergencyId = oid();
    harness.emergencyRequests.set(
        incompleteRepairEmergencyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "engine",
            "Overheating",
            undefined,
            [],
            "completed",
            mechanicId,
            [],
            incompleteRepairEmergencyId,
            new Date(),
            new Date(),
            new Date(),
            new Date(),
            new Date(),
            new Date()
        )
    );
    harness.emergencyRepairs.set(
        incompleteRepairEmergencyId,
        new EmergencyRepair({
            emergencyRequestId: incompleteRepairEmergencyId,
            mechanicId,
            estimateId: oid(),
            status: "in_progress",
            progressLogs: [],
            partsUsed: [],
            startedAt: new Date(),
        })
    );
    await assert.rejects(
        () =>
            harness.eligibilityService.assertEligibleForNewReview(
                customerId,
                "emergency",
                incompleteRepairEmergencyId
            ),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "EMERGENCY_REPAIR_NOT_COMPLETED"
    );

    // Emergency inspection-only completion (request still "arrived", no completed repair) rejected
    const inspectionOnlyId = oid();
    harness.emergencyRequests.set(
        inspectionOnlyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "engine",
            "Engine misfire",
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
            harness.eligibilityService.assertEligibleForNewReview(
                customerId,
                "emergency",
                inspectionOnlyId
            ),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "SERVICE_NOT_COMPLETED"
    );

    // Missing assigned mechanic rejected
    const missingMechanicEmergencyId = oid();
    harness.emergencyRequests.set(
        missingMechanicEmergencyId,
        new EmergencyRequest(
            customerId,
            oid(),
            { latitude: 9.93, longitude: 76.26 },
            "fuel",
            "Out of fuel",
            undefined,
            [],
            "completed",
            null,
            [],
            missingMechanicEmergencyId,
            new Date(),
            new Date(),
            undefined,
            undefined,
            undefined,
            new Date()
        )
    );
    await assert.rejects(
        () =>
            harness.eligibilityService.assertEligibleForNewReview(
                customerId,
                "emergency",
                missingMechanicEmergencyId
            ),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "MISSING_ASSIGNED_MECHANIC"
    );

    // Submitting review blocks duplicate submission (409) while remaining retrievable by owner
    const createdReview = await harness.mechanicReviewRepository.create(
        MechanicReview.createNew({
            mechanicId,
            customerId,
            serviceType: "scheduled",
            serviceId: completedBookingId,
            rating: 5,
            comment: "Excellent service",
        })
    );

    await assert.rejects(
        () =>
            harness.eligibilityService.assertEligibleForNewReview(
                customerId,
                "scheduled",
                completedBookingId
            ),
        (err: unknown) =>
            err instanceof ResourceConflictError &&
            err.statusCode === 409 &&
            err.code === "DUPLICATE_SERVICE_REVIEW"
    );

    const inspected = await harness.eligibilityService.inspectServiceReviewStatus(
        customerId,
        "scheduled",
        completedBookingId
    );
    assert.equal(inspected.eligibleForNewReview, false);
    assert.equal(inspected.canEditExistingReview, true);
    assert.equal(inspected.existingReview?.id, createdReview.id);

    // Second completed booking for the SAME mechanic remains eligible
    const secondEligible =
        await harness.eligibilityService.assertEligibleForNewReview(
            customerId,
            "scheduled",
            secondBookingId
        );
    assert.equal(secondEligible.mechanicId, mechanicId);
});

test("Review editing: 7-day boundary, immutable fields, hidden review restriction & deadline non-reset", () => {
    const mechanicId = oid();
    const customerId = oid();
    const serviceId = oid();
    const createdAt = new Date("2026-12-01T10:00:00.000Z");
    const exactDeadline = new Date(createdAt.getTime() + REVIEW_EDIT_WINDOW_MS);

    const original = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId,
        serviceType: "scheduled",
        serviceId,
        rating: 4,
        comment: "Initial review",
        feedbackTags: ["on_time"],
        status: "published",
        moderationHistory: [],
        createdAt,
        updatedAt: createdAt,
    });

    // Edit at Day 3 succeeds and keeps original createdAt + immutable identifiers
    const day3 = new Date(createdAt.getTime() + 3 * 24 * 60 * 60 * 1000);
    const editedDay3 = original.editByCustomer({
        customerId,
        rating: 5,
        comment: "Updated review on day 3",
        feedbackTags: ["on_time", "quality_service"],
        now: day3,
    });
    assert.equal(editedDay3.rating, 5);
    assert.equal(editedDay3.comment, "Updated review on day 3");
    assert.equal(editedDay3.editedAt?.getTime(), day3.getTime());
    assert.equal(editedDay3.createdAt?.getTime(), createdAt.getTime());
    assert.equal(editedDay3.customerId, customerId);
    assert.equal(editedDay3.mechanicId, mechanicId);
    assert.equal(editedDay3.serviceType, "scheduled");
    assert.equal(editedDay3.serviceId, serviceId);

    // Exact 7-day boundary accepted; deadline does NOT reset after Day 3 edit
    const editedAtDeadline = editedDay3.editByCustomer({
        customerId,
        rating: 4,
        now: exactDeadline,
    });
    assert.equal(editedAtDeadline.rating, 4);
    assert.equal(editedAtDeadline.editedAt?.getTime(), exactDeadline.getTime());
    assert.equal(editedAtDeadline.createdAt?.getTime(), createdAt.getTime());

    // 1ms past 7-day deadline rejected (even though edited on Day 7)
    const pastDeadline = new Date(exactDeadline.getTime() + 1);
    assert.throws(
        () =>
            editedAtDeadline.editByCustomer({
                customerId,
                rating: 3,
                now: pastDeadline,
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "REVIEW_EDIT_WINDOW_EXPIRED"
    );

    // Hidden reviews cannot be edited by customers or become published
    const adminId = oid();
    const hidden = original.hideByAdmin(
        adminId,
        "Contains spam links",
        day3
    );
    assert.equal(hidden.status, "hidden");
    assert.equal(hidden.rating, 4);
    assert.equal(hidden.comment, "Initial review");
    assert.equal(hidden.moderationHistory.length, 1);

    assert.throws(
        () =>
            hidden.editByCustomer({
                customerId,
                rating: 5,
                now: day3,
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "HIDDEN_REVIEW_EDIT_FORBIDDEN"
    );

    // Mandatory moderation reason enforced
    assert.throws(
        () => original.hideByAdmin(adminId, "   "),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "INVALID_MODERATION_REASON"
    );
});

test("Rating calculation & summary invariants: distribution, hidden/restore, edits, zero state & precision", async () => {
    const harness = createInMemoryRepos();
    const mechanicId = oid();

    // Unrated mechanic starts with explicit hasRatings=false and 0 values
    const emptySummary = await harness.summaryService.getSummaryOrEmpty(
        mechanicId
    );
    assert.equal(emptySummary.totalRatings, 0);
    assert.equal(emptySummary.ratingSum, 0);
    assert.equal(emptySummary.averageRating, 0);
    assert.equal(emptySummary.hasRatings, false);
    assert.equal(emptySummary.publicAverageRating, null);
    assert.deepEqual(emptySummary.ratingDistribution, {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0,
    });

    // First review
    const first = await harness.mechanicReviewRepository.create(
        MechanicReview.createNew({
            mechanicId,
            customerId: oid(),
            serviceType: "scheduled",
            serviceId: oid(),
            rating: 5,
        })
    );
    const afterFirst =
        await harness.summaryService.recalculateAndPersistSummary(mechanicId);
    assert.equal(afterFirst.totalRatings, 1);
    assert.equal(afterFirst.ratingSum, 5);
    assert.equal(afterFirst.averageRating, 5);
    assert.equal(afterFirst.hasRatings, true);

    // Add 4, 5, 3, 4 => Prompt example [5, 4, 5, 3, 4]
    const extraRatings: StarValue[] = [4, 5, 3, 4];
    const extraReviews: MechanicReview[] = [first];
    for (const star of extraRatings) {
        extraReviews.push(
            await harness.mechanicReviewRepository.create(
                MechanicReview.createNew({
                    mechanicId,
                    customerId: oid(),
                    serviceType: "scheduled",
                    serviceId: oid(),
                    rating: star,
                })
            )
        );
    }

    const afterFive =
        await harness.summaryService.recalculateAndPersistSummary(mechanicId);
    assert.equal(afterFive.ratingSum, 21);
    assert.equal(afterFive.totalRatings, 5);
    assert.equal(afterFive.averageRating, 4.2);
    assert.deepEqual(afterFive.ratingDistribution, {
        1: 0,
        2: 0,
        3: 1,
        4: 2,
        5: 2,
    });

    // Hide a 5-star review -> excluded from summary ([4, 5, 3, 4] => sum 16, count 4, avg 4.0)
    const adminId = oid();
    const hiddenFirst = first.hideByAdmin(adminId, "Inappropriate language");
    await harness.mechanicReviewRepository.updateModerationStatus(
        hiddenFirst,
        "published"
    );
    const afterHide =
        await harness.summaryService.recalculateAndPersistSummary(mechanicId);
    assert.equal(afterHide.ratingSum, 16);
    assert.equal(afterHide.totalRatings, 4);
    assert.equal(afterHide.averageRating, 4);

    // Edit one 4-star review down to 1-star ([1, 5, 3, 4] => sum 13, count 4, avg 3.25)
    const secondReview = extraReviews[1]!;
    const editedSecond = secondReview.editByCustomer({
        customerId: secondReview.customerId,
        rating: 1,
        now: new Date(secondReview.createdAt!.getTime() + 1000),
    });
    await harness.mechanicReviewRepository.updateContent(editedSecond);
    const afterEdit =
        await harness.summaryService.recalculateAndPersistSummary(mechanicId);
    assert.equal(afterEdit.ratingSum, 13);
    assert.equal(afterEdit.totalRatings, 4);
    assert.equal(afterEdit.averageRating, 3.25);

    // Restore the hidden 5-star review ([5, 1, 5, 3, 4] => sum 18, count 5, avg 3.6)
    const restoredFirst = hiddenFirst.restoreByAdmin(
        adminId,
        "Appeal reviewed and verified"
    );
    await harness.mechanicReviewRepository.updateModerationStatus(
        restoredFirst,
        "hidden"
    );
    const afterRestore =
        await harness.summaryService.recalculateAndPersistSummary(mechanicId);
    assert.equal(afterRestore.ratingSum, 18);
    assert.equal(afterRestore.totalRatings, 5);
    assert.equal(afterRestore.averageRating, 3.6);

    // Full calculation precision preserved internally (13 / 3 = 4.333333333333333)
    const precisionMechanicId = oid();
    for (const star of [5, 4, 4] as const) {
        await harness.mechanicReviewRepository.create(
            MechanicReview.createNew({
                mechanicId: precisionMechanicId,
                customerId: oid(),
                serviceType: "emergency",
                serviceId: oid(),
                rating: star,
            })
        );
    }
    const precisionSummary =
        await harness.summaryService.recalculateAndPersistSummary(
            precisionMechanicId
        );
    assert.equal(precisionSummary.averageRating, 13 / 3);

    // Invariant enforcement rejects inconsistent summary data
    assert.throws(
        () =>
            MechanicRatingSummary.create({
                mechanicId,
                ratingSum: 10,
                totalRatings: 1,
                averageRating: 10,
                ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
            }),
        (err: unknown) =>
            err instanceof DomainError &&
            err.code === "INVALID_RATING_SUMMARY_INVARIANTS"
    );
});

test("Bayesian weighted ranking, discovery sort comparators & retry distinction", async () => {
    const harness = createInMemoryRepos();

    // Prompt examples with referenceRating = 4.0, confidenceWeight = 10
    assert.equal(REVIEW_BAYESIAN_REFERENCE_RATING, 4.0);
    assert.equal(REVIEW_BAYESIAN_CONFIDENCE_WEIGHT, 10);

    const scoreA = harness.summaryService.calculateBayesianWeightedScore(5, 1);
    const scoreB =
        harness.summaryService.calculateBayesianWeightedScore(490, 100);
    const scoreC =
        harness.summaryService.calculateBayesianWeightedScore(240, 50);
    const scoreNew = harness.summaryService.calculateBayesianWeightedScore(
        0,
        0
    );

    assert.ok(Math.abs(scoreA - 45 / 11) < 1e-12); // ~4.0909
    assert.ok(Math.abs(scoreB - 530 / 110) < 1e-12); // ~4.8182
    assert.ok(Math.abs(scoreC - 280 / 60) < 1e-12); // ~4.6667
    assert.equal(scoreNew, 4.0);
    assert.ok(scoreB > scoreC && scoreC > scoreA);

    // Invalid ranking inputs rejected
    assert.throws(
        () => harness.summaryService.calculateBayesianWeightedScore(10, 1),
        BadRequest
    );
    assert.throws(
        () => harness.summaryService.calculateBayesianWeightedScore(-1, 0),
        BadRequest
    );
    assert.throws(
        () =>
            harness.summaryService.calculateBayesianWeightedScore(5, 1, {
                referenceRating: 6,
                confidenceWeight: 10,
            }),
        BadRequest
    );

    const candidates: DiscoverySortableCandidate[] = [
        {
            mechanicId: "mech-one-five",
            distanceKm: 1.5,
            experienceYears: 4,
            ratingSum: 5,
            totalRatings: 1,
            averageRating: 5.0,
        },
        {
            mechanicId: "mech-hundred-high",
            distanceKm: 4.0,
            experienceYears: 8,
            ratingSum: 490,
            totalRatings: 100,
            averageRating: 4.9,
        },
        {
            mechanicId: "mech-unrated",
            distanceKm: 0.8,
            experienceYears: 12,
            ratingSum: 0,
            totalRatings: 0,
            averageRating: 0,
        },
    ];

    assert.deepEqual(
        harness.summaryService
            .sortDiscoveryCandidates(candidates, "recommended")
            .map((c) => c.mechanicId),
        ["mech-hundred-high", "mech-one-five", "mech-unrated"]
    );
    assert.deepEqual(
        harness.summaryService
            .sortDiscoveryCandidates(candidates, "highest_rated")
            .map((c) => c.mechanicId),
        ["mech-one-five", "mech-hundred-high", "mech-unrated"]
    );
    assert.deepEqual(
        harness.summaryService
            .sortDiscoveryCandidates(candidates, "nearest")
            .map((c) => c.mechanicId),
        ["mech-unrated", "mech-one-five", "mech-hundred-high"]
    );
    assert.deepEqual(
        harness.summaryService
            .sortDiscoveryCandidates(candidates, "most_ratings")
            .map((c) => c.mechanicId),
        ["mech-hundred-high", "mech-one-five", "mech-unrated"]
    );
    assert.deepEqual(
        harness.summaryService
            .sortDiscoveryCandidates(candidates, "experience")
            .map((c) => c.mechanicId),
        ["mech-unrated", "mech-hundred-high", "mech-one-five"]
    );

    // Retry distinguishes summary conflict from duplicate review conflict
    let summaryConflictAttempts = 0;
    const txManager: ITransactionManager = {
        async execute<T>(op: (tx: ITransactionContext) => Promise<T>) {
            return op({} as ITransactionContext);
        },
    };

    const retriedResult =
        await harness.summaryService.runTransactionalMutationWithRetry(
            txManager,
            async () => {
                summaryConflictAttempts += 1;
                if (summaryConflictAttempts === 1) {
                    throw new ResourceConflictError(
                        "Concurrent upsert",
                        "RATING_SUMMARY_UPSERT_CONFLICT"
                    );
                }
                return "ok";
            },
            2
        );
    assert.equal(retriedResult, "ok");
    assert.equal(summaryConflictAttempts, 2);

    let duplicateAttempts = 0;
    await assert.rejects(
        () =>
            harness.summaryService.runTransactionalMutationWithRetry(
                txManager,
                async () => {
                    duplicateAttempts += 1;
                    throw new ResourceConflictError(
                        "Duplicate review",
                        "DUPLICATE_SERVICE_REVIEW"
                    );
                },
                2
            ),
        (err: unknown) =>
            err instanceof ResourceConflictError &&
            err.code === "DUPLICATE_SERVICE_REVIEW"
    );
    assert.equal(duplicateAttempts, 1);
});

test("DI container registers Phase 1 repositories, services, and transaction manager", () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const containerSource = fs.readFileSync(
        path.resolve(currentDir, "../src/di/container.ts"),
        "utf-8"
    );

    assert.match(containerSource, /export const mechanicReviewRepository\s*=\s*new MongoMechanicReviewRepository\(\)/);
    assert.match(containerSource, /export const mechanicRatingSummaryRepository\s*=\s*\n\s*new MongoMechanicRatingSummaryRepository\(\)/);
    assert.match(containerSource, /export const mechanicReviewReportRepository\s*=\s*\n\s*new MongoMechanicReviewReportRepository\(\)/);
    assert.match(containerSource, /export const reviewEligibilityService\s*=\s*new ReviewEligibilityService\(/);
    assert.match(containerSource, /export const ratingSummaryService\s*=\s*new RatingSummaryService\(/);
    assert.match(containerSource, /export const reviewTransactionManager\s*=\s*transactionMapper/);
});
