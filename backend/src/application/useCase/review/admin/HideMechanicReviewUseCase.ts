import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { MechanicReview } from "../../../../domain/User/entities/MechanicReview.js";
import type { MechanicReviewReport } from "../../../../domain/User/entities/MechanicReviewReport.js";
import type { ITransactionManager } from "../../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { BadRequest } from "../../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    ModerateReviewDto,
    ReviewModerationResultDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IHideMechanicReviewUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { MechanicReviewMapper } from "../../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../../services/RatingSummaryService.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../../validators/ReviewValidator.js";

export class HideMechanicReviewUseCase implements IHideMechanicReviewUseCase {
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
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
        const associatedReportId = dto.associatedReportId
            ? ReviewValidator.validateObjectId(
                  dto.associatedReportId,
                  "associatedReportId"
              )
            : undefined;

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

                if (review.status === "hidden") {
                    throw new ResourceConflictError(
                        "Review is already hidden",
                        "REVIEW_ALREADY_HIDDEN"
                    );
                }

                let associatedReport: MechanicReviewReport | null = null;
                if (associatedReportId) {
                    associatedReport =
                        await this.mechanicReviewReportRepository.findById(
                            associatedReportId,
                            transaction
                        );
                    if (!associatedReport) {
                        throw new NotfoundError(
                            "Associated review report not found",
                            "REVIEW_REPORT_NOT_FOUND"
                        );
                    }
                    if (associatedReport.reviewId !== validatedReviewId) {
                        throw new BadRequest(
                            "Associated report does not belong to the target review",
                            "REPORT_REVIEW_MISMATCH"
                        );
                    }
                    if (associatedReport.status !== "open") {
                        throw new ResourceConflictError(
                            "Associated review report has already been resolved",
                            "REVIEW_REPORT_ALREADY_RESOLVED"
                        );
                    }
                }

                let hiddenEntity: MechanicReview;
                try {
                    hiddenEntity = review.hideByAdmin(
                        normalizedAdminId,
                        reason,
                        now,
                        associatedReportId
                    );
                } catch (error: unknown) {
                    translateReviewDomainError(error);
                }

                const updatedReview =
                    await this.mechanicReviewRepository.updateModerationStatus(
                        hiddenEntity,
                        "published",
                        transaction
                    );

                if (!updatedReview) {
                    throw new ResourceConflictError(
                        "Review moderation conflicted with a concurrent update",
                        "REVIEW_ALREADY_HIDDEN"
                    );
                }

                let resolvedReport: MechanicReviewReport | null = null;
                if (associatedReport) {
                    let resolvedEntity: MechanicReviewReport;
                    try {
                        resolvedEntity = associatedReport.resolve(
                            normalizedAdminId,
                            "action_taken",
                            reason,
                            now
                        );
                    } catch (error: unknown) {
                        translateReviewDomainError(error);
                    }

                    resolvedReport =
                        await this.mechanicReviewReportRepository.updateResolution(
                            resolvedEntity,
                            "open",
                            transaction
                        );
                    if (!resolvedReport) {
                        throw new ResourceConflictError(
                            "Associated review report was resolved concurrently",
                            "REVIEW_REPORT_ALREADY_RESOLVED"
                        );
                    }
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
                    ...(resolvedReport
                        ? {
                              associatedReportId:
                                  resolvedReport.id ?? associatedReportId,
                              associatedReportStatus: resolvedReport.status,
                          }
                        : {}),
                    summary:
                        MechanicReviewMapper.toRatingSummaryDto(updatedSummary),
                };
            }
        );
    }
}

