import test from "node:test";
import assert from "node:assert/strict";
import mongoose, { Types } from "mongoose";

import { RatingSummaryService } from "../src/application/services/RatingSummaryService.ts";
import { ReviewEligibilityService } from "../src/application/services/ReviewEligibilityService.ts";
import { HideMechanicReviewUseCase } from "../src/application/useCase/review/admin/HideMechanicReviewUseCase.ts";
import { RestoreMechanicReviewUseCase } from "../src/application/useCase/review/admin/RestoreMechanicReviewUseCase.ts";
import { SubmitReviewReportUseCase } from "../src/application/useCase/review/SubmitReviewReportUseCase.ts";
import { EditServiceReviewUseCase } from "../src/application/useCase/review/EditServiceReviewUseCase.ts";
import { SubmitServiceReviewUseCase } from "../src/application/useCase/review/SubmitServiceReviewUseCase.ts";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.ts";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.ts";
import type { IEmergencyRepairRepository } from "../src/domain/repositories/IEmergencyWorkflowRepositories.ts";
import { Booking } from "../src/domain/User/entities/Booking.ts";
import { MechanicReview } from "../src/domain/User/entities/MechanicReview.ts";
import { MechanicReviewReport } from "../src/domain/User/entities/MechanicReviewReport.ts";
import { MongoTransactionManager } from "../src/infrastructure/databases/MongoTransactionManager.ts";
import { MechanicRatingSummaryModel } from "../src/infrastructure/databases/models/MechanicRatingSummaryModel.ts";
import { MechanicReviewModel } from "../src/infrastructure/databases/models/MechanicReviewModel.ts";
import { MechanicReviewReportModel } from "../src/infrastructure/databases/models/MechanicReviewReportModel.ts";
import { ensureReviewIndexes } from "../src/infrastructure/databases/reviewIndexes.ts";
import { MongoMechanicRatingSummaryRepository } from "../src/infrastructure/repositories/MongoMechanicRatingSummaryRepository.ts";
import { MongoMechanicReviewReportRepository } from "../src/infrastructure/repositories/MongoMechanicReviewReportRepository.ts";
import { MongoMechanicReviewRepository } from "../src/infrastructure/repositories/MongoMechanicReviewRepository.ts";
import { ResourceConflictError } from "../src/shared/errors/ResourceConflictError.ts";

/**
 * Isolated replica-set integration suite.
 * Requires REVIEW_TEST_MONGO_URI pointing to a dedicated non-production replica set
 * so production/shared cluster records are never touched during test runs.
 */
