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
import type { IAdminSubscriptionEntitlementService } from "../src/application/interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import { RatingSummaryService } from "../src/application/services/RatingSummaryService.js";
import { DiscoverAvailableMechanicsUseCase } from "../src/application/useCase/booking/DiscoverAvailableMechanicsUseCase.js";
import { DismissReviewReportUseCase } from "../src/application/useCase/review/admin/DismissReviewReportUseCase.js";
import { GetAdminReviewDetailsUseCase } from "../src/application/useCase/review/admin/GetAdminReviewDetailsUseCase.js";
import { GetAdminReviewReportsUseCase } from "../src/application/useCase/review/admin/GetAdminReviewReportsUseCase.js";
import { GetAdminReviewStatisticsUseCase } from "../src/application/useCase/review/admin/GetAdminReviewStatisticsUseCase.js";
import { GetAdminReviewsUseCase } from "../src/application/useCase/review/admin/GetAdminReviewsUseCase.js";
import { GetReviewModerationHistoryUseCase } from "../src/application/useCase/review/admin/GetReviewModerationHistoryUseCase.js";
import { HideMechanicReviewUseCase } from "../src/application/useCase/review/admin/HideMechanicReviewUseCase.js";
import { ResolveReviewReportUseCase } from "../src/application/useCase/review/admin/ResolveReviewReportUseCase.js";
import { RestoreMechanicReviewUseCase } from "../src/application/useCase/review/admin/RestoreMechanicReviewUseCase.js";
import { EditServiceReviewUseCase } from "../src/application/useCase/review/EditServiceReviewUseCase.js";
import { GetMechanicOwnReviewsUseCase } from "../src/application/useCase/review/GetMechanicOwnReviewsUseCase.js";
import { GetMechanicRatingDashboardUseCase } from "../src/application/useCase/review/GetMechanicRatingDashboardUseCase.js";
import { GetMyReviewReportsUseCase } from "../src/application/useCase/review/GetMyReviewReportsUseCase.js";
import { GetPublicMechanicReviewsUseCase } from "../src/application/useCase/review/GetPublicMechanicReviewsUseCase.js";
import { GetServiceReviewEligibilityUseCase } from "../src/application/useCase/review/GetServiceReviewEligibilityUseCase.js";
import { SubmitReviewReportUseCase } from "../src/application/useCase/review/SubmitReviewReportUseCase.js";
import { SubmitServiceReviewUseCase } from "../src/application/useCase/review/SubmitServiceReviewUseCase.js";
import { ReviewEligibilityService } from "../src/application/services/ReviewEligibilityService.js";
import type { IMechanicCategoryRepository } from "../src/domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IEmergencyRepairRepository } from "../src/domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicRatingSummaryRepository } from "../src/domain/repositories/IMechanicRatingSummaryRepository.js";
import type {
    AdminReviewReportsFilter,
    IMechanicReviewReportRepository,
    ReporterReviewReportsQuery,
} from "../src/domain/repositories/IMechanicReviewReportRepository.js";
import type {
    AdminReviewsQuery,
    AggregatedPublishedRatingStats,
    IMechanicReviewRepository,
    MechanicWrittenReviewPreview,
    PublishedMechanicReviewsQuery,
    ReviewServiceReference,
} from "../src/domain/repositories/IMechanicReviewRepository.js";
import type { IMechanicScheduleRepository } from "../src/domain/repositories/IMechanicScheduleRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { MechanicRatingSummary } from "../src/domain/User/entities/MechanicRatingSummary.js";
import { MechanicReview } from "../src/domain/User/entities/MechanicReview.js";
import { MechanicReviewReport } from "../src/domain/User/entities/MechanicReviewReport.js";
import {
    MechanicSchedule,
    type DailySchedule,
} from "../src/domain/User/entities/MechanicSchedule.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import {
    createEmptyRatingDistribution,
    type ReviewReportStatus,
    type ReviewServiceType,
    type ReviewStatus,
} from "../src/domain/User/Types/ReviewTypes.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { JwtTokenService } from "../src/infrastructure/services/JwtTokenService.js";
import {
    RedisReviewRateLimiter,
    type RedisReviewEvalClient,
} from "../src/infrastructure/services/RedisReviewRateLimiter.js";
import { AdminReviewController } from "../src/presentation/controllers/review/AdminReviewController.js";
import { CustomerReviewController } from "../src/presentation/controllers/review/CustomerReviewController.js";
import { MechanicReviewController } from "../src/presentation/controllers/review/MechanicReviewController.js";
import { ReviewReportController } from "../src/presentation/controllers/review/ReviewReportController.js";
import { adminEntitlementMiddleware } from "../src/presentation/middlewares/adminEntitlementMiddleware.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { createAdminReviewRouter } from "../src/presentation/routes/adminReviewRoutes.js";
import { createReviewRouter } from "../src/presentation/routes/reviewRoutes.js";
import { AppError } from "../src/shared/errors/AppError.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";
import { ResourceConflictError } from "../src/shared/errors/ResourceConflictError.js";

function oid(): string {
    const hex = "0123456789abcdef";
    let out = "";
    for (let i = 0; i < 24; i += 1) {
        out += hex[Math.floor(Math.random() * 16)];
    }
    return out;
}

function getFutureDateKey(daysAhead = 2): string {
    return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

const ALL_DAYS: DailySchedule[] = (
    ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const
).map((day) => ({ day, morning: true, afternoon: true }));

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
        experienceYears: 7,
        serviceOffered: ["General Service"],
        supportedVehicleTypes: ["car"],
        serviceModel: "both",
        serviceAddress: "Kochi",
        latitude: 9.9312,
        longitude: 76.2673,
        workshopName,
        workshopAddress: "Kaloor, Kochi",
        workshopLatitude: 9.9312,
        workshopLongitude: 76.2673,
        serviceRadiusKm: 25,
        specializations: [],
        documents: [],
        status: "approved",
    });
}

