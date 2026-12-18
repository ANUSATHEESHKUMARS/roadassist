import { DomainError } from "../../domain/errors/DomainError.js";
import {
    DISCOVERY_SORT_OPTIONS,
    isDiscoverySortOption,
    isFeedbackTag,
    isReviewReportReason,
    isReviewReportReporterRole,
    isReviewReportStatus,
    isReviewServiceType,
    isReviewStatus,
    REVIEW_FEEDBACK_TAGS,
    REVIEW_MAX_COMMENT_LENGTH,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_RATING,
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    REVIEW_MIN_RATING,
    REVIEW_REPORT_REASONS,
    REVIEW_REPORT_REPORTER_ROLES,
    REVIEW_REPORT_STATUSES,
    REVIEW_SERVICE_TYPES,
    REVIEW_STATUSES,
    type DiscoverySortOption,
    type FeedbackTag,
    type ReviewReportReason,
    type ReviewReportReporterRole,
    type ReviewReportStatus,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../../domain/User/Types/ReviewTypes.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import {
    getIndiaDayRange,
    parseIndiaDateKeyToDate,
} from "../../shared/utils/timezone.js";
import {
    REVIEW_DEFAULT_PAGE_LIMIT,
    REVIEW_MAX_PAGE_LIMIT,
    REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH,
} from "../constants/reviewConfig.js";
import type {
    AdminReviewSortOption,
    EditServiceReviewDto,
    PublicReviewSortOption,
    SubmitServiceReviewDto,
} from "../dtos/review/ReviewDtos.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const FORBIDDEN_DOMAIN_ERROR_CODES = new Set([
    "MECHANIC_SELF_REVIEW_FORBIDDEN",
    "REVIEW_OWNERSHIP_FORBIDDEN",
    "HIDDEN_REVIEW_EDIT_FORBIDDEN",
]);

const CONFLICT_DOMAIN_ERROR_CODES = new Set([
    "DUPLICATE_SERVICE_REVIEW",
    "DUPLICATE_REVIEW_REPORT",
    "REVIEW_ALREADY_HIDDEN",
    "REVIEW_ALREADY_PUBLISHED",
    "REVIEW_REPORT_ALREADY_RESOLVED",
]);

export function translateReviewDomainError(error: unknown): never {
    if (error instanceof DomainError) {
        if (FORBIDDEN_DOMAIN_ERROR_CODES.has(error.code)) {
            throw new ForbiddenError(error.message, error.code);
        }
        if (CONFLICT_DOMAIN_ERROR_CODES.has(error.code)) {
            throw new ResourceConflictError(error.message, error.code);
        }
        throw new BadRequest(error.message, error.code);
    }

    throw error;
}

export class ReviewValidator {
    static validateObjectId(rawId: unknown, fieldLabel: string): string {
        if (typeof rawId !== "string" || !OBJECT_ID_REGEX.test(rawId.trim())) {
            throw new BadRequest(
                `Invalid ${fieldLabel} format`,
                "INVALID_OBJECT_ID"
            );
        }
        return rawId.trim();
    }

    static validateServiceType(rawType: unknown): ReviewServiceType {
        if (typeof rawType !== "string") {
            throw new BadRequest(
                `Invalid serviceType. Allowed values: ${REVIEW_SERVICE_TYPES.join(", ")}`,
                "INVALID_REVIEW_SERVICE_TYPE"
            );
        }
        const normalized = rawType.trim().toLowerCase();
        if (!isReviewServiceType(normalized)) {
            throw new BadRequest(
                `Invalid serviceType. Allowed values: ${REVIEW_SERVICE_TYPES.join(", ")}`,
                "INVALID_REVIEW_SERVICE_TYPE"
            );
        }
        return normalized;
    }

