import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type { AdminReviewStatisticsDto } from "../../../dtos/review/ReviewDtos.js";
import type { IGetAdminReviewStatisticsUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";

export class GetAdminReviewStatisticsUseCase
    implements IGetAdminReviewStatisticsUseCase
{
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository
    ) {}

    async execute(adminId: string): Promise<AdminReviewStatisticsDto> {
        if (!adminId.trim()) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const [reviewCounts, reportCounts] = await Promise.all([
            this.mechanicReviewRepository.countByStatus(),
            this.mechanicReviewReportRepository.countByStatus(),
        ]);

        const totalReports =
            reportCounts.open +
            reportCounts.dismissed +
            reportCounts.actionTaken;

        return {
            totalReviews: reviewCounts.total,
            publishedReviews: reviewCounts.published,
            hiddenReviews: reviewCounts.hidden,
            totalReports,
            openReports: reportCounts.open,
            dismissedReports: reportCounts.dismissed,
            actionTakenReports: reportCounts.actionTaken,
        };
    }
}