function createPhase4Harness(options?: {
    simulateTxFailureOnSummary?: boolean;
}) {
    const users = new Map<string, User>();
    const mechanicApps = new Map<string, MechanicApplication>();
    const schedules: MechanicSchedule[] = [];
    const vehicles = new Map<string, Vehicle>();
    const reviews = new Map<string, MechanicReview>();
    const summaries = new Map<string, MechanicRatingSummary>();
    const reports = new Map<string, MechanicReviewReport>();

    let upsertCount = 0;
    let recalcCount = 0;
    let adminEntitled = true;
    let txTail: Promise<void> = Promise.resolve();

    const txManager: ITransactionManager = {
        async execute<T>(op: (tx: ITransactionContext) => Promise<T>): Promise<T> {
            const previous = txTail;
            let release!: () => void;
            txTail = new Promise<void>((resolve) => {
                release = resolve;
            });
            await previous;

            const revSnap = new Map(
                Array.from(reviews.entries()).map(([k, v]) => [
                    k,
                    MechanicReview.create(v.toObject()),
                ])
            );
            const sumSnap = new Map(
                Array.from(summaries.entries()).map(([k, v]) => [
                    k,
                    MechanicRatingSummary.create(v.toObject()),
                ])
            );
            const repSnap = new Map(
                Array.from(reports.entries()).map(([k, v]) => [
                    k,
                    MechanicReviewReport.create(v.toObject()),
                ])
            );
            try {
                return await op({} as ITransactionContext);
            } catch (err) {
                reviews.clear();
                for (const [k, v] of revSnap) reviews.set(k, v);
                summaries.clear();
                for (const [k, v] of sumSnap) summaries.set(k, v);
                reports.clear();
                for (const [k, v] of repSnap) reports.set(k, v);
                throw err;
            } finally {
                release();
            }
        },
    };

    const userRepository = {
        async findById(userId: string) {
            return users.get(userId) ?? null;
        },
        async findByIds(userIds: string[]) {
            return userIds
                .map((id) => users.get(id))
                .filter((u): u is User => Boolean(u));
        },
        async findIdsByNameSearch(term: string) {
            const q = term.trim().toLowerCase();
            return Array.from(users.values())
                .filter((u) => u.fullName.toLowerCase().includes(q))
                .map((u) => u.userId!)
                .filter(Boolean);
        },
    } as unknown as IUserRepository;

    const mechanicApplicationRepository = {
        async findByUserId(userId: string) {
            return mechanicApps.get(userId) ?? null;
        },
        async findByUserIds(userIds: string[]) {
            return userIds
                .map((id) => mechanicApps.get(id))
                .filter((a): a is MechanicApplication => Boolean(a));
        },
        async findByStatus(status: string) {
            return Array.from(mechanicApps.values()).filter(
                (a) => a.status === status
            );
        },
    } as unknown as IMechanicApplicationRepository;

    const scheduleRepository = {
        async findActiveByMechanicIds(mechanicIds: string[]) {
            const set = new Set(mechanicIds);
            return schedules.filter((s) => s.isActive && set.has(s.mechanicId));
        },
    } as unknown as IMechanicScheduleRepository;

    const vehicleRepository = {
        async findById(id: string) {
            return vehicles.get(id) ?? null;
        },
    } as unknown as IVehicleRepository;

    const bookingRepository = {
        async findById() {
            return null;
        },
        async expireStaleReservations() {
            return 0;
        },
        async findConflictingMechanicIds() {
            return new Set<string>();
        },
    } as unknown as IBookingRepository;

    const emergencyRequestRepository = {
        async findById() {
            return null;
        },
    } as unknown as IEmergencyRequestRepository;

    const emergencyRepairRepository = {
        async findByEmergencyRequestId() {
            return null;
        },
    } as unknown as IEmergencyRepairRepository;

    const categoryRepository = {
        async findAll() {
            return [];
        },
    } as unknown as IMechanicCategoryRepository;

    const mechanicReviewRepository: IMechanicReviewRepository = {
        async create(review: MechanicReview) {
            for (const existing of reviews.values()) {
                if (
                    existing.serviceType === review.serviceType &&
                    existing.serviceId === review.serviceId
                ) {
                    throw new ResourceConflictError(
                        "Duplicate review",
                        "DUPLICATE_SERVICE_REVIEW"
                    );
                }
            }
            const id = review.id ?? oid();
            const stored = MechanicReview.create({ ...review.toObject(), id });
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
                .filter((r): r is MechanicReview => Boolean(r))
                .map((r) => MechanicReview.create(r.toObject()));
        },
        async findByServiceReference(
            serviceType: ReviewServiceType,
            serviceId: string
        ) {
            for (const r of reviews.values()) {
                if (r.serviceType === serviceType && r.serviceId === serviceId) {
                    return MechanicReview.create(r.toObject());
                }
            }
            return null;
        },
        async findPublishedByMechanicPaginated(
            query: PublishedMechanicReviewsQuery
        ) {
            let items = Array.from(reviews.values()).filter(
                (r) =>
                    r.mechanicId === query.mechanicId &&
                    r.status === "published"
            );
            if (query.rating !== undefined) {
                items = items.filter((r) => r.rating === query.rating);
            }
            if (query.serviceType !== undefined) {
                items = items.filter((r) => r.serviceType === query.serviceType);
            }
            if (query.writtenOnly === true) {
                items = items.filter(
                    (r) =>
                        typeof r.comment === "string" &&
                        r.comment.trim().length > 0
                );
            }
            items.sort((a, b) => {
                const td =
                    (b.createdAt?.getTime() ?? 0) -
                    (a.createdAt?.getTime() ?? 0);
                if (query.sortBy === "highest") {
                    return b.rating !== a.rating ? b.rating - a.rating : td;
                }
                if (query.sortBy === "lowest") {
                    return a.rating !== b.rating ? a.rating - b.rating : td;
                }
                return td !== 0
                    ? td
                    : (b.id ?? "").localeCompare(a.id ?? "");
            });
            const total = items.length;
            const start = (query.page - 1) * query.limit;
            return { reviews: items.slice(start, start + query.limit), total };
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
        async findLatestPublishedWrittenPreviewsByMechanicIds(
            mechanicIds: readonly string[]
        ) {
            const set = new Set(mechanicIds);
            const map = new Map<string, MechanicWrittenReviewPreview>();
            const candidates = Array.from(reviews.values())
                .filter(
                    (r) =>
                        set.has(r.mechanicId) &&
                        r.status === "published" &&
                        typeof r.comment === "string" &&
                        r.comment.trim().length > 0
                )
                .sort(
                    (a, b) =>
                        (b.createdAt?.getTime() ?? 0) -
                        (a.createdAt?.getTime() ?? 0)
                );
            for (const r of candidates) {
                if (!map.has(r.mechanicId)) {
                    map.set(r.mechanicId, {
                        id: r.id!,
                        mechanicId: r.mechanicId,
                        customerId: r.customerId,
                        serviceType: r.serviceType,
                        rating: r.rating,
                        comment: r.comment!,
                        createdAt: r.createdAt!,
                    });
                }
            }
            return map;
        },
        async updateContent(review: MechanicReview) {
            const current = review.id ? reviews.get(review.id) : undefined;
            if (!current || current.status !== "published") {
                return null;
            }
            const next = MechanicReview.create(review.toObject());
            reviews.set(review.id!, next);
            return next;
        },
        async updateModerationStatus(
            review: MechanicReview,
            expectedPreviousStatus: ReviewStatus
        ) {
            const current = review.id ? reviews.get(review.id) : undefined;
            if (!current || current.status !== expectedPreviousStatus) {
                return null;
            }
            const next = MechanicReview.create(review.toObject());
            reviews.set(review.id!, next);
            return next;
        },
        async aggregatePublishedStatsByMechanic(
            mechanicId: string
        ): Promise<AggregatedPublishedRatingStats> {
            recalcCount += 1;
            const dist = createEmptyRatingDistribution();
            let totalRatings = 0;
            let ratingSum = 0;
            let lastReviewAt: Date | undefined;

            for (const r of reviews.values()) {
                if (r.mechanicId === mechanicId && r.status === "published") {
                    dist[r.rating] += 1;
                    totalRatings += 1;
                    ratingSum += r.rating;
                    if (
                        r.createdAt &&
                        (!lastReviewAt ||
                            r.createdAt.getTime() > lastReviewAt.getTime())
                    ) {
                        lastReviewAt = r.createdAt;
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
        async countPublishedWrittenByMechanic(mechanicId: string) {
            return Array.from(reviews.values()).filter(
                (r) =>
                    r.mechanicId === mechanicId &&
                    r.status === "published" &&
                    typeof r.comment === "string" &&
                    r.comment.trim().length > 0
            ).length;
        },
        async findForAdmin(query: AdminReviewsQuery) {
            let items = Array.from(reviews.values());
            if (query.status && query.status !== "all") {
                items = items.filter((r) => r.status === query.status);
            }
            if (query.serviceType && query.serviceType !== "all") {
                items = items.filter((r) => r.serviceType === query.serviceType);
            }
            if (query.mechanicId) {
                items = items.filter((r) => r.mechanicId === query.mechanicId);
            }
            if (query.customerId) {
                items = items.filter((r) => r.customerId === query.customerId);
            }
            if (query.matchedUserIds) {
                const matchSet = new Set(query.matchedUserIds);
                items = items.filter(
                    (r) =>
                        matchSet.has(r.mechanicId) || matchSet.has(r.customerId)
                );
            }
            if (query.rating !== undefined) {
                items = items.filter((r) => r.rating === query.rating);
            }
            if (query.hasOpenReports === true) {
                const openSet = new Set(query.openReportReviewIds ?? []);
                items = items.filter((r) => openSet.has(r.id!));
            } else if (query.hasOpenReports === false) {
                const openSet = new Set(query.openReportReviewIds ?? []);
                items = items.filter((r) => !openSet.has(r.id!));
            }
            if (query.fromDate || query.toDate) {
                items = items.filter((r) => {
                    const t = r.createdAt?.getTime() ?? 0;
                    if (query.fromDate && t < query.fromDate.getTime()) return false;
                    if (query.toDate && t >= query.toDate.getTime()) return false;
                    return true;
                });
            }
            items.sort((a, b) => {
                const td =
                    (b.createdAt?.getTime() ?? 0) -
                    (a.createdAt?.getTime() ?? 0);
                if (query.sortBy === "oldest") return -td;
                if (query.sortBy === "highest_rating") {
                    return b.rating !== a.rating ? b.rating - a.rating : td;
                }
                if (query.sortBy === "lowest_rating") {
                    return a.rating !== b.rating ? a.rating - b.rating : td;
                }
                return td;
            });
            const total = items.length;
            const start = (query.page - 1) * query.limit;
            return { reviews: items.slice(start, start + query.limit), total };
        },
        async countByStatus() {
            const published = Array.from(reviews.values()).filter(
                (r) => r.status === "published"
            ).length;
            const hidden = Array.from(reviews.values()).filter(
                (r) => r.status === "hidden"
            ).length;
            return { total: published + hidden, published, hidden };
        },
    };

    const mechanicRatingSummaryRepository: IMechanicRatingSummaryRepository = {
        async findByMechanicId(mechanicId: string) {
            return summaries.get(mechanicId) ?? null;
        },
        async findByMechanicIds(mechanicIds: readonly string[]) {
            const map = new Map<string, MechanicRatingSummary>();
            for (const id of mechanicIds) {
                const found = summaries.get(id);
                if (found) map.set(id, found);
            }
            return map;
        },
        async upsertSummary(summary: MechanicRatingSummary) {
            if (options?.simulateTxFailureOnSummary) {
                throw new Error("Simulated summary failure");
            }
            upsertCount += 1;
            const saved = MechanicRatingSummary.create({
                ...summary.toObject(),
                id: summary.id ?? oid(),
            });
            summaries.set(summary.mechanicId, saved);
            return saved;
        },
    };

    const mechanicReviewReportRepository: IMechanicReviewReportRepository = {
        async create(report: MechanicReviewReport) {
            for (const existing of reports.values()) {
                if (
                    existing.reviewId === report.reviewId &&
                    existing.reporterId === report.reporterId
                ) {
                    throw new ResourceConflictError(
                        "You have already reported this review",
                        "DUPLICATE_REVIEW_REPORT"
                    );
                }
            }
            const id = report.id ?? oid();
            const saved = MechanicReviewReport.create({
                ...report.toObject(),
                id,
            });
            reports.set(id, saved);
            return saved;
        },
        async findById(reportId: string) {
            const found = reports.get(reportId);
            return found ? MechanicReviewReport.create(found.toObject()) : null;
        },
        async findByReviewAndReporter(reviewId: string, reporterId: string) {
            for (const rep of reports.values()) {
                if (rep.reviewId === reviewId && rep.reporterId === reporterId) {
                    return MechanicReviewReport.create(rep.toObject());
                }
            }
            return null;
        },
        async findByReviewId(reviewId: string) {
            return Array.from(reports.values()).filter(
                (r) => r.reviewId === reviewId
            );
        },
        async findByReviewIds(reviewIds: readonly string[]) {
            const set = new Set(reviewIds);
            return Array.from(reports.values()).filter((r) =>
                set.has(r.reviewId)
            );
        },
        async findReportedReviewIdsByReporter(
            reviewIds: readonly string[],
            reporterId: string
        ) {
            const set = new Set(reviewIds);
            return new Set(
                Array.from(reports.values())
                    .filter(
                        (r) =>
                            set.has(r.reviewId) && r.reporterId === reporterId
                    )
                    .map((r) => r.reviewId)
            );
        },
        async findByReporterIdPaginated(
            reporterId: string,
            query: ReporterReviewReportsQuery
        ) {
            let items = Array.from(reports.values()).filter(
                (r) => r.reporterId === reporterId
            );
            if (query.status && query.status !== "all") {
                items = items.filter((r) => r.status === query.status);
            }
            const total = items.length;
            const start = (query.page - 1) * query.limit;
            return { reports: items.slice(start, start + query.limit), total };
        },
        async countByReporterId(reporterId: string) {
            const owned = Array.from(reports.values()).filter(
                (r) => r.reporterId === reporterId
            );
            return {
                total: owned.length,
                open: owned.filter((r) => r.status === "open").length,
            };
        },
        async findDistinctReviewIdsWithOpenReports() {
            return Array.from(
                new Set(
                    Array.from(reports.values())
                        .filter((r) => r.status === "open")
                        .map((r) => r.reviewId)
                )
            );
        },
        async countOpenReportsByReviewIds(reviewIds: readonly string[]) {
            const map = new Map<string, number>();
            const set = new Set(reviewIds);
            for (const r of reports.values()) {
                if (set.has(r.reviewId) && r.status === "open") {
                    map.set(r.reviewId, (map.get(r.reviewId) ?? 0) + 1);
                }
            }
            return map;
        },
        async findForAdmin(filter: AdminReviewReportsFilter) {
            let items = Array.from(reports.values());
            if (filter.status && filter.status !== "all") {
                items = items.filter((r) => r.status === filter.status);
            }
            if (filter.reason && filter.reason !== "all") {
                items = items.filter((r) => r.reason === filter.reason);
            }
            if (filter.reporterRole && filter.reporterRole !== "all") {
                items = items.filter(
                    (r) => r.reporterRole === filter.reporterRole
                );
            }
            if (filter.reviewId) {
                items = items.filter((r) => r.reviewId === filter.reviewId);
            }
            if (filter.mechanicId) {
                items = items.filter((r) => r.mechanicId === filter.mechanicId);
            }
            const total = items.length;
            const start = (filter.page - 1) * filter.limit;
            return { reports: items.slice(start, start + filter.limit), total };
        },
        async updateResolution(
            report: MechanicReviewReport,
            expectedStatus?: ReviewReportStatus
        ) {
            const current = report.id ? reports.get(report.id) : undefined;
            if (
                !current ||
                (expectedStatus !== undefined &&
                    current.status !== expectedStatus)
            ) {
                return null;
            }
            const saved = MechanicReviewReport.create(report.toObject());
            reports.set(report.id!, saved);
            return saved;
        },
        async resolveOpenReportsForReview() {
            return 0;
        },
        async countByStatus() {
            const all = Array.from(reports.values());
            return {
                open: all.filter((r) => r.status === "open").length,
                dismissed: all.filter((r) => r.status === "dismissed").length,
                actionTaken: all.filter((r) => r.status === "action_taken")
                    .length,
            };
        },
    };

    const ratingSummaryService = new RatingSummaryService(
        mechanicReviewRepository,
        mechanicRatingSummaryRepository
    );
    const eligibilityService = new ReviewEligibilityService(
        bookingRepository,
        emergencyRequestRepository,
        emergencyRepairRepository,
        mechanicReviewRepository
    );

    const customerController = new CustomerReviewController(
        new SubmitServiceReviewUseCase(
            eligibilityService,
            mechanicReviewRepository,
            ratingSummaryService,
            txManager
        ),
        new GetServiceReviewEligibilityUseCase(
            eligibilityService,
            userRepository,
            mechanicApplicationRepository
        ),
        new EditServiceReviewUseCase(
            mechanicReviewRepository,
            ratingSummaryService,
            txManager
        ),
        new GetPublicMechanicReviewsUseCase(
            userRepository,
            mechanicApplicationRepository,
            mechanicReviewRepository,
            ratingSummaryService
        )
    );

    const getMechanicDashboard = new GetMechanicRatingDashboardUseCase(
        userRepository,
        mechanicApplicationRepository,
        mechanicReviewRepository,
        mechanicReviewReportRepository,
        ratingSummaryService
    );
    const getMechanicOwnReviews = new GetMechanicOwnReviewsUseCase(
        userRepository,
        mechanicApplicationRepository,
        mechanicReviewRepository,
        ratingSummaryService
    );
    const mechanicController = new MechanicReviewController(
        getMechanicDashboard,
        getMechanicOwnReviews
    );

    const submitReport = new SubmitReviewReportUseCase(
        mechanicReviewRepository,
        mechanicReviewReportRepository
    );
    const getMyReports = new GetMyReviewReportsUseCase(
        mechanicReviewReportRepository
    );
    const reportController = new ReviewReportController(
        submitReport,
        getMyReports
    );

    const getAdminStats = new GetAdminReviewStatisticsUseCase(
        mechanicReviewRepository,
        mechanicReviewReportRepository
    );
    const getAdminReviews = new GetAdminReviewsUseCase(
        mechanicReviewRepository,
        mechanicReviewReportRepository,
        userRepository,
        mechanicApplicationRepository
    );
    const getAdminDetails = new GetAdminReviewDetailsUseCase(
        mechanicReviewRepository,
        mechanicReviewReportRepository,
        userRepository,
        mechanicApplicationRepository
    );
    const getAdminReports = new GetAdminReviewReportsUseCase(
        mechanicReviewReportRepository,
        mechanicReviewRepository,
        userRepository
    );
    const dismissReport = new DismissReviewReportUseCase(
        mechanicReviewReportRepository,
        ratingSummaryService,
        txManager
    );
    const resolveReport = new ResolveReviewReportUseCase(
        mechanicReviewReportRepository,
        mechanicReviewRepository,
        ratingSummaryService,
        txManager
    );
    const hideReview = new HideMechanicReviewUseCase(
        mechanicReviewRepository,
        mechanicReviewReportRepository,
        ratingSummaryService,
        txManager
    );
    const restoreReview = new RestoreMechanicReviewUseCase(
        mechanicReviewRepository,
        ratingSummaryService,
        txManager
    );
    const getModerationHistory = new GetReviewModerationHistoryUseCase(
        mechanicReviewRepository,
        userRepository
    );

    const adminController = new AdminReviewController(
        getAdminStats,
        getAdminReviews,
        getAdminDetails,
        getAdminReports,
        dismissReport,
        resolveReport,
        hideReview,
        restoreReview,
        getModerationHistory
    );

    const discoveryUseCase = new DiscoverAvailableMechanicsUseCase(
        userRepository,
        vehicleRepository,
        mechanicApplicationRepository,
        scheduleRepository,
        bookingRepository,
        categoryRepository,
        mechanicRatingSummaryRepository,
        mechanicReviewRepository,
        ratingSummaryService
    );

    return {
        users,
        mechanicApps,
        schedules,
        vehicles,
        reviews,
        summaries,
        reports,
        userRepository,
        getMechanicDashboard,
        getMechanicOwnReviews,
        submitReport,
        getMyReports,
        getAdminStats,
        getAdminReviews,
        getAdminDetails,
        getAdminReports,
        dismissReport,
        resolveReport,
        hideReview,
        restoreReview,
        getModerationHistory,
        discoveryUseCase,
        customerController,
        mechanicController,
        reportController,
        adminController,
        setAdminEntitled: (val: boolean) => {
            adminEntitled = val;
        },
        getAdminEntitled: () => adminEntitled,
        getCounts: () => ({ upsertCount, recalcCount }),
        resetCounts: () => {
            upsertCount = 0;
            recalcCount = 0;
        },
    };
}

test("Mechanic Dashboard & Own Reviews: scoped identity, filters, unrated state, privacy & hidden exclusions", async () => {
    const h = createPhase4Harness();
    const mechanicId = oid();
    const unratedMechId = oid();
    const otherMechId = oid();
    const c1 = oid();
    const c2 = oid();

    h.users.set(mechanicId, makeUser(mechanicId, "Ravi Mech", "mechanic"));
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));
    h.users.set(
        unratedMechId,
        makeUser(unratedMechId, "New Mech", "mechanic")
    );
    h.mechanicApps.set(unratedMechId, makeApprovedMechanicApp(unratedMechId));
    h.users.set(c1, makeUser(c1, "Anu Nair", "user"));
    h.users.set(c2, makeUser(c2, "Rahul", "user"));

    // Seed published written, rating-only, and hidden reviews
    const rWritten = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 5,
        comment: "Clean diagnostic",
        feedbackTags: ["on_time"],
        status: "published",
        moderationHistory: [],
        createdAt: new Date("2026-12-16T10:00:00Z"),
    });
    const rRatingOnly = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c2,
        serviceType: "emergency",
        serviceId: oid(),
        rating: 4,
        feedbackTags: [],
        status: "published",
        moderationHistory: [],
        createdAt: new Date("2026-12-17T10:00:00Z"),
    });
    const rHidden = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId: c1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 1,
        comment: "Hidden profanity",
        feedbackTags: [],
        status: "hidden",
        moderationReason: "Abuse",
        moderatedBy: oid(),
        moderatedAt: new Date(),
        moderationHistory: [],
        createdAt: new Date("2026-12-17T12:00:00Z"),
    });
    const rOtherMech = MechanicReview.create({
        id: oid(),
        mechanicId: otherMechId,
        customerId: c1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 5,
        comment: "Other mechanic",
        feedbackTags: [],
        status: "published",
        moderationHistory: [],
        createdAt: new Date(),
    });
    for (const r of [rWritten, rRatingOnly, rHidden, rOtherMech]) {
        h.reviews.set(r.id!, r);
    }
    h.summaries.set(
        mechanicId,
        MechanicRatingSummary.fromDistribution({
            mechanicId,
            ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
        })
    );

    // Report submitted BY mechanic AND report submitted BY customer (must NOT appear in mechanic's count!)
    h.reports.set(
        "rep-mech",
        MechanicReviewReport.create({
            id: oid(),
            reviewId: rWritten.id!,
            mechanicId,
            reporterId: mechanicId,
            reporterRole: "mechanic",
            reason: "spam",
            status: "open",
        })
    );
    h.reports.set(
        "rep-cust",
        MechanicReviewReport.create({
            id: oid(),
            reviewId: rRatingOnly.id!,
            mechanicId,
            reporterId: c1,
            reporterRole: "user",
            reason: "other",
            details: "Other user report",
            status: "open",
        })
    );

    const dash = await h.getMechanicDashboard.execute(mechanicId);
    assert.equal(dash.averageRating, 4.5);
    assert.equal(dash.totalRatings, 2);
    assert.equal(dash.hasRatings, true);
    assert.equal(dash.totalPublishedWrittenReviews, 1);
    assert.equal(dash.submittedReportsCount, 1); // Only mechanic's own report!
    assert.equal(dash.openReportsCount, 1);
    assert.equal(dash.recentReviews.length, 2); // hidden excluded

    // Own reviews with writtenOnly filter keeps overall summary unfiltered
    const ownWritten = await h.getMechanicOwnReviews.execute(mechanicId, {
        writtenOnly: true,
        serviceType: "scheduled",
    });
    assert.equal(ownWritten.reviews.length, 1);
    assert.equal(ownWritten.reviews[0]?.id, rWritten.id);
    assert.equal(ownWritten.reviews[0]?.reviewerDisplayName, "Anu N.");
    assert.equal(ownWritten.pagination.total, 1);
    assert.equal(ownWritten.summary.totalRatings, 2);

    // Unrated mechanic dashboard returns null/empty without creating summary doc
    const emptyDash = await h.getMechanicDashboard.execute(unratedMechId);
    assert.equal(emptyDash.averageRating, null);
    assert.equal(emptyDash.totalRatings, 0);
    assert.equal(emptyDash.hasRatings, false);
    assert.deepEqual(emptyDash.recentReviews, []);
    assert.equal(h.summaries.has(unratedMechId), false);
});

