import type { IMechanicReviewReportRepository } from "../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import { MechanicReviewReport } from "../../../domain/User/entities/MechanicReviewReport.js";
import {
    isReviewReportReporterRole,
    type ReviewReportReporterRole,
} from "../../../domain/User/Types/ReviewTypes.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IReviewRateLimiter } from "../../contracts/IReviewRateLimiter.js";
import type {
    ReviewReportDto,
    SubmitReviewReportDto,
} from "../../dtos/review/ReviewDtos.js";
import type { ISubmitReviewReportUseCase } from "../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { MechanicReviewMapper } from "../../mappers/MechanicReviewMapper.js";
import {
    ReviewValidator,
    translateReviewDomainError,
} from "../../validators/ReviewValidator.js";

export class SubmitReviewReportUseCase implements ISubmitReviewReportUseCase {
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly rateLimiter?: IReviewRateLimiter
    ) {}

    async execute(
        reporterId: string,
        reporterRole: ReviewReportReporterRole,
        dto: SubmitReviewReportDto
    ): Promise<ReviewReportDto> {
        const normalizedReporterId = reporterId.trim();
        if (!normalizedReporterId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!isReviewReportReporterRole(reporterRole)) {
            throw new ForbiddenError(
                "Only active user or mechanic accounts can report reviews",
                "FORBIDDEN"
            );
        }

        const reviewId = ReviewValidator.validateObjectId(
            dto.reviewId,
            "reviewId"
        );
        const reason = ReviewValidator.validateReportReason(dto.reason);
        const details = ReviewValidator.validateReportSubmissionDetails(
            reason,
            dto.details
        );

        if (this.rateLimiter) {
            await this.rateLimiter.consumeReportAttempt(normalizedReporterId);
        }

        const review = await this.mechanicReviewRepository.findById(reviewId);
        if (!review) {
            throw new NotfoundError("Review not found", "REVIEW_NOT_FOUND");
        }

        if (review.status !== "published") {
            throw new BadRequest(
                "Only published reviews can be reported",
                "REVIEW_NOT_PUBLISHED"
            );
        }

        if (review.customerId === normalizedReporterId) {
            throw new ForbiddenError(
                "Customers cannot report their own reviews",
                "SELF_REVIEW_REPORT_FORBIDDEN"
            );
        }

        if (
            reporterRole === "mechanic" &&
            review.mechanicId !== normalizedReporterId
        ) {
            throw new ForbiddenError(
                "Mechanics can only report reviews written for their own account",
                "MECHANIC_REPORT_OWNERSHIP_FORBIDDEN"
            );
        }

        const existingReport =
            await this.mechanicReviewReportRepository.findByReviewAndReporter(
                reviewId,
                normalizedReporterId
            );
        if (existingReport) {
            throw new ResourceConflictError(
                "You have already reported this review",
                "DUPLICATE_REVIEW_REPORT"
            );
        }

        let reportEntity: MechanicReviewReport;
        try {
            reportEntity = MechanicReviewReport.createNew({
                reviewId,
                mechanicId: review.mechanicId,
                reporterId: normalizedReporterId,
                reporterRole,
                reason,
                details,
            });
        } catch (error: unknown) {
            translateReviewDomainError(error);
        }

        const created =
            await this.mechanicReviewReportRepository.create(reportEntity);

        return MechanicReviewMapper.toMyReviewReportDto(created);
    }
}
