import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type {
    PublishedMechanicReviewsQueryDto,
    PublishedMechanicReviewsResponseDto,
} from "../../dtos/review/ReviewDtos.js";
import type { IGetPublicMechanicReviewsUseCase } from "../../interfaces/review/ICustomerReviewUseCases.js";
import {
    formatReviewerDisplayName,
    MechanicReviewMapper,
} from "../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../services/RatingSummaryService.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

export class GetPublicMechanicReviewsUseCase
    implements IGetPublicMechanicReviewsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService
    ) {}

    async execute(
        query: PublishedMechanicReviewsQueryDto
    ): Promise<PublishedMechanicReviewsResponseDto> {
        const mechanicId = ReviewValidator.validateObjectId(
            query.mechanicId,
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
        const sortBy = ReviewValidator.validatePublicReviewSort(query.sortBy);

        const [mechanicUser, mechanicApp] = await Promise.all([
            this.userRepository.findById(mechanicId),
            this.mechanicApplicationRepository.findByUserId(mechanicId),
        ]);

        if (
            !mechanicUser ||
            mechanicUser.status !== "active" ||
            !mechanicUser.roles.includes("mechanic") ||
            !mechanicApp ||
            mechanicApp.status !== "approved"
        ) {
            throw new NotfoundError(
                "Mechanic profile not found",
                "MECHANIC_NOT_FOUND"
            );
        }

        const [summary, paginatedResult] = await Promise.all([
            this.ratingSummaryService.getSummaryOrEmpty(mechanicId),
            this.mechanicReviewRepository.findPublishedByMechanicPaginated({
                mechanicId,
                page,
                limit,
                rating,
                serviceType,
                sortBy,
            }),
        ]);

        const uniqueCustomerIds = Array.from(
            new Set(paginatedResult.reviews.map((review) => review.customerId))
        );

        const customers =
            uniqueCustomerIds.length > 0
                ? await this.userRepository.findByIds(uniqueCustomerIds)
                : [];

        const customerMap = new Map(
            customers
                .filter((user): user is typeof user & { userId: string } =>
                    Boolean(user.userId)
                )
                .map((user) => [user.userId, user])
        );

        const reviews = paginatedResult.reviews.map((review) => {
            const customer = customerMap.get(review.customerId);
            const displayName = formatReviewerDisplayName(customer?.fullName);
            return MechanicReviewMapper.toPublicMechanicReviewDto(
                review,
                displayName
            );
        });

        const totalPages = Math.max(
            1,
            Math.ceil(paginatedResult.total / limit)
        );

        return {
            mechanic: {
                mechanicId,
                fullName: mechanicUser.fullName,
                ...(mechanicApp.workshopName !== undefined
                    ? { workshopName: mechanicApp.workshopName }
                    : {}),
                ...(mechanicApp.serviceModel !== undefined
                    ? { serviceModel: mechanicApp.serviceModel }
                    : {}),
            },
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
