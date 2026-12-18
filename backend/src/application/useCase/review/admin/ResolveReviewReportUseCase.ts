import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { ITransactionManager } from "../../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { BadRequest } from "../../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    ResolveReviewReportDto,
    ReviewReportDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IResolveReviewReportUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { MechanicReviewMapper } from "../../../mappers/MechanicReviewMapper.js";
import type { RatingSummaryService } from "../../../services/RatingSummaryService.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../../validators/ReviewValidator.js";

export class ResolveReviewReportUseCase implements IResolveReviewReportUseCase {
    constructor(
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly ratingSummaryService: RatingSummaryService,
        private readonly transactionManager: ITransactionManager
    ) {}

    async execute(
        adminId: string,
        reportId: string,
        dto: ResolveReviewReportDto
    ): Promise<ReviewReportDto> {
        const normalizedAdminId = adminId.trim();
        if (!normalizedAdminId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedReportId = ReviewValidator.validateObjectId(
            reportId,
            "reportId"
        );
        const reason = ReviewValidator.validateRequiredModerationReason(
            dto.reason
        );

        return this.ratingSummaryService.runTransactionalMutationWithRetry(
            this.transactionManager,
            async (transaction) => {
                const report =
                    await this.mechanicReviewReportRepository.findById(
                        validatedReportId,
                        transaction
                    );
                if (!report) {
                    throw new NotfoundError(
                        "Review report not found",
                        "REVIEW_REPORT_NOT_FOUND"
                    );
                }

                if (report.status !== "open") {
                    throw new ResourceConflictError(
                        "Review report has already been resolved",
                        "REVIEW_REPORT_ALREADY_RESOLVED"
                    );
                }

                const review = await this.mechanicReviewRepository.findById(
                    report.reviewId,
                    transaction
                );
                if (!review) {
                    throw new NotfoundError(
                        "Associated review not found",
                        "REVIEW_NOT_FOUND"
                    );
                }

                if (review.status !== "hidden") {
                    throw new BadRequest(
                        "Reports can only be marked action_taken without hiding when the associated review is already hidden",
                        "REVIEW_NOT_HIDDEN"
                    );
                }

                let resolvedEntity;
                try {
                    resolvedEntity = report.resolve(
                        normalizedAdminId,
                        "action_taken",
                        reason,
                        new Date()
                    );
                } catch (error: unknown) {
                    translateReviewDomainError(error);
                }

                const updated =
                    await this.mechanicReviewReportRepository.updateResolution(
                        resolvedEntity,
                        "open",
                        transaction
                    );
                if (!updated) {
                    throw new ResourceConflictError(
                        "Review report has already been resolved",
                        "REVIEW_REPORT_ALREADY_RESOLVED"
                    );
                }

                return MechanicReviewMapper.toMyReviewReportDto(updated);
            }
        );
    }
}