test("Review Reporting & Rate Limiter: ownership, role-switch uniqueness, Other details, hidden block & privacy", async () => {
    const h = createPhase4Harness();
    const customerAuthor = oid();
    const otherCustomer = oid();
    const mechanicId = oid();
    const unrelatedMechanicId = oid();

    const pubReview = MechanicReview.createNew({
        mechanicId,
        customerId: customerAuthor,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 2,
        comment: "Rude note",
    });
    const savedPub = MechanicReview.create({ ...pubReview.toObject(), id: oid() });
    h.reviews.set(savedPub.id!, savedPub);

    const hiddenReview = MechanicReview.create({
        ...MechanicReview.createNew({
            mechanicId,
            customerId: otherCustomer,
            serviceType: "emergency",
            serviceId: oid(),
            rating: 1,
        }).toObject(),
        id: oid(),
    }).hideByAdmin(oid(), "Spam");
    h.reviews.set(hiddenReview.id!, hiddenReview);

    // Customer cannot report own review
    await assert.rejects(
        () =>
            h.submitReport.execute(customerAuthor, "user", {
                reviewId: savedPub.id!,
                reason: "spam",
            }),
        ForbiddenError
    );

    // Unrelated mechanic cannot report another mechanic's review
    await assert.rejects(
        () =>
            h.submitReport.execute(unrelatedMechanicId, "mechanic", {
                reviewId: savedPub.id!,
                reason: "abusive_language",
            }),
        ForbiddenError
    );

    // Hidden review cannot receive new reports
    await assert.rejects(
        () =>
            h.submitReport.execute(mechanicId, "mechanic", {
                reviewId: hiddenReview.id!,
                reason: "spam",
            }),
        BadRequest
    );

    // 'other' reason requires meaningful details
    await assert.rejects(
        () =>
            h.submitReport.execute(otherCustomer, "user", {
                reviewId: savedPub.id!,
                reason: "other",
                details: "hi",
            }),
        BadRequest
    );

    // Valid customer report + valid mechanic report
    const rep1 = await h.submitReport.execute(otherCustomer, "user", {
        reviewId: savedPub.id!,
        reason: "other",
        details: "Phone number shared inside comment",
    });
    assert.equal(rep1.status, "open");

    const rep2 = await h.submitReport.execute(mechanicId, "mechanic", {
        reviewId: savedPub.id!,
        reason: "abusive_language",
    });
    assert.equal(rep2.status, "open");

    // Switching role with SAME account (mechanic -> user) cannot bypass duplicate 409!
    await assert.rejects(
        () =>
            h.submitReport.execute(mechanicId, "user", {
                reviewId: savedPub.id!,
                reason: "spam",
            }),
        (err: unknown) =>
            err instanceof ResourceConflictError &&
            err.statusCode === 409 &&
            err.code === "DUPLICATE_REVIEW_REPORT"
    );

    // Reporting must NOT hide review or change rating stats
    assert.equal(h.reviews.get(savedPub.id!)?.status, "published");

    // My reports only exposes own account reports (no internal resolutionNote / other reporters)
    const myReports = await h.getMyReports.execute(otherCustomer, {
        status: "open",
    });
    assert.equal(myReports.reports.length, 1);
    assert.equal(myReports.reports[0]?.reportId, rep1.reportId);

    // Dedicated report rate limiter quota key (`review:report-rl:...`)
    let hits = 0;
    const rlClient: RedisReviewEvalClient = {
        isReady: true,
        async eval() {
            hits += 1;
            return hits <= 1 ? [1, hits] : [0, 1];
        },
    };
    const limiter = new RedisReviewRateLimiter(
        rlClient,
        undefined,
        20,
        3600,
        1,
        3600
    );
    await limiter.consumeReportAttempt(otherCustomer);
    await assert.rejects(
        () => limiter.consumeReportAttempt(otherCustomer),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === 429 &&
            err.code === "REVIEW_REPORT_RATE_LIMITED"
    );
});

