import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import { MechanicReview } from "../../../domain/User/entities/MechanicReview.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IReviewRateLimiter } from "../../contracts/IReviewRateLimiter.js";
import type {
    ReviewMutationResponseDto,
    SubmitServiceReviewDto,
} from "../../dtos/review/ReviewDtos.js";
import type { ISubmitServiceReviewUseCase } from "../../interfaces/review/ICustomerReviewUseCases.js";
import { MechanicReviewMapper } from "../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../services/RatingSummaryService.js";
import type { ReviewEligibilityService } from "../../services/ReviewEligibilityService.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../validators/ReviewValidator.js";

export class SubmitServiceReviewUseCase implements ISubmitServiceReviewUseCase {
    constructor(
        private readonly reviewEligibilityService: ReviewEligibilityService,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService,
        private readonly transactionManager: ITransactionManager,
        private readonly rateLimiter?: IReviewRateLimiter
    ) {}

    async execute(
        customerId: string,
        dto: SubmitServiceReviewDto
    ): Promise<ReviewMutationResponseDto> {
        const normalizedCustomerId = customerId.trim();
        if (!normalizedCustomerId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validated = ReviewValidator.validateSubmitReviewBody(dto);

        if (this.rateLimiter) {
            await this.rateLimiter.consumeSubmissionAttempt(normalizedCustomerId);
        }

        return this.ratingSummaryService.runTransactionalMutationWithRetry(
            this.transactionManager,
            async (transaction) => {
                const service =
                    await this.reviewEligibilityService.assertEligibleForNewReview(
                        normalizedCustomerId,
                        validated.serviceType,
                        validated.serviceId,
                        transaction
                    );

                let entity: MechanicReview;
                try {
                    entity = MechanicReview.createNew({
                        mechanicId: service.mechanicId,
                        customerId: normalizedCustomerId,
                        serviceType: service.serviceType,
                        serviceId: service.serviceId,
                        rating: validated.rating,
                        comment: validated.comment,
                        feedbackTags: validated.feedbackTags,
                    });
                } catch (error: unknown) {
                    translateReviewDomainError(error);
                }

                const createdReview = await this.mechanicReviewRepository.create(
                    entity,
                    transaction
                );

                const updatedSummary =
                    await this.ratingSummaryService.recalculateAndPersistSummary(
                        service.mechanicId,
                        transaction
                    );

                return {
                    review: MechanicReviewMapper.toMechanicReviewDto(
                        createdReview,
                        normalizedCustomerId
                    ),
                    summary:
                        MechanicReviewMapper.toRatingSummaryDto(updatedSummary),
                };
            }
        );
    }
}

