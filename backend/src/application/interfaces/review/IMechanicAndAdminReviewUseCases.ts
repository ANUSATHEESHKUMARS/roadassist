import type { ReviewReportReporterRole } from "../../../domain/User/Types/ReviewTypes.js";
import type {
    AdminReviewDetailsDto,
    AdminReviewListQueryDto,
    AdminReviewListResponseDto,
    AdminReviewReportListDto,
    AdminReviewReportQueryDto,
    AdminReviewStatisticsDto,
    MechanicOwnReviewsQueryDto,
    MechanicOwnReviewsResponseDto,
    MechanicReviewDashboardDto,
    ModerateReviewDto,
    MyReviewReportsQueryDto,
    MyReviewReportsResponseDto,
    ResolveReviewReportDto,
    ReviewModerationHistoryDto,
    ReviewModerationHistoryQueryDto,
    ReviewModerationResultDto,
    ReviewReportDto,
    SubmitReviewReportDto,
} from "../../dtos/review/ReviewDtos.js";

export interface IGetMechanicRatingDashboardUseCase {
    execute(mechanicId: string): Promise<MechanicReviewDashboardDto>;
}

export interface IGetMechanicOwnReviewsUseCase {
    execute(
        mechanicId: string,
        query?: MechanicOwnReviewsQueryDto
    ): Promise<MechanicOwnReviewsResponseDto>;
}

export interface ISubmitReviewReportUseCase {
    execute(
        reporterId: string,
        reporterRole: ReviewReportReporterRole,
        dto: SubmitReviewReportDto
    ): Promise<ReviewReportDto>;
}

export interface IGetMyReviewReportsUseCase {
    execute(
        reporterId: string,
        query?: MyReviewReportsQueryDto
    ): Promise<MyReviewReportsResponseDto>;
}

export interface IGetAdminReviewStatisticsUseCase {
    execute(adminId: string): Promise<AdminReviewStatisticsDto>;
}

export interface IGetAdminReviewsUseCase {
    execute(
        adminId: string,
        query?: AdminReviewListQueryDto
    ): Promise<AdminReviewListResponseDto>;
}

export interface IGetAdminReviewDetailsUseCase {
    execute(
        adminId: string,
        reviewId: string
    ): Promise<AdminReviewDetailsDto>;
}

export interface IGetAdminReviewReportsUseCase {
    execute(
        adminId: string,
        query?: AdminReviewReportQueryDto
    ): Promise<AdminReviewReportListDto>;
}

export interface IDismissReviewReportUseCase {
    execute(
        adminId: string,
        reportId: string,
        dto: ResolveReviewReportDto
    ): Promise<ReviewReportDto>;
}

export interface IResolveReviewReportUseCase {
    execute(
        adminId: string,
        reportId: string,
        dto: ResolveReviewReportDto
    ): Promise<ReviewReportDto>;
}

export interface IHideMechanicReviewUseCase {
    execute(
        adminId: string,
        reviewId: string,
        dto: ModerateReviewDto
    ): Promise<ReviewModerationResultDto>;
}

export interface IRestoreMechanicReviewUseCase {
    execute(
        adminId: string,
        reviewId: string,
        dto: ModerateReviewDto
    ): Promise<ReviewModerationResultDto>;
}

export interface IGetReviewModerationHistoryUseCase {
    execute(
        adminId: string,
        reviewId: string,
        query?: ReviewModerationHistoryQueryDto
    ): Promise<ReviewModerationHistoryDto>;
}