test("Admin Moderation, Report Resolution, Audit History, Rollback & Discovery Consistency", async () => {
    const h = createPhase4Harness();
    const adminId = oid();
    const mechId = oid();
    const cust1 = oid();
    const cust2 = oid();
    const bookingCust = oid();
    const vehicleId = oid();

    h.users.set(adminId, makeUser(adminId, "Portal Admin", "admin"));
    h.users.set(mechId, makeUser(mechId, "Arjun Motors", "mechanic"));
    h.users.set(cust1, makeUser(cust1, "Anu Customer", "user"));
    h.users.set(cust2, makeUser(cust2, "Rahul Kumar", "user"));
    h.users.set(bookingCust, makeUser(bookingCust, "Viewer User", "user"));
    h.mechanicApps.set(mechId, makeApprovedMechanicApp(mechId, "Arjun Motors"));
    h.schedules.push(
        new MechanicSchedule(
            mechId,
            ALL_DAYS,
            "09:00",
            "13:00",
            "14:00",
            "18:00",
            true,
            oid()
        )
    );
    h.vehicles.set(
        vehicleId,
        new Vehicle(
            bookingCust,
            "KL07XY9999",
            "car",
            "Hyundai",
            "i20",
            2023,
            "petrol",
            "Blue",
            undefined,
            undefined,
            undefined,
            vehicleId
        )
    );

    const createdAt1 = new Date("2026-12-01T10:00:00Z");
    const rev1 = MechanicReview.create({
        id: oid(),
        mechanicId: mechId,
        customerId: cust1,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 5,
        comment: "Great fix and clean workshop",
        feedbackTags: ["on_time"],
        status: "published",
        moderationHistory: [],
        createdAt: createdAt1,
    });
    const rev2 = MechanicReview.create({
        id: oid(),
        mechanicId: mechId,
        customerId: cust2,
        serviceType: "emergency",
        serviceId: oid(),
        rating: 1,
        comment: "Spam links here",
        feedbackTags: ["poor_service_quality"],
        status: "published",
        moderationHistory: [],
        createdAt: new Date("2026-12-17T10:00:00Z"),
    });
    h.reviews.set(rev1.id!, rev1);
    h.reviews.set(rev2.id!, rev2);
    h.summaries.set(
        mechId,
        MechanicRatingSummary.fromDistribution({
            mechanicId: mechId,
            ratingDistribution: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 1 },
        })
    );

    // Seed 2 reports on rev2 and 1 report on rev1
    const repOnRev2A = await h.submitReport.execute(mechId, "mechanic", {
        reviewId: rev2.id!,
        reason: "spam",
    });
    const repOnRev2B = await h.submitReport.execute(cust1, "user", {
        reviewId: rev2.id!,
        reason: "misleading_content",
    });
    const repOnRev1 = await h.submitReport.execute(mechId, "mechanic", {
        reviewId: rev1.id!,
        reason: "irrelevant_content",
    });

    // 1. Dismiss report on rev1 -> review remains published, summary untouched
    h.resetCounts();
    const dismissed = await h.dismissReport.execute(adminId, repOnRev1.reportId, {
        reason: "Valid customer feedback",
    });
    assert.equal(dismissed.status, "dismissed");
    assert.equal(h.reviews.get(rev1.id!)?.status, "published");
    assert.equal(h.getCounts().recalcCount, 0);

    // Already resolved report rejected (409)
    await assert.rejects(
        () =>
            h.dismissReport.execute(adminId, repOnRev1.reportId, {
                reason: "Retry",
            }),
        (err: unknown) => err instanceof ResourceConflictError && err.statusCode === 409
    );

    // Report mismatch on hideReview rejected
    await assert.rejects(
        () =>
            h.hideReview.execute(adminId, rev1.id!, {
                reason: "Mismatch test",
                associatedReportId: repOnRev2A.reportId,
            }),
        BadRequest
    );

    // Resolve on published review rejected with 400 REVIEW_NOT_HIDDEN
    await assert.rejects(
        () =>
            h.resolveReport.execute(adminId, repOnRev2B.reportId, {
                reason: "Cannot action_taken before hiding",
            }),
        (err: unknown) => err instanceof BadRequest && err.code === "REVIEW_NOT_HIDDEN"
    );

    // 2. Hide rev2 WITH associatedReportId = repOnRev2A -> resolves A, leaves B open, removes 1★ spam from summary & preview!
    const hideResult = await h.hideReview.execute(adminId, rev2.id!, {
        reason: "Verified spam link policy violation",
        associatedReportId: repOnRev2A.reportId,
    });
    assert.equal(hideResult.status, "hidden");
    assert.equal(hideResult.associatedReportStatus, "action_taken");
    assert.equal(hideResult.summary.averageRating, 5);
    assert.equal(hideResult.summary.totalRatings, 1);
    assert.equal(h.reports.get(repOnRev2A.reportId)?.status, "action_taken");
    assert.equal(h.reports.get(repOnRev2B.reportId)?.status, "open"); // Unrelated report remains open!

    // Original content untouched
    const hiddenStored = h.reviews.get(rev2.id!)!;
    assert.equal(hiddenStored.rating, 1);
    assert.equal(hiddenStored.comment, "Spam links here");

    // 3. Discovery immediately reflects hidden exclusion (summary 5.0/1, preview switches to rev1!)
    const discWhileHidden = await h.discoveryUseCase.execute(bookingCust, {
        scheduledDate: getFutureDateKey(2),
        slot: "morning",
        vehicleId,
        serviceType: "General Service",
        latitude: 9.9312,
        longitude: 76.2673,
        sortBy: "recommended",
    });
    assert.equal(discWhileHidden.mechanics[0]?.ratingSummary.averageRating, 5);
    assert.equal(discWhileHidden.mechanics[0]?.ratingSummary.totalRatings, 1);
    assert.equal(discWhileHidden.mechanics[0]?.recentReview?.id, rev1.id);

    // 4. Resolve remaining open report repOnRev2B against already-hidden review -> no duplicate moderationHistory, no recalc!
    h.resetCounts();
    const resolvedB = await h.resolveReport.execute(adminId, repOnRev2B.reportId, {
        reason: "Covered by prior moderation hide action",
    });
    assert.equal(resolvedB.status, "action_taken");
    assert.equal(h.reviews.get(rev2.id!)?.moderationHistory.length, 1);
    assert.equal(h.getCounts().recalcCount, 0);

    // 5. Concurrent hide operations -> only 1 succeeds
    const concurrentHide = await Promise.allSettled([
        h.hideReview.execute(adminId, rev1.id!, { reason: "Concurrent A" }),
        h.hideReview.execute(adminId, rev1.id!, { reason: "Concurrent B" }),
    ]);
    assert.equal(
        concurrentHide.filter((r) => r.status === "fulfilled").length,
        1
    );
    assert.equal(
        concurrentHide.filter((r) => r.status === "rejected").length,
        1
    );
    // All published reviews hidden -> unrated state (`averageRating: null`, `hasRatings: false`)
    assert.equal(h.summaries.get(mechId)?.hasRatings, false);
    assert.equal(h.summaries.get(mechId)?.totalRatings, 0);

    // 6. Restore rev1 -> contributes again, history appended, createdAt preserved, resolved report stays dismissed!
    const restored1 = await h.restoreReview.execute(adminId, rev1.id!, {
        reason: "Verified false alarm",
    });
    assert.equal(restored1.status, "published");
    assert.equal(restored1.summary.averageRating, 5);
    assert.equal(restored1.summary.totalRatings, 1);
    assert.equal(
        h.reviews.get(rev1.id!)?.createdAt?.getTime(),
        createdAt1.getTime()
    );
    assert.equal(h.reports.get(repOnRev1.reportId)?.status, "dismissed");

    // Moderation history retains full append-only chain (hide + restore)
    const history = await h.getModerationHistory.execute(adminId, rev1.id!, {
        page: 1,
        limit: 10,
    });
    assert.equal(history.pagination.total, 2);
    assert.equal(history.history[0]?.action, "restored");
    assert.equal(history.history[1]?.action, "hidden");
    assert.equal(history.history[0]?.moderatedByName, "Portal Admin");

    // Admin statistics & filtered review list + details
    const stats = await h.getAdminStats.execute(adminId);
    assert.equal(stats.totalReviews, 2);
    assert.equal(stats.publishedReviews, 1);
    assert.equal(stats.hiddenReviews, 1);
    assert.equal(stats.dismissedReports, 1);
    assert.equal(stats.actionTakenReports, 2);

    const searchList = await h.getAdminReviews.execute(adminId, {
        search: "Arjun",
        status: "hidden",
    });
    assert.equal(searchList.reviews.length, 1);
    assert.equal(searchList.reviews[0]?.id, rev2.id);

    const details = await h.getAdminDetails.execute(adminId, rev2.id!);
    assert.equal(details.reportsSummary.totalShown, 2);
    assert.equal(details.moderationHistory[0]?.associatedReportId, repOnRev2A.reportId);

    // Transaction rollback on summary failure restores review & report state
    const failH = createPhase4Harness({ simulateTxFailureOnSummary: true });
    failH.reviews.set(rev1.id!, rev1);
    await assert.rejects(() =>
        failH.hideReview.execute(adminId, rev1.id!, { reason: "Should rollback" })
    );
    assert.equal(failH.reviews.get(rev1.id!)?.status, "published");
});

