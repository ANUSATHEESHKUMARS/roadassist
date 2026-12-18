import type { IMechanicReviewReportRepository } from "../../../domain/repositories/IMechanicReviewReportRepository.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type {
    MyReviewReportsQueryDto,
    MyReviewReportsResponseDto,
} from "../../dtos/review/ReviewDtos.js";
import type { IGetMyReviewReportsUseCase } from "../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { MechanicReviewMapper } from "../../mappers/MechanicReviewMapper.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

export class GetMyReviewReportsUseCase implements IGetMyReviewReportsUseCase {
    constructor(
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository
    ) {}

    async execute(
        reporterId: string,
        query: MyReviewReportsQueryDto = {}
    ): Promise<MyReviewReportsResponseDto> {
        const normalizedReporterId = reporterId.trim();
        if (!normalizedReporterId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const { page, limit } = ReviewValidator.validatePagination(
            query.page,
            query.limit
        );
        const status = ReviewValidator.validateOptionalReportStatusFilter(
            query.status
        );

        const result =
            await this.mechanicReviewReportRepository.findByReporterIdPaginated(
                normalizedReporterId,
                { page, limit, status }
            );

        const totalPages = Math.max(1, Math.ceil(result.total / limit));

        return {
            reports: result.reports.map((report) =>
                MechanicReviewMapper.toMyReviewReportDto(report)
            ),
            pagination: {
                page,
                limit,
                total: result.total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            },
        };
    }
}

