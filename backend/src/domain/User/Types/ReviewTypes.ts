export const REVIEW_MIN_RATING = 1;
export const REVIEW_MAX_RATING = 5;
export const REVIEW_MAX_COMMENT_LENGTH = 1000;
export const REVIEW_EDIT_WINDOW_HOURS = 7 * 24;
export const REVIEW_EDIT_WINDOW_MS = REVIEW_EDIT_WINDOW_HOURS * 60 * 60 * 1000;
export const REVIEW_MAX_REPORT_DETAILS_LENGTH = 500;
export const REVIEW_MAX_MODERATION_REASON_LENGTH = 500;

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

export const REVIEW_MODERATION_ACTIONS = ["hidden", "restored"] as const;
export type ReviewModerationAction =
    (typeof REVIEW_MODERATION_ACTIONS)[number];

export const STAR_VALUES = [1, 2, 3, 4, 5] as const;
export type StarValue = (typeof STAR_VALUES)[number];

export interface RatingDistribution {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
}

export interface ReviewModerationHistoryEntry {
    action: ReviewModerationAction;
    previousStatus: ReviewStatus;
    newStatus: ReviewStatus;
    moderatedBy: string;
    reason: string;
    moderatedAt: Date;
    associatedReportId?: string | undefined;
}

export function createEmptyRatingDistribution(): RatingDistribution {
    return {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0,
    };
}

export function isReviewServiceType(value: unknown): value is ReviewServiceType {
    return (
        typeof value === "string" &&
        (REVIEW_SERVICE_TYPES as readonly string[]).includes(value)
    );
}

export function isReviewStatus(value: unknown): value is ReviewStatus {
    return (
        typeof value === "string" &&
        (REVIEW_STATUSES as readonly string[]).includes(value)
    );
}

export function isReviewReportStatus(
    value: unknown
): value is ReviewReportStatus {
    return (
        typeof value === "string" &&
        (REVIEW_REPORT_STATUSES as readonly string[]).includes(value)
    );
}

export function isReviewReportReporterRole(
    value: unknown
): value is ReviewReportReporterRole {
    return (
        typeof value === "string" &&
        (REVIEW_REPORT_REPORTER_ROLES as readonly string[]).includes(value)
    );
}

export function isReviewReportReason(
    value: unknown
): value is ReviewReportReason {
    return (
        typeof value === "string" &&
        (REVIEW_REPORT_REASONS as readonly string[]).includes(value)
    );
}

export function isFeedbackTag(value: unknown): value is FeedbackTag {
    return (
        typeof value === "string" &&
        (REVIEW_FEEDBACK_TAGS as readonly string[]).includes(value)
    );
}

export function isDiscoverySortOption(
    value: unknown
): value is DiscoverySortOption {
    return (
        typeof value === "string" &&
        (DISCOVERY_SORT_OPTIONS as readonly string[]).includes(value)
    );
}

