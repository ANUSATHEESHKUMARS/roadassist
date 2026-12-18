import type { MechanicServiceModel } from "@/types/mechanic/common";

export const REVIEW_MIN_RATING = 1;
export const REVIEW_MAX_RATING = 5;
export const REVIEW_MAX_COMMENT_LENGTH = 1000;
export const REVIEW_MAX_REPORT_DETAILS_LENGTH = 500;
export const REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH = 5;
export const REVIEW_MAX_MODERATION_REASON_LENGTH = 500;

export const STAR_VALUES = [1, 2, 3, 4, 5] as const;
export type StarValue = (typeof STAR_VALUES)[number];

export const REVIEW_SERVICE_TYPES = ["scheduled", "emergency"] as const;
export type ReviewServiceType = (typeof REVIEW_SERVICE_TYPES)[number];

export const REVIEW_STATUSES = ["published", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_REPORT_STATUSES = [
    "open",
    "dismissed",
    "action_taken",
] as const;
export type ReviewReportStatus = (typeof REVIEW_REPORT_STATUSES)[number];

export const REVIEW_REPORT_REPORTER_ROLES = ["user", "mechanic"] as const;
export type ReviewReportReporterRole =
    (typeof REVIEW_REPORT_REPORTER_ROLES)[number];

export const REVIEW_REPORT_REASONS = [
    "abusive_language",
    "spam",
    "misleading_content",
    "personal_information_exposure",
    "harassment",
    "irrelevant_content",
    "other",
] as const;
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number];

export const POSITIVE_FEEDBACK_TAGS = [
    "on_time",
    "professional",
    "fair_pricing",
    "good_communication",
    "quality_service",
    "accurate_diagnosis",
] as const;
export type PositiveFeedbackTag = (typeof POSITIVE_FEEDBACK_TAGS)[number];

export const CONSTRUCTIVE_FEEDBACK_TAGS = [
    "delayed_service",
    "poor_communication",
    "pricing_concerns",
    "incomplete_repair",
    "unprofessional_behaviour",
    "poor_service_quality",
] as const;
export type ConstructiveFeedbackTag =
    (typeof CONSTRUCTIVE_FEEDBACK_TAGS)[number];

export const REVIEW_FEEDBACK_TAGS = [
    ...POSITIVE_FEEDBACK_TAGS,
    ...CONSTRUCTIVE_FEEDBACK_TAGS,
] as const;
export type FeedbackTag = (typeof REVIEW_FEEDBACK_TAGS)[number];

export const DISCOVERY_SORT_OPTIONS = [
    "recommended",
    "highest_rated",
    "nearest",
    "most_ratings",
    "experience",
] as const;
export type DiscoverySortOption = (typeof DISCOVERY_SORT_OPTIONS)[number];

export const PUBLIC_REVIEW_SORT_OPTIONS = [
    "recent",
    "highest",
    "lowest",
] as const;
export type PublicReviewSortOption =
    (typeof PUBLIC_REVIEW_SORT_OPTIONS)[number];

export const ADMIN_REVIEW_SORT_OPTIONS = [
    "newest",
    "oldest",
    "highest_rating",
    "lowest_rating",
] as const;
export type AdminReviewSortOption =
    (typeof ADMIN_REVIEW_SORT_OPTIONS)[number];

export const REVIEW_MODERATION_ACTIONS = ["hidden", "restored"] as const;
export type ReviewModerationAction =
    (typeof REVIEW_MODERATION_ACTIONS)[number];

export interface RatingDistribution {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
}

export interface ReviewMechanicInfo {
    mechanicId: string;
    fullName: string;
    workshopName?: string;
    serviceModel?: MechanicServiceModel | string;
}

export interface MechanicRatingSummary {
    mechanicId: string;
    averageRating: number | null;
    totalRatings: number;
    hasRatings: boolean;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: string;
}

export interface MechanicReview {
    id: string;
    mechanicId: string;
    customerId: string;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    isEdited: boolean;
    editedAt?: string;
    canEdit: boolean;
    editExpiresAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface PublicMechanicReview {
    id: string;
    mechanicId: string;
    reviewerDisplayName: string;
    serviceType: ReviewServiceType;
    rating: StarValue;
    comment?: string;
    feedbackTags: FeedbackTag[];
    isEdited: boolean;
    editedAt?: string;
    createdAt: string;
}

export interface ServiceReviewEligibility {
    eligible: boolean;
    reason?: string;
    reasonCode?: string;
    hasReview: boolean;
    existingReview?: MechanicReview;
    canEdit: boolean;
    editExpiresAt?: string;
    serviceType: ReviewServiceType;
    serviceId: string;
    completedAt?: string;
    mechanic?: ReviewMechanicInfo;
}

export interface SubmitServiceReviewPayload {
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string;
    feedbackTags?: FeedbackTag[];
}

export interface EditServiceReviewPayload {
    rating?: StarValue;
    comment?: string | null;
    feedbackTags?: FeedbackTag[] | null;
}

export interface ReviewMutationResponse {
    review: MechanicReview;
    summary: MechanicRatingSummary;
}

export interface ReviewPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
}

export interface PublishedMechanicReviewsQuery {
    page?: number;
    limit?: number;
    rating?: StarValue;
    serviceType?: ReviewServiceType;
    sortBy?: PublicReviewSortOption;
}

export interface PublishedMechanicReviewsResponse {
    mechanic: ReviewMechanicInfo;
    summary: MechanicRatingSummary;
    reviews: PublicMechanicReview[];
    pagination: ReviewPagination;
}

