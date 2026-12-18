import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type {
    ReviewModerationHistoryDto,
    ReviewModerationHistoryQueryDto,
} from "../../../dtos/review/ReviewDtos.js";
import type { IGetReviewModerationHistoryUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { ReviewValidator } from "../../../validators/ReviewValidator.js";

export class GetReviewModerationHistoryUseCase
    implements IGetReviewModerationHistoryUseCase
{
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        adminId: string,
        reviewId: string,
        query: ReviewModerationHistoryQueryDto = {}
    ): Promise<ReviewModerationHistoryDto> {
        if (!adminId.trim()) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedReviewId = ReviewValidator.validateObjectId(
            reviewId,
            "reviewId"
        );
        const { page, limit } = ReviewValidator.validatePagination(
            query.page,
            query.limit
        );

        const review =
            await this.mechanicReviewRepository.findById(validatedReviewId);
        if (!review) {
            throw new NotfoundError("Review not found", "REVIEW_NOT_FOUND");
        }

        const chronologicalDesc = [...review.moderationHistory].reverse();
        const total = chronologicalDesc.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const offset = (page - 1) * limit;
        const paged = chronologicalDesc.slice(offset, offset + limit);

        const adminIds = Array.from(new Set(paged.map((h) => h.moderatedBy)));
        const adminUsers =
            adminIds.length > 0
                ? await this.userRepository.findByIds(adminIds)
                : [];
        const adminMap = new Map(
            adminUsers
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u.fullName])
        );

        return {
            reviewId: review.id ?? validatedReviewId,
            currentStatus: review.status,
            history: paged.map((entry) => ({
                action: entry.action,
                previousStatus: entry.previousStatus,
                newStatus: entry.newStatus,
                moderatedBy: entry.moderatedBy,
                moderatedByName: adminMap.get(entry.moderatedBy),
                reason: entry.reason,
                moderatedAt: entry.moderatedAt,
                ...(entry.associatedReportId !== undefined
                    ? { associatedReportId: entry.associatedReportId }
                    : {}),
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            },
        };
    }
}

