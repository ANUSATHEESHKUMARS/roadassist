import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    AdminReviewReportListDto,
    AdminReviewReportQueryDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IGetAdminReviewReportsUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { ReviewValidator } from "../../../validators/ReviewValidator.js";

export class GetAdminReviewReportsUseCase
    implements IGetAdminReviewReportsUseCase
{
    constructor(
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        adminId: string,
        query: AdminReviewReportQueryDto = {}
    ): Promise<AdminReviewReportListDto> {
        if (!adminId.trim()) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const { page, limit } = ReviewValidator.validatePagination(
            query.page,
            query.limit
        );
        const status = ReviewValidator.validateOptionalReportStatusFilter(
            query.status
        );
        const reason = ReviewValidator.validateOptionalReportReasonFilter(
            query.reason
        );
        const reporterRole = ReviewValidator.validateOptionalReporterRoleFilter(
            query.reporterRole
        );
        const mechanicId = query.mechanicId
            ? ReviewValidator.validateObjectId(query.mechanicId, "mechanicId")
            : undefined;
        const reviewId = query.reviewId
            ? ReviewValidator.validateObjectId(query.reviewId, "reviewId")
            : undefined;
        const { fromDate, toDate } =
            ReviewValidator.validateOptionalIndiaDateRange(
                query.fromDate,
                query.toDate
            );

        const result = await this.mechanicReviewReportRepository.findForAdmin({
            page,
            limit,
            status,
            reason,
            reporterRole,
            mechanicId,
            reviewId,
            fromDate,
            toDate,
        });

        const totalPages = Math.max(1, Math.ceil(result.total / limit));
        if (result.reports.length === 0) {
            return {
                reports: [],
                pagination: {
                    page,
                    limit,
                    total: result.total,
                    totalPages,
                    hasNextPage: page < totalPages,
                    hasPrevPage: page > 1,
                },
            };
        }

        const uniqueReviewIds = Array.from(
            new Set(result.reports.map((r) => r.reviewId))
        );
        const uniqueUserIds = Array.from(
            new Set([
                ...result.reports.map((r) => r.reporterId),
                ...result.reports.map((r) => r.mechanicId),
            ])
        );

        const [reviews, users] = await Promise.all([
            this.mechanicReviewRepository.findByIds(uniqueReviewIds),
            this.userRepository.findByIds(uniqueUserIds),
        ]);

        const reviewMap = new Map(
            reviews
                .filter((r): r is typeof r & { id: string } => Boolean(r.id))
                .map((r) => [r.id, r])
        );
        const userMap = new Map(
            users
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u])
        );

        return {
            reports: result.reports.map((report) => {
                const review = reviewMap.get(report.reviewId);
                const reporter = userMap.get(report.reporterId);
                const mechanic = userMap.get(report.mechanicId);

                return {
                    reportId: report.id ?? "",
                    reviewId: report.reviewId,
                    ...(review ? { reviewStatus: review.status } : {}),
                    ...(review ? { reviewRating: review.rating } : {}),
                    ...(review?.comment !== undefined
                        ? { reviewComment: review.comment }
                        : {}),
                    reporter: {
                        userId: report.reporterId,
                        fullName: reporter?.fullName ?? "Unknown User",
                        role: report.reporterRole,
                    },
                    mechanic: {
                        userId: report.mechanicId,
                        fullName: mechanic?.fullName ?? "Unknown Mechanic",
                    },
                    reason: report.reason,
                    ...(report.details !== undefined
                        ? { details: report.details }
                        : {}),
                    status: report.status,
                    submittedAt: report.createdAt ?? new Date(),
                    ...(report.resolvedBy !== undefined
                        ? { resolvedBy: report.resolvedBy }
                        : {}),
                    ...(report.resolvedAt !== undefined
                        ? { resolvedAt: report.resolvedAt }
                        : {}),
                    ...(report.resolutionNote !== undefined
                        ? { resolutionNote: report.resolutionNote }
                        : {}),
                };
            }),
            pagination: {
                page,
                limit,
                total: result.total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            },
        };
    }
}