export interface MechanicReviewDashboard {
    averageRating: number | null;
    totalRatings: number;
    hasRatings: boolean;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: string;
    totalPublishedWrittenReviews: number;
    submittedReportsCount: number;
    openReportsCount: number;
    recentReviews: PublicMechanicReview[];
}

export interface MechanicOwnReviewsQuery {
    page?: number;
    limit?: number;
    rating?: StarValue;
    serviceType?: ReviewServiceType;
    writtenOnly?: boolean;
    sortBy?: PublicReviewSortOption;
}

export interface MechanicOwnReviewsResponse {
    summary: MechanicRatingSummary;
    reviews: PublicMechanicReview[];
    pagination: ReviewPagination;
}

export interface SubmitReviewReportPayload {
    reason: ReviewReportReason;
    details?: string;
}

export interface ReviewReportItem {
    reportId: string;
    reviewId: string;
    reason: ReviewReportReason;
    details?: string;
    status: ReviewReportStatus;
    submittedAt: string;
    resolvedAt?: string;
    resolutionOutcome?: string;
}

export interface MyReviewReportsQuery {
    page?: number;
    limit?: number;
    status?: ReviewReportStatus | "all";
}

export interface MyReviewReportsResponse {
    reports: ReviewReportItem[];
    pagination: ReviewPagination;
}

export interface AdminReviewStatistics {
    totalReviews: number;
    publishedReviews: number;
    hiddenReviews: number;
    totalReports: number;
    openReports: number;
    dismissedReports: number;
    actionTakenReports: number;
}

export interface AdminReviewListQuery {
    page?: number;
    limit?: number;
    mechanicId?: string;
    customerId?: string;
    rating?: StarValue;
    serviceType?: ReviewServiceType | "all";
    status?: ReviewStatus | "all";
    hasOpenReports?: boolean;
    fromDate?: string;
    toDate?: string;
    search?: string;
    sortBy?: AdminReviewSortOption;
}

export interface AdminReviewActorIdentity {
    userId: string;
    fullName: string;
}

export interface AdminReviewListItem {
    id: string;
    mechanic: AdminReviewActorIdentity & {
        workshopName?: string;
    };
    customer: AdminReviewActorIdentity;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    openReportsCount: number;
    isEdited: boolean;
    editedAt?: string;
    moderationReason?: string;
    moderatedAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface AdminReviewListResponse {
    reviews: AdminReviewListItem[];
    pagination: ReviewPagination;
}

export interface AdminReviewReportSummaryItem {
    reportId: string;
    reporterId: string;
    reporterName: string;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string;
    status: ReviewReportStatus;
    submittedAt: string;
    resolvedBy?: string;
    resolvedAt?: string;
    resolutionNote?: string;
}

export interface AdminReviewModerationHistoryItem {
    action: ReviewModerationAction;
    previousStatus: ReviewStatus;
    newStatus: ReviewStatus;
    moderatedBy: string;
    moderatedByName?: string;
    reason: string;
    moderatedAt: string;
    associatedReportId?: string;
}

export interface AdminReviewDetails {
    id: string;
    customer: AdminReviewActorIdentity;
    mechanic: AdminReviewActorIdentity & {
        workshopName?: string;
        serviceModel?: string;
    };
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    isEdited: boolean;
    editedAt?: string;
    createdAt: string;
    updatedAt: string;
    reportsSummary: {
        totalShown: number;
        openCount: number;
        items: AdminReviewReportSummaryItem[];
    };
    moderationHistory: AdminReviewModerationHistoryItem[];
}

export interface AdminReviewReportQuery {
    page?: number;
    limit?: number;
    status?: ReviewReportStatus | "all";
    reason?: ReviewReportReason | "all";
    mechanicId?: string;
    reviewId?: string;
    reporterRole?: ReviewReportReporterRole | "all";
    fromDate?: string;
    toDate?: string;
}

export interface AdminReviewReportItem {
    reportId: string;
    reviewId: string;
    reviewStatus?: ReviewStatus;
    reviewRating?: StarValue;
    reviewComment?: string;
    reporter: {
        userId: string;
        fullName: string;
        role: ReviewReportReporterRole;
    };
    mechanic: AdminReviewActorIdentity;
    reason: ReviewReportReason;
    details?: string;
    status: ReviewReportStatus;
    submittedAt: string;
    resolvedBy?: string;
    resolvedAt?: string;
    resolutionNote?: string;
}

export interface AdminReviewReportListResponse {
    reports: AdminReviewReportItem[];
    pagination: ReviewPagination;
}

export interface ResolveReviewReportPayload {
    reason: string;
}

export interface ModerateReviewPayload {
    reason: string;
    associatedReportId?: string;
}

export interface ReviewModerationResult {
    reviewId: string;
    status: ReviewStatus;
    moderatedBy: string;
    moderatedAt: string;
    moderationReason: string;
    associatedReportId?: string;
    associatedReportStatus?: ReviewReportStatus;
    summary: MechanicRatingSummary;
}

export interface ReviewModerationHistoryQuery {
    page?: number;
    limit?: number;
}

export interface ReviewModerationHistoryResponse {
    reviewId: string;
    currentStatus: ReviewStatus;
    history: AdminReviewModerationHistoryItem[];
    pagination: ReviewPagination;
}

export interface DiscoveredMechanicRatingSummary {
    averageRating: number | null;
    totalRatings: number;
    hasRatings: boolean;
}

export interface DiscoveredMechanicRecentReview {
    id: string;
    reviewerDisplayName: string;
    rating: StarValue;
    comment: string;
    createdAt: string;
}