    static validateStarRating(rawRating: unknown): StarValue {
        if (
            typeof rawRating !== "number" ||
            !Number.isFinite(rawRating) ||
            !Number.isSafeInteger(rawRating) ||
            rawRating < REVIEW_MIN_RATING ||
            rawRating > REVIEW_MAX_RATING
        ) {
            throw new BadRequest(
                `Rating must be an integer between ${REVIEW_MIN_RATING} and ${REVIEW_MAX_RATING}`,
                "INVALID_REVIEW_RATING"
            );
        }
        return rawRating as StarValue;
    }

    static validateOptionalComment(rawComment: unknown): string | undefined {
        if (rawComment === undefined || rawComment === null) {
            return undefined;
        }
        if (typeof rawComment !== "string") {
            throw new BadRequest(
                "Comment must be a string",
                "INVALID_REVIEW_COMMENT"
            );
        }
        const trimmed = rawComment.trim();
        if (trimmed.length === 0) {
            return undefined;
        }
        if (trimmed.length > REVIEW_MAX_COMMENT_LENGTH) {
            throw new BadRequest(
                `Comment cannot exceed ${REVIEW_MAX_COMMENT_LENGTH} characters`,
                "REVIEW_COMMENT_TOO_LONG"
            );
        }
        return trimmed;
    }

    static validateOptionalFeedbackTags(rawTags: unknown): FeedbackTag[] {
        if (rawTags === undefined || rawTags === null) {
            return [];
        }
        if (!Array.isArray(rawTags)) {
            throw new BadRequest(
                "feedbackTags must be an array",
                "INVALID_FEEDBACK_TAGS"
            );
        }

        const seen = new Set<FeedbackTag>();
        const validated: FeedbackTag[] = [];

        for (const item of rawTags) {
            if (typeof item !== "string") {
                throw new BadRequest(
                    "Each feedback tag must be a string",
                    "INVALID_FEEDBACK_TAG"
                );
            }
            const trimmed = item.trim();
            if (!isFeedbackTag(trimmed)) {
                throw new BadRequest(
                    `Unsupported feedback tag '${trimmed}'. Allowed tags: ${REVIEW_FEEDBACK_TAGS.join(", ")}`,
                    "UNSUPPORTED_FEEDBACK_TAG"
                );
            }
            if (seen.has(trimmed)) {
                throw new BadRequest(
                    `Duplicate feedback tag '${trimmed}' is not allowed`,
                    "DUPLICATE_FEEDBACK_TAG"
                );
            }
            seen.add(trimmed);
            validated.push(trimmed);
        }

        return validated;
    }

    static validateReviewStatus(rawStatus: unknown): ReviewStatus {
        if (typeof rawStatus !== "string") {
            throw new BadRequest(
                `Invalid review status. Allowed values: ${REVIEW_STATUSES.join(", ")}`,
                "INVALID_REVIEW_STATUS"
            );
        }
        const normalized = rawStatus.trim().toLowerCase();
        if (!isReviewStatus(normalized)) {
            throw new BadRequest(
                `Invalid review status. Allowed values: ${REVIEW_STATUSES.join(", ")}`,
                "INVALID_REVIEW_STATUS"
            );
        }
        return normalized;
    }

    static validateReportReason(rawReason: unknown): ReviewReportReason {
        if (typeof rawReason !== "string") {
            throw new BadRequest(
                `Invalid report reason. Allowed values: ${REVIEW_REPORT_REASONS.join(", ")}`,
                "INVALID_REPORT_REASON"
            );
        }
        const normalized = rawReason.trim().toLowerCase();
        if (!isReviewReportReason(normalized)) {
            throw new BadRequest(
                `Invalid report reason. Allowed values: ${REVIEW_REPORT_REASONS.join(", ")}`,
                "INVALID_REPORT_REASON"
            );
        }
        return normalized;
    }

