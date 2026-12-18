import axios from "axios";
import { getApiErrorCode, getApiErrorMessage } from "@/api/apiError";
import type {
    AdminReviewSortOption,
    DiscoverySortOption,
    FeedbackTag,
    PublicReviewSortOption,
    RatingDistribution,
    ReviewModerationAction,
    ReviewReportReason,
    ReviewReportStatus,
    ReviewServiceType,
    ReviewStatus,
} from "@/types/review";

export const EMPTY_RATING_DISTRIBUTION: RatingDistribution = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
};

export const FEEDBACK_TAG_LABELS: Record<FeedbackTag, string> = {
    on_time: "On Time",
    professional: "Professional",
    fair_pricing: "Fair Pricing",
    good_communication: "Good Communication",
    quality_service: "Quality Service",
    accurate_diagnosis: "Accurate Diagnosis",
    delayed_service: "Delayed Service",
    poor_communication: "Poor Communication",
    pricing_concerns: "Pricing Concerns",
    incomplete_repair: "Incomplete Repair",
    unprofessional_behaviour: "Unprofessional Behaviour",
    poor_service_quality: "Poor Service Quality",
};

export const REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
    abusive_language: "Abusive language",
    spam: "Spam",
    misleading_content: "Misleading content",
    personal_information_exposure: "Personal information exposure",
    harassment: "Harassment",
    irrelevant_content: "Irrelevant content",
    other: "Other",
};

export const DISCOVERY_SORT_LABELS: Record<DiscoverySortOption, string> = {
    recommended: "Recommended",
    highest_rated: "Highest rated",
    nearest: "Nearest",
    most_ratings: "Most ratings",
    experience: "Experience",
};

export const PUBLIC_REVIEW_SORT_LABELS: Record<PublicReviewSortOption, string> = {
    recent: "Most Recent",
    highest: "Highest Rating",
    lowest: "Lowest Rating",
};

export const ADMIN_REVIEW_SORT_LABELS: Record<AdminReviewSortOption, string> = {
    newest: "Newest First",
    oldest: "Oldest First",
    highest_rating: "Highest Rating",
    lowest_rating: "Lowest Rating",
};

export const REVIEW_SERVICE_TYPE_LABELS: Record<ReviewServiceType, string> = {
    scheduled: "Scheduled Service",
    emergency: "Emergency Assistance",
};

export const REVIEW_STATUS_META: Record<
    ReviewStatus,
    { label: string; badgeClass: string }
> = {
    published: {
        label: "Published",
        badgeClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    hidden: {
        label: "Hidden",
        badgeClass: "bg-destructive/10 text-destructive border-destructive/20",
    },
};

export const REVIEW_REPORT_STATUS_META: Record<
    ReviewReportStatus,
    { label: string; badgeClass: string }
> = {
    open: {
        label: "Open",
        badgeClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    dismissed: {
        label: "Dismissed",
        badgeClass: "bg-muted text-muted-foreground border-border",
    },
    action_taken: {
        label: "Action Taken",
        badgeClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
};

export const MODERATION_ACTION_META: Record<
    ReviewModerationAction,
    { label: string; badgeClass: string }
> = {
    hidden: {
        label: "Hidden",
        badgeClass: "bg-destructive/10 text-destructive border-destructive/20",
    },
    restored: {
        label: "Restored",
        badgeClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
};

export function formatAverageRating(averageRating: number | null): string {
    if (averageRating === null || !Number.isFinite(averageRating)) {
        return "—";
    }
    return averageRating.toFixed(1);
}

export function formatRatingCountLabel(totalRatings: number): string {
    if (totalRatings <= 0) return "No ratings yet";
    return totalRatings === 1 ? "1 rating" : `${totalRatings} ratings`;
}

export function isEditWindowActive(
    canEdit: boolean,
    editExpiresAt?: string
): boolean {
    if (!canEdit) return false;
    if (!editExpiresAt) return true;
    const expiryMs = new Date(editExpiresAt).getTime();
    if (Number.isNaN(expiryMs)) return canEdit;
    return expiryMs > Date.now();
}

const REVIEW_ERROR_CODE_MESSAGES: Record<string, string> = {
    DUPLICATE_SERVICE_REVIEW:
        "A review has already been submitted for this service.",
    REVIEW_EDIT_WINDOW_EXPIRED:
        "The 7-day editing window for this review has expired.",
    REVIEW_HIDDEN_NOT_EDITABLE:
        "This review has been hidden by moderation and cannot be edited.",
    REVIEW_NOT_PUBLISHED:
        "This review is no longer published and cannot be reported.",
    SELF_REVIEW_REPORT_FORBIDDEN:
        "You cannot report your own review.",
    MECHANIC_REPORT_OWNERSHIP_FORBIDDEN:
        "You can only report reviews written for your mechanic profile.",
    DUPLICATE_REVIEW_REPORT:
        "You have already reported this review.",
    REVIEW_RATE_LIMITED:
        "Too many review actions right now. Please wait before trying again.",
    REVIEW_REPORT_RATE_LIMITED:
        "You have reached the hourly report limit. Please try again later.",
    REVIEW_RATE_LIMITER_UNAVAILABLE:
        "Review service is temporarily unavailable. Please try again shortly.",
    REVIEW_REPORT_RATE_LIMITER_UNAVAILABLE:
        "Review reporting is temporarily unavailable. Please try again shortly.",
    REVIEW_ALREADY_HIDDEN:
        "This review has already been hidden by another administrator.",
    REVIEW_ALREADY_PUBLISHED:
        "This review has already been restored and published.",
    REVIEW_REPORT_ALREADY_RESOLVED:
        "This report was already resolved. Refreshing latest status.",
    REVIEW_NOT_HIDDEN:
        "Only reports linked to an already hidden review can be marked action taken.",
    ADMIN_SUBSCRIPTION_REQUIRED:
        "An active Admin subscription is required to moderate reviews.",
};

export function getReviewErrorMessage(error: unknown): string {
    const code = getApiErrorCode(error);
    if (code && REVIEW_ERROR_CODE_MESSAGES[code]) {
        return REVIEW_ERROR_CODE_MESSAGES[code];
    }

    if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        if (status === 429) {
            return "Too many requests. Please wait a moment and try again.";
        }
        if (status === 503) {
            return "Service is temporarily unavailable. Please try again shortly.";
        }
        if (!error.response) {
            return "Network error. Please check your connection and try again.";
        }
    }

    return getApiErrorMessage(error);
}

export interface ReviewApiEnvelope<T> {
    success: boolean;
    message?: string;
    data: T;
}

export function unwrapReviewEnvelope<T>(
    payload: unknown,
    operation: string
): T {
    if (!payload || typeof payload !== "object") {
        throw new Error(`Invalid response format received for ${operation}.`);
    }
    const record = payload as Partial<ReviewApiEnvelope<T>>;
    if (record.success !== true || record.data === undefined) {
        throw new Error(
            typeof record.message === "string" && record.message.trim().length > 0
                ? record.message
                : `Unexpected failure response received for ${operation}.`
        );
    }
    return record.data;
}

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidObjectIdFormat(value: string): boolean {
    return OBJECT_ID_REGEX.test(value.trim());
}

export function isRequestAborted(error: unknown): boolean {
    if (axios.isCancel(error)) {
        return true;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
        return true;
    }
    if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: unknown }).code === "ERR_CANCELED"
    ) {
        return true;
    }
    return false;
}

