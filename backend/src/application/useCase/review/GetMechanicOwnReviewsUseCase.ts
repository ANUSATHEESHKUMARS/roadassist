import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type {
    MechanicOwnReviewsQueryDto,
    MechanicOwnReviewsResponseDto,
} from "../../dtos/review/ReviewDtos.js";
import type { IGetMechanicOwnReviewsUseCase } from "../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import {
    formatReviewerDisplayName,
    MechanicReviewMapper,
} from "../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../services/RatingSummaryService.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

export class GetMechanicOwnReviewsUseCase
    implements IGetMechanicOwnReviewsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService
    ) {}

    async execute(
        mechanicId: string,
        query: MechanicOwnReviewsQueryDto = {}
    ): Promise<MechanicOwnReviewsResponseDto> {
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
        const { page, limit } = ReviewValidator.validatePagination(
            query.page,
            query.limit
        );
        const rating = ReviewValidator.validateOptionalRatingFilter(
            query.rating
        );
        const serviceType = ReviewValidator.validateOptionalServiceTypeFilter(
            query.serviceType
        );
        const writtenOnly = ReviewValidator.validateOptionalBooleanFlag(
            query.writtenOnly,
            "writtenOnly"
        );
        const sortBy = ReviewValidator.validatePublicReviewSort(query.sortBy);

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

        const [summary, paginatedResult] = await Promise.all([
            this.ratingSummaryService.getSummaryOrEmpty(validatedMechanicId),
            this.mechanicReviewRepository.findPublishedByMechanicPaginated({
                mechanicId: validatedMechanicId,
                page,
                limit,
                rating,
                serviceType,
                writtenOnly,
                sortBy,
            }),
        ]);

        const uniqueCustomerIds = Array.from(
            new Set(paginatedResult.reviews.map((r) => r.customerId))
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

        const reviews = paginatedResult.reviews.map((review) =>
            MechanicReviewMapper.toPublicMechanicReviewDto(
                review,
                formatReviewerDisplayName(
                    customerMap.get(review.customerId)?.fullName
                )
            )
        );

        const totalPages = Math.max(
            1,
            Math.ceil(paginatedResult.total / limit)
        );

        return {
            summary: MechanicReviewMapper.toRatingSummaryDto(summary),
            reviews,
            pagination: {
                page,
                limit,
                total: paginatedResult.total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            },
        };
    }
}