    static validateOptionalReportDetails(
        rawDetails: unknown
    ): string | undefined {
        if (rawDetails === undefined || rawDetails === null) {
            return undefined;
        }
        if (typeof rawDetails !== "string") {
            throw new BadRequest(
                "Report details must be a string",
                "INVALID_REPORT_DETAILS"
            );
        }
        const trimmed = rawDetails.trim();
        if (trimmed.length === 0) {
            return undefined;
        }
        if (trimmed.length > REVIEW_MAX_REPORT_DETAILS_LENGTH) {
            throw new BadRequest(
                `Report details cannot exceed ${REVIEW_MAX_REPORT_DETAILS_LENGTH} characters`,
                "REPORT_DETAILS_TOO_LONG"
            );
        }
        return trimmed;
    }

    static validateRequiredModerationReason(rawReason: unknown): string {
        if (typeof rawReason !== "string") {
            throw new BadRequest(
                "Moderation reason is required",
                "INVALID_MODERATION_REASON"
            );
        }
        const trimmed = rawReason.trim();
        if (trimmed.length === 0) {
            throw new BadRequest(
                "Moderation reason cannot be empty",
                "INVALID_MODERATION_REASON"
            );
        }
        if (trimmed.length > REVIEW_MAX_MODERATION_REASON_LENGTH) {
            throw new BadRequest(
                `Moderation reason cannot exceed ${REVIEW_MAX_MODERATION_REASON_LENGTH} characters`,
                "MODERATION_REASON_TOO_LONG"
            );
        }
        return trimmed;
    }

    static validatePagination(
        rawPage: unknown,
        rawLimit: unknown
    ): { page: number; limit: number } {
        let page = 1;
        if (rawPage !== undefined && rawPage !== null && rawPage !== "") {
            const parsedPage = Number(rawPage);
            if (!Number.isSafeInteger(parsedPage) || parsedPage < 1) {
                throw new BadRequest(
                    "page must be a positive integer",
                    "INVALID_PAGINATION"
                );
            }
            page = parsedPage;
        }

        let limit = REVIEW_DEFAULT_PAGE_LIMIT;
        if (rawLimit !== undefined && rawLimit !== null && rawLimit !== "") {
            const parsedLimit = Number(rawLimit);
            if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1) {
                throw new BadRequest(
                    "limit must be a positive integer",
                    "INVALID_PAGINATION"
                );
            }
            limit = Math.min(parsedLimit, REVIEW_MAX_PAGE_LIMIT);
        }

