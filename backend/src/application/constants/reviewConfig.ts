import {
    REVIEW_EDIT_WINDOW_HOURS,
    REVIEW_EDIT_WINDOW_MS,
    REVIEW_MAX_COMMENT_LENGTH,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_RATING,
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    REVIEW_MIN_RATING,
    type FeedbackTag,
    type ReviewReportReason,
} from "../../domain/User/Types/ReviewTypes.js";

export {
    REVIEW_EDIT_WINDOW_HOURS,
    REVIEW_EDIT_WINDOW_MS,
    REVIEW_MAX_COMMENT_LENGTH,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_RATING,
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    REVIEW_MIN_RATING,
};

export const REVIEW_BAYESIAN_REFERENCE_RATING = 4.0;
export const REVIEW_BAYESIAN_CONFIDENCE_WEIGHT = 10;

export const REVIEW_DEFAULT_PAGE_LIMIT = 10;
export const REVIEW_MAX_PAGE_LIMIT = 50;
export const REVIEW_PREVIEW_MAX_LENGTH = 240;

export const REVIEW_SUBMISSION_RATE_LIMIT_MAX = 20;
export const REVIEW_SUBMISSION_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export const REVIEW_REPORT_RATE_LIMIT_MAX = 10;
export const REVIEW_REPORT_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH = 5;

export interface ReviewRateLimitConfig {
    maxAttempts: number;
    windowMs: number;
}

function resolveBoundedInt(
    rawValue: string | undefined,
    fallback: number,
    min: number,
    max: number
): number {
    if (!rawValue) {
        return fallback;
    }
    const parsed = Number(rawValue.trim());
    if (!Number.isFinite(parsed)) {
        return fallback;
    }
    const floored = Math.floor(parsed);
    if (floored < min || floored > max) {
        return fallback;
    }
    return floored;
}

export function resolveReviewRateLimitConfig(): ReviewRateLimitConfig {
    return {
        maxAttempts: resolveBoundedInt(
            process.env.REVIEW_RATE_LIMIT_MAX_ATTEMPTS,
            REVIEW_SUBMISSION_RATE_LIMIT_MAX,
            1,
            200
        ),
        windowMs: resolveBoundedInt(
            process.env.REVIEW_RATE_LIMIT_WINDOW_MS,
            REVIEW_SUBMISSION_RATE_LIMIT_WINDOW_MS,
            60_000,
            24 * 60 * 60 * 1000
        ),
    };
}

export function resolveReviewReportRateLimitConfig(): ReviewRateLimitConfig {
    return {
        maxAttempts: resolveBoundedInt(
            process.env.REVIEW_REPORT_RATE_LIMIT_MAX_ATTEMPTS,
            REVIEW_REPORT_RATE_LIMIT_MAX,
            1,
            200
        ),
        windowMs: resolveBoundedInt(
            process.env.REVIEW_REPORT_RATE_LIMIT_WINDOW_MS,
            REVIEW_REPORT_RATE_LIMIT_WINDOW_MS,
            60_000,
            24 * 60 * 60 * 1000
        ),
    };
}

export interface BayesianRankingConfig {
    referenceRating: number;
    confidenceWeight: number;
}

export const DEFAULT_BAYESIAN_RANKING_CONFIG: Readonly<BayesianRankingConfig> =
    Object.freeze({
        referenceRating: REVIEW_BAYESIAN_REFERENCE_RATING,
        confidenceWeight: REVIEW_BAYESIAN_CONFIDENCE_WEIGHT,
    });

export interface FeedbackTagMetadata {
    value: FeedbackTag;
    label: string;
    sentiment: "positive" | "constructive";
}

export const REVIEW_FEEDBACK_TAG_META: readonly FeedbackTagMetadata[] =
    Object.freeze([
        { value: "on_time", label: "On time", sentiment: "positive" },
        {
            value: "professional",
            label: "Professional",
            sentiment: "positive",
        },
        {
            value: "fair_pricing",
            label: "Fair pricing",
            sentiment: "positive",
        },
        {
            value: "good_communication",
            label: "Good communication",
            sentiment: "positive",
        },
        {
            value: "quality_service",
            label: "Quality service",
            sentiment: "positive",
        },
        {
            value: "accurate_diagnosis",
            label: "Accurate diagnosis",
            sentiment: "positive",
        },
        {
            value: "delayed_service",
            label: "Delayed service",
            sentiment: "constructive",
        },
        {
            value: "poor_communication",
            label: "Poor communication",
            sentiment: "constructive",
        },
        {
            value: "pricing_concerns",
            label: "Pricing concerns",
            sentiment: "constructive",
        },
        {
            value: "incomplete_repair",
            label: "Incomplete repair",
            sentiment: "constructive",
        },
        {
            value: "unprofessional_behaviour",
            label: "Unprofessional behaviour",
            sentiment: "constructive",
        },
        {
            value: "poor_service_quality",
            label: "Poor service quality",
            sentiment: "constructive",
        },
    ]);

export interface ReviewReportReasonMetadata {
    value: ReviewReportReason;
    label: string;
}

export const REVIEW_REPORT_REASON_META: readonly ReviewReportReasonMetadata[] =
    Object.freeze([
        { value: "abusive_language", label: "Abusive language" },
        { value: "spam", label: "Spam" },
        { value: "misleading_content", label: "Misleading content" },
        {
            value: "personal_information_exposure",
            label: "Personal information exposure",
        },
        { value: "harassment", label: "Harassment" },
        { value: "irrelevant_content", label: "Irrelevant content" },
        { value: "other", label: "Other" },
    ]);