test("Isolated MongoDB replica-set indexes, duplicate constraints, concurrent mutations & rollback", async (t) => {
    const testMongoUri = process.env.REVIEW_TEST_MONGO_URI?.trim();
    if (!testMongoUri) {
        t.skip(
            "REVIEW_TEST_MONGO_URI is not set; skipping live MongoDB replica-set review tests to protect non-test databases"
        );
        return;
    }

    try {
        await mongoose.connect(testMongoUri, {
            serverSelectionTimeoutMS: 4000,
        });
        const hello = await mongoose.connection.db?.admin().command({ hello: 1 });
        if (!hello?.setName) {
            await mongoose.disconnect();
            t.skip("Configured REVIEW_TEST_MONGO_URI is not a replica set");
            return;
        }
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        t.skip(`Isolated test replica set unreachable (${msg})`);
        return;
    }

    const reviewRepo = new MongoMechanicReviewRepository();
    const summaryRepo = new MongoMechanicRatingSummaryRepository();
    const reportRepo = new MongoMechanicReviewReportRepository();
    const txManager = new MongoTransactionManager();
    const summaryService = new RatingSummaryService(reviewRepo, summaryRepo);

    const createdMechanicIds: Types.ObjectId[] = [];
    const createdReviewIds: Types.ObjectId[] = [];
    const createdReportIds: Types.ObjectId[] = [];

    try {
        const indexStatus = await ensureReviewIndexes();
        assert.equal(indexStatus.uniqueServiceReviewIndexExists, true);
        assert.equal(indexStatus.uniqueMechanicSummaryIndexExists, true);
        assert.equal(indexStatus.uniqueReportPerReporterIndexExists, true);

        const [revIdx, sumIdx, repIdx] = await Promise.all([
            MechanicReviewModel.collection.indexes(),
            MechanicRatingSummaryModel.collection.indexes(),
            MechanicReviewReportModel.collection.indexes(),
        ]);
        const revNames = new Set(revIdx.map((idx) => idx.name));
        for (const expected of [
            "unique_review_per_service",
            "mechanic_published_reviews_recent_idx",
            "mechanic_published_written_previews_idx",
            "mechanic_published_reviews_rating_idx",
            "customer_reviews_history_idx",
            "admin_reviews_status_created_idx",
        ]) {
            assert.equal(revNames.has(expected), true);
        }
        assert.equal(
            sumIdx.some((idx) => idx.name === "unique_rating_summary_per_mechanic"),
            true
        );
        const repNames = new Set(repIdx.map((idx) => idx.name));
        for (const expected of [
            "unique_report_per_review_and_reporter",
            "review_reports_status_created_idx",
            "review_reports_review_status_idx",
        ]) {
            assert.equal(repNames.has(expected), true);
        }

        const mechanicId = new Types.ObjectId().toString();
        const customerA = new Types.ObjectId().toString();
        const serviceId1 = new Types.ObjectId().toString();
        createdMechanicIds.push(new Types.ObjectId(mechanicId));

        // 1. Concurrent duplicate submissions for the same serviceId -> 1 succeeds, 1 throws HTTP 409
        const dupResults = await Promise.allSettled([
            summaryService.runTransactionalMutationWithRetry(
                txManager,
                async (tx) => {
                    const saved = await reviewRepo.create(
                        MechanicReview.createNew({
                            mechanicId,
                            customerId: customerA,
                            serviceType: "scheduled",
                            serviceId: serviceId1,
                            rating: 5,
                        }),
                        tx
                    );
                    await summaryService.recalculateAndPersistSummary(
                        mechanicId,
                        tx
                    );
                    return saved;
                }
            ),
            summaryService.runTransactionalMutationWithRetry(
                txManager,
                async (tx) => {
                    const saved = await reviewRepo.create(
                        MechanicReview.createNew({
                            mechanicId,
                            customerId: customerA,
                            serviceType: "scheduled",
                            serviceId: serviceId1,
                            rating: 5,
                        }),
                        tx
                    );
                    await summaryService.recalculateAndPersistSummary(
                        mechanicId,
                        tx
                    );
                    return saved;
                }
            ),
        ]);

        const fulfilled = dupResults.filter((r) => r.status === "fulfilled");
        const rejected = dupResults.filter((r) => r.status === "rejected");
        assert.equal(fulfilled.length, 1);
        assert.equal(rejected.length, 1);
        assert.ok(
            rejected[0]!.reason instanceof ResourceConflictError &&
                rejected[0]!.reason.statusCode === 409
        );

        const savedFirst = fulfilled[0]!.value;
        createdReviewIds.push(new Types.ObjectId(savedFirst.id!));

        // 2. Concurrent unique review submissions for the same mechanic -> consistent summary
        const serviceId2 = new Types.ObjectId().toString();
        const serviceId3 = new Types.ObjectId().toString();
        const concurrentReviews = await Promise.all([
            summaryService.runTransactionalMutationWithRetry(
                txManager,
                async (tx) => {
                    const r = await reviewRepo.create(
                        MechanicReview.createNew({
                            mechanicId,
                            customerId: new Types.ObjectId().toString(),
                            serviceType: "scheduled",
                            serviceId: serviceId2,
                            rating: 4,
                        }),
                        tx
                    );
                    await summaryService.recalculateAndPersistSummary(
                        mechanicId,
                        tx
                    );
                    return r;
                }
            ),
            summaryService.runTransactionalMutationWithRetry(
                txManager,
                async (tx) => {
                    const r = await reviewRepo.create(
                        MechanicReview.createNew({
                            mechanicId,
                            customerId: new Types.ObjectId().toString(),
                            serviceType: "emergency",
                            serviceId: serviceId3,
                            rating: 3,
                        }),
                        tx
                    );
                    await summaryService.recalculateAndPersistSummary(
                        mechanicId,
                        tx
                    );
                    return r;
                }
            ),
        ]);
        for (const r of concurrentReviews) {
            createdReviewIds.push(new Types.ObjectId(r.id!));
        }

        const summaryAfterConcurrent = await summaryRepo.findByMechanicId(
            mechanicId
        );
        assert.ok(summaryAfterConcurrent);
        assert.equal(summaryAfterConcurrent.totalRatings, 3);
        assert.equal(summaryAfterConcurrent.ratingSum, 12);
        assert.equal(summaryAfterConcurrent.averageRating, 4);

        // 3. Unique report index prevents duplicate reports by same reporter
        const reporterId = new Types.ObjectId().toString();
        const report = await reportRepo.create(
            MechanicReviewReport.createNew({
                reviewId: savedFirst.id!,
                mechanicId,
                reporterId,
                reporterRole: "mechanic",
                reason: "spam",
            })
        );
        createdReportIds.push(new Types.ObjectId(report.id!));

        await assert.rejects(
            () =>
                reportRepo.create(
                    MechanicReviewReport.createNew({
                        reviewId: savedFirst.id!,
                        mechanicId,
                        reporterId,
                        reporterRole: "user",
                        reason: "other",
                    })
                ),
            (err: unknown) =>
                err instanceof ResourceConflictError && err.statusCode === 409
        );

        // 4. Transaction rollback test
        const rollbackServiceId = new Types.ObjectId().toString();
        await assert.rejects(() =>
            txManager.execute(async (tx) => {
                await reviewRepo.create(
                    MechanicReview.createNew({
                        mechanicId,
                        customerId: new Types.ObjectId().toString(),
                        serviceType: "scheduled",
                        serviceId: rollbackServiceId,
                        rating: 1,
                    }),
                    tx
                );
                throw new Error("Simulated failure triggering rollback");
            })
        );

        const rolledBackReview = await reviewRepo.findByServiceReference(
            "scheduled",
            rollbackServiceId
        );
        assert.equal(rolledBackReview, null);

        // 5. Phase 2 SubmitServiceReviewUseCase + EditServiceReviewUseCase concurrency & hide conflict
        const completedBookingId = new Types.ObjectId().toString();
        const useCaseCustomerId = new Types.ObjectId().toString();
        const useCaseMechanicId = new Types.ObjectId().toString();
        createdMechanicIds.push(new Types.ObjectId(useCaseMechanicId));

        const stubBookingRepo = {
            async findById(id: string) {
                if (id !== completedBookingId) return null;
                return Booking.create({
                    id: completedBookingId,
                    userId: useCaseCustomerId,
                    vehicleId: new Types.ObjectId().toString(),
                    mechanicId: useCaseMechanicId,
                    bookingType: "scheduled",
                    serviceType: "Tune Up",
                    serviceAddress: "Kochi",
                    scheduledDate: new Date(),
                    slot: "morning",
                    bookingAmount: 800,
                    status: "completed",
                    completedAt: new Date(),
                });
            },
        } as unknown as IBookingRepository;
        const emptyEmergencyRepo = {
            async findById() {
                return null;
            },
        } as unknown as IEmergencyRequestRepository;
        const emptyRepairRepo = {
            async findByEmergencyRequestId() {
                return null;
            },
        } as unknown as IEmergencyRepairRepository;

        const eligibilityService = new ReviewEligibilityService(
            stubBookingRepo,
            emptyEmergencyRepo,
            emptyRepairRepo,
            reviewRepo
        );
        const submitUseCase = new SubmitServiceReviewUseCase(
            eligibilityService,
            reviewRepo,
            summaryService,
            txManager
        );
        const editUseCase = new EditServiceReviewUseCase(
            reviewRepo,
            summaryService,
            txManager
        );

        const raceSubmit = await Promise.allSettled([
            submitUseCase.execute(useCaseCustomerId, {
                serviceType: "scheduled",
                serviceId: completedBookingId,
                rating: 5,
            }),
            submitUseCase.execute(useCaseCustomerId, {
                serviceType: "scheduled",
                serviceId: completedBookingId,
                rating: 4,
            }),
        ]);
        const raceOk = raceSubmit.filter((r) => r.status === "fulfilled");
        const raceFail = raceSubmit.filter((r) => r.status === "rejected");
        assert.equal(raceOk.length, 1);
        assert.equal(raceFail.length, 1);
        assert.ok(
            raceFail[0]!.reason instanceof ResourceConflictError &&
                raceFail[0]!.reason.statusCode === 409
        );

        const createdUseCaseReviewId = raceOk[0]!.value.review.id;
        createdReviewIds.push(new Types.ObjectId(createdUseCaseReviewId));

        // Edit before moderation + verify summary recalculation
        const editResult = await editUseCase.execute(
            useCaseCustomerId,
            createdUseCaseReviewId,
            { rating: 3, comment: "Updated" }
        );
        assert.equal(editResult.summary.averageRating, 3);

        // Concurrent edit & hide race on another eligible service review
        const raceService2Id = new Types.ObjectId().toString();
        const raceCust2Id = new Types.ObjectId().toString();
        const raceMech2Id = new Types.ObjectId().toString();
        createdMechanicIds.push(new Types.ObjectId(raceMech2Id));

        const stubBookingRepo2 = {
            async findById(id: string) {
                if (id !== raceService2Id) return null;
                return Booking.create({
                    id: raceService2Id,
                    userId: raceCust2Id,
                    vehicleId: new Types.ObjectId().toString(),
                    mechanicId: raceMech2Id,
                    bookingType: "scheduled",
                    serviceType: "AC Service",
                    serviceAddress: "Kochi",
                    scheduledDate: new Date(),
                    slot: "afternoon",
                    bookingAmount: 800,
                    status: "completed",
                    completedAt: new Date(),
                });
            },
        } as unknown as IBookingRepository;

        const submitForRace2 = new SubmitServiceReviewUseCase(
            new ReviewEligibilityService(
                stubBookingRepo2,
                emptyEmergencyRepo,
                emptyRepairRepo,
                reviewRepo
            ),
            reviewRepo,
            summaryService,
            txManager
        );
        const createdRace2 = await submitForRace2.execute(raceCust2Id, {
            serviceType: "scheduled",
            serviceId: raceService2Id,
            rating: 5,
            comment: "Initial comment",
        });
        createdReviewIds.push(new Types.ObjectId(createdRace2.review.id));

        const hideForRace2 = new HideMechanicReviewUseCase(
            reviewRepo,
            reportRepo,
            summaryService,
            txManager
        );
        const raceAdminId = new Types.ObjectId().toString();
        await Promise.allSettled([
            editUseCase.execute(raceCust2Id, createdRace2.review.id, {
                rating: 4,
                comment: "Edited concurrently",
            }),
            hideForRace2.execute(raceAdminId, createdRace2.review.id, {
                reason: "Concurrent edit vs hide check",
            }),
        ]);
        const finalRace2Review = await reviewRepo.findById(createdRace2.review.id);
        const finalRace2Summary = await summaryRepo.findByMechanicId(raceMech2Id);
        assert.ok(finalRace2Review);
        assert.equal(finalRace2Review.status, "hidden");
        // Since review is hidden at end state, published summary MUST exclude it completely (0 ratings)
        assert.equal(finalRace2Summary?.totalRatings ?? 0, 0);
        assert.equal(finalRace2Summary?.hasRatings ?? false, false);

        // 6. Phase 4 concurrent reports across role switches + atomic hide + restore
        const submitReportUseCase = new SubmitReviewReportUseCase(
            reviewRepo,
            reportRepo
        );
        const hideUseCase = new HideMechanicReviewUseCase(
            reviewRepo,
            reportRepo,
            summaryService,
            txManager
        );
        const restoreUseCase = new RestoreMechanicReviewUseCase(
            reviewRepo,
            summaryService,
            txManager
        );

        const roleSwitchReportRace = await Promise.allSettled([
            submitReportUseCase.execute(useCaseMechanicId, "mechanic", {
                reviewId: createdUseCaseReviewId,
                reason: "spam",
            }),
            submitReportUseCase.execute(useCaseMechanicId, "user", {
                reviewId: createdUseCaseReviewId,
                reason: "other",
                details: "Duplicate account attempt via role switch",
            }),
        ]);
        const repOk = roleSwitchReportRace.filter(
            (r) => r.status === "fulfilled"
        );
        assert.equal(repOk.length, 1);
        createdReportIds.push(new Types.ObjectId(repOk[0]!.value.reportId));

        const adminActorId = new Types.ObjectId().toString();
        const hideRace = await Promise.allSettled([
            hideUseCase.execute(adminActorId, createdUseCaseReviewId, {
                reason: "Hide race 1",
                associatedReportId: repOk[0]!.value.reportId,
            }),
            hideUseCase.execute(adminActorId, createdUseCaseReviewId, {
                reason: "Hide race 2",
            }),
        ]);
        assert.equal(
            hideRace.filter((r) => r.status === "fulfilled").length,
            1
        );

        const restoredLive = await restoreUseCase.execute(
            adminActorId,
            createdUseCaseReviewId,
            { reason: "Restored in replica test" }
        );
        assert.equal(restoredLive.status, "published");
        assert.equal(restoredLive.summary.averageRating, 3);
    } finally {
        await Promise.all([
            MechanicReviewReportModel.deleteMany({
                _id: { $in: createdReportIds },
            }).exec(),
            MechanicReviewModel.deleteMany({
                mechanicId: { $in: createdMechanicIds },
            }).exec(),
            MechanicRatingSummaryModel.deleteMany({
                mechanicId: { $in: createdMechanicIds },
            }).exec(),
        ]);
        await mongoose.disconnect();
    }
});