test("HTTP RBAC, Entitlement, CSRF & Origin security across Mechanic, Report & Admin endpoints", async () => {
    process.env.ACCESS_TOKEN_SECRET_KEY ??= "phase4-secret-access-1234567890abcd";
    process.env.REFRESH_TOKEN_SECRET_KEY ??= "phase4-secret-refresh-1234567890abc";
    process.env.CSRF_SECRET ??= "phase4-secret-csrf-1234567890abcdef";

    const h = createPhase4Harness();
    const customerId = oid();
    const mechanicId = oid();
    const adminId = oid();
    const superAdminId = oid();

    h.users.set(customerId, makeUser(customerId, "Anu Cust", "user"));
    h.users.set(mechanicId, makeUser(mechanicId, "Ravi Mech", "mechanic"));
    h.users.set(adminId, makeUser(adminId, "Portal Admin", "admin"));
    h.users.set(
        superAdminId,
        makeUser(superAdminId, "Super Admin", "superadmin")
    );
    h.mechanicApps.set(mechanicId, makeApprovedMechanicApp(mechanicId));

    const targetReview = MechanicReview.create({
        id: oid(),
        mechanicId,
        customerId,
        serviceType: "scheduled",
        serviceId: oid(),
        rating: 4,
        comment: "Needs review",
        feedbackTags: [],
        status: "published",
        moderationHistory: [],
        createdAt: new Date(),
    });
    h.reviews.set(targetReview.id!, targetReview);

    const entitlementService: IAdminSubscriptionEntitlementService = {
        evaluateWithResolvedSubscription() {
            return {
                entitled: h.getAdminEntitled(),
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                subscription: null,
            };
        },
        async evaluateEntitlement() {
            return this.evaluateWithResolvedSubscription(null as never, null);
        },
        async assertAdminEntitlement() {
            if (!h.getAdminEntitled()) {
                throw new ForbiddenError(
                    "Admin subscription inactive",
                    "ADMIN_SUBSCRIPTION_REQUIRED"
                );
            }
            return this.evaluateWithResolvedSubscription(null as never, null);
        },
    };

    const jwtService = new JwtTokenService();
    const csrfService = new HmacCsrfTokenService(
        process.env.CSRF_SECRET!,
        3600
    );
    const csrfResolver = new CsrfSessionContextResolver(jwtService);
    const allowedOrigins = new Set<string>();
    const authMw = authMiddleware(jwtService, h.userRepository);
    const entMw = adminEntitlementMiddleware(entitlementService);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(originValidationMiddleware(allowedOrigins));
    app.use(csrfProtectionMiddleware(csrfService, csrfResolver));
    app.use(
        "/api/reviews",
        createReviewRouter(
            h.customerController,
            authMw,
            entMw,
            h.mechanicController,
            h.reportController
        )
    );
    app.use(
        "/api/admin/reviews",
        createAdminReviewRouter(h.adminController, authMw, entMw)
    );
    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    allowedOrigins.add(baseUrl);

    const authFor = (userId: string, role: UserRole) => {
        const sid = `sid_${userId}`;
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
        return { cookie: `${ACCESS_TOKEN_COOKIE_NAME}=${token}`, csrfToken };
    };

    try {
        const custAuth = authFor(customerId, "user");
        const mechAuth = authFor(mechanicId, "mechanic");
        const adminAuth = authFor(adminId, "admin");
        const superAuth = authFor(superAdminId, "superadmin");

        // Unauthenticated blocked
        assert.equal(
            (await fetch(`${baseUrl}/api/reviews/mechanic/dashboard`)).status,
            401
        );
        assert.equal(
            (await fetch(`${baseUrl}/api/admin/reviews/statistics`)).status,
            401
        );

        // Mechanic routes reject user, admin, superadmin; allow mechanic
        assert.equal(
            (
                await fetch(`${baseUrl}/api/reviews/mechanic/dashboard`, {
                    headers: { Cookie: custAuth.cookie },
                })
            ).status,
            403
        );
        assert.equal(
            (
                await fetch(`${baseUrl}/api/reviews/mechanic/dashboard`, {
                    headers: { Cookie: superAuth.cookie },
                })
            ).status,
            403
        );
        assert.equal(
            (
                await fetch(`${baseUrl}/api/reviews/mechanic/dashboard`, {
                    headers: { Cookie: mechAuth.cookie },
                })
            ).status,
            200
        );

        // Static /my-reports route does not collide with /:reviewId and rejects superadmin
        assert.equal(
            (
                await fetch(`${baseUrl}/api/reviews/my-reports`, {
                    headers: { Cookie: mechAuth.cookie },
                })
            ).status,
            200
        );
        assert.equal(
            (
                await fetch(`${baseUrl}/api/reviews/my-reports`, {
                    headers: { Cookie: superAuth.cookie },
                })
            ).status,
            403
        );

        // Admin routes reject customer, mechanic, superadmin; enforce entitlement & CSRF
        for (const nonAdmin of [custAuth, mechAuth, superAuth]) {
            assert.equal(
                (
                    await fetch(`${baseUrl}/api/admin/reviews/statistics`, {
                        headers: { Cookie: nonAdmin.cookie },
                    })
                ).status,
                403
            );
        }

        // Expired admin entitlement rejected
        h.setAdminEntitled(false);
        assert.equal(
            (
                await fetch(`${baseUrl}/api/admin/reviews/statistics`, {
                    headers: { Cookie: adminAuth.cookie },
                })
            ).status,
            403
        );
        h.setAdminEntitled(true);

        // Entitled admin succeeds
        assert.equal(
            (
                await fetch(`${baseUrl}/api/admin/reviews/statistics`, {
                    headers: { Cookie: adminAuth.cookie },
                })
            ).status,
            200
        );

        // PATCH hide without CSRF -> 403; with CSRF -> 200
        assert.equal(
            (
                await fetch(
                    `${baseUrl}/api/admin/reviews/${targetReview.id}/hide`,
                    {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            Origin: baseUrl,
                            Cookie: adminAuth.cookie,
                        },
                        body: JSON.stringify({ reason: "Policy breach" }),
                    }
                )
            ).status,
            403
        );

        assert.equal(
            (
                await fetch(
                    `${baseUrl}/api/admin/reviews/${targetReview.id}/hide`,
                    {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            Origin: baseUrl,
                            Cookie: adminAuth.cookie,
                            "X-CSRF-Token": adminAuth.csrfToken,
                        },
                        body: JSON.stringify({ reason: "Policy breach" }),
                    }
                )
            ).status,
            200
        );
    } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

test("SuperAdmin routes remain strictly free of any review moderation endpoints", () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const superAdminRoutes = fs.readFileSync(
        path.resolve(currentDir, "../src/presentation/routes/superAdminRoutes.ts"),
        "utf-8"
    );
    assert.doesNotMatch(superAdminRoutes, /review/i);
});
