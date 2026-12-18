import type { IMechanicApplicationRepository } from "../../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    AdminReviewListQueryDto,
    AdminReviewListResponseDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IGetAdminReviewsUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { ReviewValidator } from "../../../validators/ReviewValidator.js";

export class GetAdminReviewsUseCase implements IGetAdminReviewsUseCase {
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository
    ) {}

    async execute(
        adminId: string,
        query: AdminReviewListQueryDto = {}
    ): Promise<AdminReviewListResponseDto> {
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
        const mechanicId = query.mechanicId
            ? ReviewValidator.validateObjectId(query.mechanicId, "mechanicId")
            : undefined;
        const customerId = query.customerId
            ? ReviewValidator.validateObjectId(query.customerId, "customerId")
            : undefined;
        const rating = ReviewValidator.validateOptionalRatingFilter(
            query.rating
        );
        const serviceType =
            query.serviceType === "all"
                ? "all"
                : ReviewValidator.validateOptionalServiceTypeFilter(
                      query.serviceType
                  );
        const status = ReviewValidator.validateOptionalReviewStatusFilter(
            query.status
        );
        const hasOpenReports = ReviewValidator.validateOptionalBooleanFlag(
            query.hasOpenReports,
            "hasOpenReports"
        );
        const { fromDate, toDate } =
            ReviewValidator.validateOptionalIndiaDateRange(
                query.fromDate,
                query.toDate
            );
        const search = ReviewValidator.validateOptionalSearchTerm(query.search);
        const sortBy = ReviewValidator.validateAdminReviewSort(query.sortBy);

        const emptyResult = (): AdminReviewListResponseDto => ({
            reviews: [],
            pagination: {
                page,
                limit,
                total: 0,
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: false,
            },
        });

        let matchedUserIds: string[] | undefined;
        if (search) {
            matchedUserIds =
                await this.userRepository.findIdsByNameSearch(search);
            if (matchedUserIds.length === 0) {
                return emptyResult();
            }
        }

        let openReportReviewIds: string[] | undefined;
        if (hasOpenReports !== undefined) {
            openReportReviewIds =
                await this.mechanicReviewReportRepository.findDistinctReviewIdsWithOpenReports();
            if (hasOpenReports === true && openReportReviewIds.length === 0) {
                return emptyResult();
            }
        }

        const result = await this.mechanicReviewRepository.findForAdmin({
            page,
            limit,
            status,
            serviceType,
            mechanicId,
            customerId,
            matchedUserIds,
            rating,
            hasOpenReports,
            openReportReviewIds,
            fromDate,
            toDate,
            sortBy,
        });

        if (result.reviews.length === 0) {
            const totalPages = Math.max(1, Math.ceil(result.total / limit));
            return {
                reviews: [],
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

        const pageReviewIds = result.reviews
            .map((r) => r.id)
            .filter((id): id is string => Boolean(id));
        const uniqueMechanicIds = Array.from(
            new Set(result.reviews.map((r) => r.mechanicId))
        );
        const uniqueUserIds = Array.from(
            new Set([
                ...uniqueMechanicIds,
                ...result.reviews.map((r) => r.customerId),
            ])
        );

        const [users, mechanicApps, openReportCounts] = await Promise.all([
            this.userRepository.findByIds(uniqueUserIds),
            this.mechanicApplicationRepository.findByUserIds(uniqueMechanicIds),
            this.mechanicReviewReportRepository.countOpenReportsByReviewIds(
                pageReviewIds
            ),
        ]);

        const userMap = new Map(
            users
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u])
        );
        const mechanicAppMap = new Map(
            mechanicApps.map((app) => [app.userId, app])
        );

        const items = result.reviews.map((review) => {
            const mechUser = userMap.get(review.mechanicId);
            const custUser = userMap.get(review.customerId);
            const mechApp = mechanicAppMap.get(review.mechanicId);
            const reviewId = review.id ?? "";

            return {
                id: reviewId,
                mechanic: {
                    userId: review.mechanicId,
                    fullName: mechUser?.fullName ?? "Unknown Mechanic",
                    ...(mechApp?.workshopName !== undefined
                        ? { workshopName: mechApp.workshopName }
                        : {}),
                },
                customer: {
                    userId: review.customerId,
                    fullName: custUser?.fullName ?? "Unknown Customer",
                },
                serviceType: review.serviceType,
                serviceId: review.serviceId,
                rating: review.rating,
                ...(review.comment !== undefined
                    ? { comment: review.comment }
                    : {}),
                feedbackTags: review.feedbackTags,
                status: review.status,
                openReportsCount: openReportCounts.get(reviewId) ?? 0,
                isEdited: review.editedAt !== undefined,
                ...(review.editedAt !== undefined
                    ? { editedAt: review.editedAt }
                    : {}),
                ...(review.moderationReason !== undefined
                    ? { moderationReason: review.moderationReason }
                    : {}),
                ...(review.moderatedAt !== undefined
                    ? { moderatedAt: review.moderatedAt }
                    : {}),
                createdAt: review.createdAt ?? new Date(),
                updatedAt: review.updatedAt ?? new Date(),
            };
        });

        const totalPages = Math.max(1, Math.ceil(result.total / limit));

        return {
            reviews: items,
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

