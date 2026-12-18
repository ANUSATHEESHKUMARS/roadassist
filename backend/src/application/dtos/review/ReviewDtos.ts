import type {
    FeedbackTag,
    RatingDistribution,
    ReviewModerationAction,
    ReviewReportReason,
    ReviewReportReporterRole,
    ReviewReportStatus,
    ReviewServiceType,
    ReviewStatus,
    StarValue,
} from "../../../domain/User/Types/ReviewTypes.js";

export type PublicReviewSortOption = "recent" | "highest" | "lowest";

export interface SubmitServiceReviewDto {
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: number;
    comment?: string | undefined;
    feedbackTags?: FeedbackTag[] | undefined;
}

export interface EditServiceReviewDto {
    rating?: number | undefined;
    comment?: string | null | undefined;
    feedbackTags?: FeedbackTag[] | null | undefined;
}

export interface ReviewMechanicInfoDto {
    mechanicId: string;
    fullName: string;
    workshopName?: string | undefined;
    serviceModel?: string | undefined;
}

export interface MechanicRatingSummaryDto {
    mechanicId: string;
    averageRating: number | null;
    totalRatings: number;
    hasRatings: boolean;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date | undefined;
}

export interface MechanicReviewDto {
    id: string;
    mechanicId: string;
    customerId: string;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string | undefined;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    isEdited: boolean;
    editedAt?: Date | undefined;
    canEdit: boolean;
    editExpiresAt?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
}

export interface PublicMechanicReviewDto {
    id: string;
    mechanicId: string;
    reviewerDisplayName: string;
    serviceType: ReviewServiceType;
    rating: StarValue;
    comment?: string | undefined;
    feedbackTags: FeedbackTag[];
    isEdited: boolean;
    editedAt?: Date | undefined;
    createdAt: Date;
}

export interface ServiceReviewEligibilityDto {
    eligible: boolean;
    reason?: string | undefined;
    reasonCode?: string | undefined;
    hasReview: boolean;
    existingReview?: MechanicReviewDto | undefined;
    canEdit: boolean;
    editExpiresAt?: Date | undefined;
    serviceType: ReviewServiceType;
    serviceId: string;
    completedAt?: Date | undefined;
    mechanic?: ReviewMechanicInfoDto | undefined;
}

export interface ReviewMutationResponseDto {
    review: MechanicReviewDto;
    summary: MechanicRatingSummaryDto;
}

export interface PublishedMechanicReviewsQueryDto {
    mechanicId: string;
    page?: number | undefined;
    limit?: number | undefined;
    rating?: StarValue | undefined;
    serviceType?: ReviewServiceType | undefined;
    sortBy?: PublicReviewSortOption | undefined;
}

export interface ReviewPaginationDto {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
}

export interface PublishedMechanicReviewsResponseDto {
    mechanic: ReviewMechanicInfoDto;
    summary: MechanicRatingSummaryDto;
    reviews: PublicMechanicReviewDto[];
    pagination: ReviewPaginationDto;
}

export interface MechanicReviewDashboardDto {
    averageRating: number | null;
    totalRatings: number;
    hasRatings: boolean;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date | undefined;
    totalPublishedWrittenReviews: number;
    submittedReportsCount: number;
    openReportsCount: number;
    recentReviews: PublicMechanicReviewDto[];
}

export interface MechanicOwnReviewsQueryDto {
    page?: number | undefined;
    limit?: number | undefined;
    rating?: StarValue | undefined;
    serviceType?: ReviewServiceType | undefined;
    writtenOnly?: boolean | undefined;
    sortBy?: PublicReviewSortOption | undefined;
}

export interface MechanicOwnReviewsResponseDto {
    summary: MechanicRatingSummaryDto;
    reviews: PublicMechanicReviewDto[];
    pagination: ReviewPaginationDto;
}

export interface SubmitReviewReportDto {
    reviewId: string;
    reason: ReviewReportReason;
    details?: string | undefined;
}

export interface ReviewReportDto {
    reportId: string;
    reviewId: string;
    reason: ReviewReportReason;
    details?: string | undefined;
    status: ReviewReportStatus;
    submittedAt: Date;
    resolvedAt?: Date | undefined;
    resolutionOutcome?: string | undefined;
}

export interface MyReviewReportsQueryDto {
    page?: number | undefined;
    limit?: number | undefined;
    status?: ReviewReportStatus | "all" | undefined;
}

export interface MyReviewReportsResponseDto {
    reports: ReviewReportDto[];
    pagination: ReviewPaginationDto;
}