        return { page, limit };
    }

    static validateDiscoveryPagination(
        rawPage: unknown,
        rawLimit: unknown
    ): { page: number; limit: number } {
        let page = 1;
        if (rawPage !== undefined && rawPage !== null && rawPage !== "") {
            if (typeof rawPage === "boolean") {
                throw new BadRequest(
                    "page must be a positive integer",
                    "INVALID_DISCOVERY_PAGINATION"
                );
            }
            const parsedPage = Number(rawPage);
            if (!Number.isSafeInteger(parsedPage) || parsedPage < 1) {
                throw new BadRequest(
                    "page must be a positive integer",
                    "INVALID_DISCOVERY_PAGINATION"
                );
            }
            page = parsedPage;
        }

        let limit = REVIEW_DEFAULT_PAGE_LIMIT;
        if (rawLimit !== undefined && rawLimit !== null && rawLimit !== "") {
            if (typeof rawLimit === "boolean") {
                throw new BadRequest(
                    `limit must be an integer between 1 and ${REVIEW_MAX_PAGE_LIMIT}`,
                    "INVALID_DISCOVERY_PAGINATION"
                );
            }
            const parsedLimit = Number(rawLimit);
            if (
                !Number.isSafeInteger(parsedLimit) ||
                parsedLimit < 1 ||
                parsedLimit > REVIEW_MAX_PAGE_LIMIT
            ) {
                throw new BadRequest(
                    `limit must be an integer between 1 and ${REVIEW_MAX_PAGE_LIMIT}`,
                    "INVALID_DISCOVERY_PAGINATION"
                );
            }
            limit = parsedLimit;
        }

        return { page, limit };
    }

    static validateDiscoverySortOption(
        rawSort: unknown,
        defaultSort: DiscoverySortOption = "recommended"
    ): DiscoverySortOption {
        if (rawSort === undefined || rawSort === null || rawSort === "") {
            return defaultSort;
        }
        if (typeof rawSort !== "string") {
            throw new BadRequest(
                `Invalid sort option. Allowed values: ${DISCOVERY_SORT_OPTIONS.join(", ")}`,
                "INVALID_DISCOVERY_SORT"
            );
        }
        const normalized = rawSort.trim().toLowerCase();
        if (!isDiscoverySortOption(normalized)) {
            throw new BadRequest(
                `Invalid sort option. Allowed values: ${DISCOVERY_SORT_OPTIONS.join(", ")}`,
                "INVALID_DISCOVERY_SORT"
            );
        }
        return normalized;
    }

    static validateSubmitReviewBody(raw: unknown): SubmitServiceReviewDto {
        if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
            throw new BadRequest(
                "Review request body must be a JSON object",
                "INVALID_REVIEW_PAYLOAD"
            );
        }

        const record = raw as Record<string, unknown>;
        const serviceType = ReviewValidator.validateServiceType(
            record.serviceType
        );
        const serviceId = ReviewValidator.validateObjectId(
            record.serviceId,
            "serviceId"
        );
        const rating = ReviewValidator.validateStarRating(record.rating);
        const comment = ReviewValidator.validateOptionalComment(record.comment);
        const feedbackTags = ReviewValidator.validateOptionalFeedbackTags(
            record.feedbackTags
        );

        return {
            serviceType,
            serviceId,
            rating,
            ...(comment !== undefined ? { comment } : {}),
            ...(record.feedbackTags !== undefined ? { feedbackTags } : {}),
        };
    }

    static validateEditReviewBody(raw: unknown): EditServiceReviewDto {
        if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
            throw new BadRequest(
                "Edit review body must be a JSON object",
                "INVALID_REVIEW_PAYLOAD"
            );
        }

        const record = raw as Record<string, unknown>;
        const hasRating =
            Object.prototype.hasOwnProperty.call(record, "rating") &&
            record.rating !== undefined;
        const hasComment =
            Object.prototype.hasOwnProperty.call(record, "comment") &&
            record.comment !== undefined;
        const hasFeedbackTags =
            Object.prototype.hasOwnProperty.call(record, "feedbackTags") &&
            record.feedbackTags !== undefined;

        if (!hasRating && !hasComment && !hasFeedbackTags) {
            throw new BadRequest(
                "At least one field (rating, comment, or feedbackTags) must be provided",
                "EMPTY_REVIEW_EDIT"
            );
        }

        const result: EditServiceReviewDto = {};

        if (hasRating) {
            result.rating = ReviewValidator.validateStarRating(record.rating);
        }

        if (hasComment) {
            if (record.comment === null) {
                result.comment = null;
            } else {
                const normalizedComment =
                    ReviewValidator.validateOptionalComment(record.comment);
                result.comment = normalizedComment ?? null;
            }
        }

        if (hasFeedbackTags) {
            if (record.feedbackTags === null) {
                result.feedbackTags = [];
            } else {
                result.feedbackTags =
                    ReviewValidator.validateOptionalFeedbackTags(
                        record.feedbackTags
                    );
            }
        }

        return result;
    }

    static validatePublicReviewSort(rawSort: unknown): PublicReviewSortOption {
        if (rawSort === undefined || rawSort === null || rawSort === "") {
            return "recent";
        }
        if (typeof rawSort !== "string") {
            throw new BadRequest(
                "Invalid review sortBy. Allowed values: recent, highest, lowest",
                "INVALID_REVIEW_SORT"
            );
        }
        const normalized = rawSort.trim().toLowerCase();
        if (
            normalized !== "recent" &&
            normalized !== "highest" &&
            normalized !== "lowest"
        ) {
            throw new BadRequest(
                "Invalid review sortBy. Allowed values: recent, highest, lowest",
                "INVALID_REVIEW_SORT"
            );
        }
        return normalized;
    }

    static validateOptionalRatingFilter(
        rawRating: unknown
    ): StarValue | undefined {
        if (rawRating === undefined || rawRating === null || rawRating === "") {
            return undefined;
        }
        const parsed = Number(rawRating);
        return ReviewValidator.validateStarRating(parsed);
    }

    static validateOptionalServiceTypeFilter(
        rawType: unknown
    ): ReviewServiceType | undefined {
        if (rawType === undefined || rawType === null || rawType === "") {
            return undefined;
        }
        return ReviewValidator.validateServiceType(rawType);
    }

    static validateReportSubmissionDetails(
        reason: ReviewReportReason,
        rawDetails: unknown
    ): string | undefined {
        const normalized = ReviewValidator.validateOptionalReportDetails(
            rawDetails
        );
        if (reason === "other") {
            if (
                !normalized ||
                normalized.length < REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH
            ) {
                throw new BadRequest(
                    `Meaningful report details (at least ${REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH} characters) are required when reason is 'other'`,
                    "REPORT_DETAILS_REQUIRED"
                );
            }
        }
        return normalized;
    }

    static validateOptionalReviewStatusFilter(
        rawStatus: unknown
    ): ReviewStatus | "all" | undefined {
        if (rawStatus === undefined || rawStatus === null || rawStatus === "") {
            return undefined;
        }
        if (typeof rawStatus !== "string") {
            throw new BadRequest(
                `Invalid status filter. Allowed values: all, ${REVIEW_STATUSES.join(", ")}`,
                "INVALID_REVIEW_STATUS"
            );
        }
        const normalized = rawStatus.trim().toLowerCase();
        if (normalized === "all") {
            return "all";
        }
        return ReviewValidator.validateReviewStatus(normalized);
    }

    static validateOptionalReportStatusFilter(
        rawStatus: unknown
    ): ReviewReportStatus | "all" | undefined {
        if (rawStatus === undefined || rawStatus === null || rawStatus === "") {
            return undefined;
        }
        if (typeof rawStatus !== "string") {
            throw new BadRequest(
                `Invalid report status filter. Allowed values: all, ${REVIEW_REPORT_STATUSES.join(", ")}`,
                "INVALID_REPORT_STATUS"
            );
        }
        const normalized = rawStatus.trim().toLowerCase();
        if (normalized === "all") {
            return "all";
        }
        if (!isReviewReportStatus(normalized)) {
            throw new BadRequest(
                `Invalid report status filter. Allowed values: all, ${REVIEW_REPORT_STATUSES.join(", ")}`,
                "INVALID_REPORT_STATUS"
            );
        }
        return normalized;
    }

    static validateOptionalReportReasonFilter(
        rawReason: unknown
    ): ReviewReportReason | "all" | undefined {
        if (rawReason === undefined || rawReason === null || rawReason === "") {
            return undefined;
        }
        if (typeof rawReason !== "string") {
            throw new BadRequest(
                `Invalid report reason filter. Allowed values: all, ${REVIEW_REPORT_REASONS.join(", ")}`,
                "INVALID_REPORT_REASON"
            );
        }
        const normalized = rawReason.trim().toLowerCase();
        if (normalized === "all") {
            return "all";
        }
        return ReviewValidator.validateReportReason(normalized);
    }

    static validateOptionalReporterRoleFilter(
        rawRole: unknown
    ): ReviewReportReporterRole | "all" | undefined {
        if (rawRole === undefined || rawRole === null || rawRole === "") {
            return undefined;
        }
        if (typeof rawRole !== "string") {
            throw new BadRequest(
                `Invalid reporter role filter. Allowed values: all, ${REVIEW_REPORT_REPORTER_ROLES.join(", ")}`,
                "INVALID_REPORTER_ROLE"
            );
        }
        const normalized = rawRole.trim().toLowerCase();
        if (normalized === "all") {
            return "all";
        }
        if (!isReviewReportReporterRole(normalized)) {
            throw new BadRequest(
                `Invalid reporter role filter. Allowed values: all, ${REVIEW_REPORT_REPORTER_ROLES.join(", ")}`,
                "INVALID_REPORTER_ROLE"
            );
        }
        return normalized;
    }

    static validateAdminReviewSort(rawSort: unknown): AdminReviewSortOption {
        if (rawSort === undefined || rawSort === null || rawSort === "") {
            return "newest";
        }
        if (typeof rawSort !== "string") {
            throw new BadRequest(
                "Invalid sortBy. Allowed values: newest, oldest, highest_rating, lowest_rating",
                "INVALID_REVIEW_SORT"
            );
        }
        const normalized = rawSort.trim().toLowerCase();
        if (
            normalized !== "newest" &&
            normalized !== "oldest" &&
            normalized !== "highest_rating" &&
            normalized !== "lowest_rating"
        ) {
            throw new BadRequest(
                "Invalid sortBy. Allowed values: newest, oldest, highest_rating, lowest_rating",
                "INVALID_REVIEW_SORT"
            );
        }
        return normalized;
    }

    static validateOptionalBooleanFlag(
        rawValue: unknown,
        fieldLabel: string
    ): boolean | undefined {
        if (rawValue === undefined || rawValue === null || rawValue === "") {
            return undefined;
        }
        if (typeof rawValue === "boolean") {
            return rawValue;
        }
        if (typeof rawValue === "string") {
            const normalized = rawValue.trim().toLowerCase();
            if (normalized === "true") return true;
            if (normalized === "false") return false;
        }
        throw new BadRequest(
            `${fieldLabel} must be a boolean ('true' or 'false')`,
            "INVALID_BOOLEAN_FILTER"
        );
    }

    static validateOptionalSearchTerm(rawSearch: unknown): string | undefined {
        if (rawSearch === undefined || rawSearch === null || rawSearch === "") {
            return undefined;
        }
        if (typeof rawSearch !== "string") {
            throw new BadRequest(
                "search must be a string",
                "INVALID_SEARCH_TERM"
            );
        }
        const trimmed = rawSearch.trim();
        if (!trimmed) {
            return undefined;
        }
        if (trimmed.length > 100) {
            throw new BadRequest(
                "search term cannot exceed 100 characters",
                "INVALID_SEARCH_TERM"
            );
        }
        return trimmed;
    }

    static validateOptionalIndiaDateRange(
        rawFromDate?: unknown,
        rawToDate?: unknown
    ): { fromDate?: Date | undefined; toDate?: Date | undefined } {
        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (
            rawFromDate !== undefined &&
            rawFromDate !== null &&
            rawFromDate !== ""
        ) {
            if (typeof rawFromDate !== "string") {
                throw new BadRequest(
                    "fromDate must be YYYY-MM-DD",
                    "INVALID_DATE_KEY"
                );
            }
            const parsedFrom = parseIndiaDateKeyToDate(rawFromDate);
            fromDate = getIndiaDayRange(parsedFrom).startOfDay;
        }

        if (
            rawToDate !== undefined &&
            rawToDate !== null &&
            rawToDate !== ""
        ) {
            if (typeof rawToDate !== "string") {
                throw new BadRequest(
                    "toDate must be YYYY-MM-DD",
                    "INVALID_DATE_KEY"
                );
            }
            const parsedTo = parseIndiaDateKeyToDate(rawToDate);
            toDate = new Date(
                getIndiaDayRange(parsedTo).endOfDay.getTime() + 1
            );
        }

        if (fromDate && toDate && fromDate.getTime() >= toDate.getTime()) {
            throw new BadRequest(
                "fromDate cannot be later than toDate",
                "INVALID_DATE_RANGE"
            );
        }

        return {
            ...(fromDate ? { fromDate } : {}),
            ...(toDate ? { toDate } : {}),
        };
    }
}

