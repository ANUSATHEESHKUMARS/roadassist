import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicReviewReportRepository } from "../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { MechanicReviewDashboardDto } from "../../dtos/review/ReviewDtos.js";
import type { IGetMechanicRatingDashboardUseCase } from "../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import {
    formatReviewerDisplayName,
    MechanicReviewMapper,
} from "../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../services/RatingSummaryService.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

const DASHBOARD_RECENT_REVIEWS_LIMIT = 5;

export class GetMechanicRatingDashboardUseCase
    implements IGetMechanicRatingDashboardUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly ratingSummaryService: RatingSummaryService
    ) {}

    async execute(mechanicId: string): Promise<MechanicReviewDashboardDto> {
        const rawId = mechanicId.trim();
        if (!rawId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedMechanicId = ReviewValidator.validateObjectId(
            rawId,
            "mechanicId"
        );

        const [mechanicUser, mechanicApp] = await Promise.all([
            this.userRepository.findById(validatedMechanicId),
            this.mechanicApplicationRepository.findByUserId(validatedMechanicId),
        ]);

        if (!mechanicUser) {
            throw new NotfoundError(
                "Mechanic account not found",
                "MECHANIC_NOT_FOUND"
            );
        }

        if (
            mechanicUser.status !== "active" ||
            !mechanicUser.roles.includes("mechanic") ||
            !mechanicApp ||
            mechanicApp.status !== "approved"
        ) {
            throw new ForbiddenError(
                "Approved active mechanic access is required",
                "MECHANIC_PROFILE_NOT_APPROVED"
            );
        }

        const [
            summary,
            totalPublishedWrittenReviews,
            reportCounts,
            recentPage,
        ] = await Promise.all([
            this.ratingSummaryService.getSummaryOrEmpty(validatedMechanicId),
            this.mechanicReviewRepository.countPublishedWrittenByMechanic(
                validatedMechanicId
            ),
            this.mechanicReviewReportRepository.countByReporterId(
                validatedMechanicId
            ),
            this.mechanicReviewRepository.findPublishedByMechanicPaginated({
                mechanicId: validatedMechanicId,
                page: 1,
                limit: DASHBOARD_RECENT_REVIEWS_LIMIT,
                sortBy: "recent",
            }),
        ]);

        const uniqueCustomerIds = Array.from(
            new Set(recentPage.reviews.map((review) => review.customerId))
        );
        const customers =
            uniqueCustomerIds.length > 0
                ? await this.userRepository.findByIds(uniqueCustomerIds)
                : [];
        const customerMap = new Map(
            customers
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u])
        );

        const recentReviews = recentPage.reviews.map((review) =>
            MechanicReviewMapper.toPublicMechanicReviewDto(
                review,
                formatReviewerDisplayName(
                    customerMap.get(review.customerId)?.fullName
                )
            )
        );

        const summaryDto = MechanicReviewMapper.toRatingSummaryDto(summary);

        return {
            averageRating: summaryDto.averageRating,
            totalRatings: summaryDto.totalRatings,
            hasRatings: summaryDto.hasRatings,
            ratingDistribution: summaryDto.ratingDistribution,
            ...(summaryDto.lastReviewAt !== undefined
                ? { lastReviewAt: summaryDto.lastReviewAt }
                : {}),
            totalPublishedWrittenReviews,
            submittedReportsCount: reportCounts.total,
            openReportsCount: reportCounts.open,
            recentReviews,
        };
    }
}