export interface AdminReviewStatisticsDto {
    totalReviews: number;
    publishedReviews: number;
    hiddenReviews: number;
    totalReports: number;
    openReports: number;
    dismissedReports: number;
    actionTakenReports: number;
}

export type AdminReviewSortOption =
    | "newest"
    | "oldest"
    | "highest_rating"
    | "lowest_rating";

export interface AdminReviewListQueryDto {
    page?: number | undefined;
    limit?: number | undefined;
    mechanicId?: string | undefined;
    customerId?: string | undefined;
    rating?: StarValue | undefined;
    serviceType?: ReviewServiceType | "all" | undefined;
    status?: ReviewStatus | "all" | undefined;
    hasOpenReports?: boolean | undefined;
    fromDate?: string | undefined;
    toDate?: string | undefined;
    search?: string | undefined;
    sortBy?: AdminReviewSortOption | undefined;
}

export interface AdminReviewActorIdentityDto {
    userId: string;
    fullName: string;
}

export interface AdminReviewListItemDto {
    id: string;
    mechanic: AdminReviewActorIdentityDto & {
        workshopName?: string | undefined;
    };
    customer: AdminReviewActorIdentityDto;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string | undefined;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    openReportsCount: number;
    isEdited: boolean;
    editedAt?: Date | undefined;
    moderationReason?: string | undefined;
    moderatedAt?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
}

export interface AdminReviewListResponseDto {
    reviews: AdminReviewListItemDto[];
    pagination: ReviewPaginationDto;
}

export interface AdminReviewReportSummaryItemDto {
    reportId: string;
    reporterId: string;
    reporterName: string;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string | undefined;
    status: ReviewReportStatus;
    submittedAt: Date;
    resolvedBy?: string | undefined;
    resolvedAt?: Date | undefined;
    resolutionNote?: string | undefined;
}

export interface AdminReviewModerationHistoryItemDto {
    action: ReviewModerationAction;
    previousStatus: ReviewStatus;
    newStatus: ReviewStatus;
    moderatedBy: string;
    moderatedByName?: string | undefined;
    reason: string;
    moderatedAt: Date;
    associatedReportId?: string | undefined;
}

export interface AdminReviewDetailsDto {
    id: string;
    customer: AdminReviewActorIdentityDto;
    mechanic: AdminReviewActorIdentityDto & {
        workshopName?: string | undefined;
        serviceModel?: string | undefined;
    };
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string | undefined;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    isEdited: boolean;
    editedAt?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
    reportsSummary: {
        totalShown: number;
        openCount: number;
        items: AdminReviewReportSummaryItemDto[];
    };
    moderationHistory: AdminReviewModerationHistoryItemDto[];
}

export interface AdminReviewReportQueryDto {
    page?: number | undefined;
    limit?: number | undefined;
    status?: ReviewReportStatus | "all" | undefined;
    reason?: ReviewReportReason | "all" | undefined;
    mechanicId?: string | undefined;
    reviewId?: string | undefined;
    reporterRole?: ReviewReportReporterRole | "all" | undefined;
    fromDate?: string | undefined;
    toDate?: string | undefined;
}

export interface AdminReviewReportItemDto {
    reportId: string;
    reviewId: string;
    reviewStatus?: ReviewStatus | undefined;
    reviewRating?: StarValue | undefined;
    reviewComment?: string | undefined;
    reporter: {
        userId: string;
        fullName: string;
        role: ReviewReportReporterRole;
    };
    mechanic: AdminReviewActorIdentityDto;
    reason: ReviewReportReason;
    details?: string | undefined;
    status: ReviewReportStatus;
    submittedAt: Date;
    resolvedBy?: string | undefined;
    resolvedAt?: Date | undefined;
    resolutionNote?: string | undefined;
}

export interface AdminReviewReportListDto {
    reports: AdminReviewReportItemDto[];
    pagination: ReviewPaginationDto;
}

export interface ResolveReviewReportDto {
    reason: string;
}

export interface ModerateReviewDto {
    reason: string;
    associatedReportId?: string | undefined;
}

export interface ReviewModerationResultDto {
    reviewId: string;
    status: ReviewStatus;
    moderatedBy: string;
    moderatedAt: Date;
    moderationReason: string;
    associatedReportId?: string | undefined;
    associatedReportStatus?: ReviewReportStatus | undefined;
    summary: MechanicRatingSummaryDto;
}

export interface ReviewModerationHistoryQueryDto {
    page?: number | undefined;
    limit?: number | undefined;
}

export interface ReviewModerationHistoryDto {
    reviewId: string;
    currentStatus: ReviewStatus;
    history: AdminReviewModerationHistoryItemDto[];
    pagination: ReviewPaginationDto;
}

