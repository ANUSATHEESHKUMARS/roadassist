import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import type { MechanicReview } from "../../../domain/User/entities/MechanicReview.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type {
    EditServiceReviewDto,
    ReviewMutationResponseDto,
} from "../../dtos/review/ReviewDtos.js";
import type { IEditServiceReviewUseCase } from "../../interfaces/review/ICustomerReviewUseCases.js";
import { MechanicReviewMapper } from "../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../services/RatingSummaryService.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../validators/ReviewValidator.js";

export class EditServiceReviewUseCase implements IEditServiceReviewUseCase {
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService,
        private readonly transactionManager: ITransactionManager
    ) {}

    async execute(
        customerId: string,
        reviewId: string,
        dto: EditServiceReviewDto
    ): Promise<ReviewMutationResponseDto> {
        const normalizedCustomerId = customerId.trim();
        if (!normalizedCustomerId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedReviewId = ReviewValidator.validateObjectId(
            reviewId,
            "reviewId"
        );
        const validatedEdit = ReviewValidator.validateEditReviewBody(dto);

        return this.ratingSummaryService.runTransactionalMutationWithRetry(
            this.transactionManager,
            async (transaction) => {
                const existing = await this.mechanicReviewRepository.findById(
                    validatedReviewId,
                    transaction
                );

                if (!existing) {
                    throw new NotfoundError(
                        "Review not found",
                        "REVIEW_NOT_FOUND"
                    );
                }

                if (existing.customerId !== normalizedCustomerId) {
                    throw new ForbiddenError(
                        "You can only edit reviews you submitted",
                        "REVIEW_OWNERSHIP_FORBIDDEN"
                    );
                }

                if (existing.status === "hidden") {
                    throw new ForbiddenError(
                        "Hidden reviews cannot be edited",
                        "HIDDEN_REVIEW_EDIT_FORBIDDEN"
                    );
                }

                let editedEntity: MechanicReview;
                try {
                    editedEntity = existing.editByCustomer({
                        customerId: normalizedCustomerId,
                        rating: validatedEdit.rating,
                        comment: validatedEdit.comment,
                        feedbackTags:
                            validatedEdit.feedbackTags === null
                                ? []
                                : validatedEdit.feedbackTags,
                        now: new Date(),
                    });
                } catch (error: unknown) {
                    translateReviewDomainError(error);
                }

                const updated =
                    await this.mechanicReviewRepository.updateContent(
                        editedEntity,
                        transaction
                    );

                if (!updated) {
                    const reloaded =
                        await this.mechanicReviewRepository.findById(
                            validatedReviewId,
                            transaction
                        );
                    if (!reloaded) {
                        throw new NotfoundError(
                            "Review not found",
                            "REVIEW_NOT_FOUND"
                        );
                    }
                    if (reloaded.status === "hidden") {
                        throw new ForbiddenError(
                            "Hidden reviews cannot be edited",
                            "HIDDEN_REVIEW_EDIT_FORBIDDEN"
                        );
                    }
                    throw new ResourceConflictError(
                        "Review edit conflicted with a concurrent update",
                        "REVIEW_UPDATE_CONFLICT"
                    );
                }

                const updatedSummary =
                    await this.ratingSummaryService.recalculateAndPersistSummary(
                        updated.mechanicId,
                        transaction
                    );

                return {
                    review: MechanicReviewMapper.toMechanicReviewDto(
                        updated,
                        normalizedCustomerId
                    ),
                    summary:
                        MechanicReviewMapper.toRatingSummaryDto(updatedSummary),
                };
            }
        );
    }
}

