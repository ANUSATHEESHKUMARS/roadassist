import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { MechanicReview } from "../../../../domain/User/entities/MechanicReview.js";
import type { ITransactionManager } from "../../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    ModerateReviewDto,
    ReviewModerationResultDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IRestoreMechanicReviewUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { MechanicReviewMapper } from "../../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../../services/RatingSummaryService.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../../validators/ReviewValidator.js";

export class RestoreMechanicReviewUseCase
    implements IRestoreMechanicReviewUseCase
{
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService,
        private readonly transactionManager: ITransactionManager
    ) {}

    async execute(
        adminId: string,
        reviewId: string,
        dto: ModerateReviewDto
    ): Promise<ReviewModerationResultDto> {
        const normalizedAdminId = adminId.trim();
        if (!normalizedAdminId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedReviewId = ReviewValidator.validateObjectId(
            reviewId,
            "reviewId"
        );
        const reason = ReviewValidator.validateRequiredModerationReason(
            dto.reason
        );

        return this.ratingSummaryService.runTransactionalMutationWithRetry(
            this.transactionManager,
            async (transaction) => {
                const now = new Date();
                const review = await this.mechanicReviewRepository.findById(
                    validatedReviewId,
                    transaction
                );

                if (!review) {
                    throw new NotfoundError(
                        "Review not found",
                        "REVIEW_NOT_FOUND"
                    );
                }

                if (review.status === "published") {
                    throw new ResourceConflictError(
                        "Review is already published",
                        "REVIEW_ALREADY_PUBLISHED"
                    );
                }

                let restoredEntity: MechanicReview;
                try {
                    restoredEntity = review.restoreByAdmin(
                        normalizedAdminId,
                        reason,
                        now
                    );
                } catch (error: unknown) {
                    translateReviewDomainError(error);
                }

                const updatedReview =
                    await this.mechanicReviewRepository.updateModerationStatus(
                        restoredEntity,
                        "hidden",
                        transaction
                    );

                if (!updatedReview) {
                    throw new ResourceConflictError(
                        "Review restoration conflicted with a concurrent update",
                        "REVIEW_ALREADY_PUBLISHED"
                    );
                }

                const updatedSummary =
                    await this.ratingSummaryService.recalculateAndPersistSummary(
                        updatedReview.mechanicId,
                        transaction
                    );

                return {
                    reviewId: updatedReview.id ?? validatedReviewId,
                    status: updatedReview.status,
                    moderatedBy:
                        updatedReview.moderatedBy ?? normalizedAdminId,
                    moderatedAt: updatedReview.moderatedAt ?? now,
                    moderationReason: updatedReview.moderationReason ?? reason,
                    summary:
                        MechanicReviewMapper.toRatingSummaryDto(updatedSummary),
                };
            }
        );
    }
}

