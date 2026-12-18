import { DomainError } from "../../errors/DomainError.js";
import {
    isFeedbackTag,
    isReviewServiceType,
    isReviewStatus,
    REVIEW_EDIT_WINDOW_MS,
    REVIEW_MAX_COMMENT_LENGTH,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_RATING,
    REVIEW_MIN_RATING,
    type FeedbackTag,
    type ReviewModerationHistoryEntry,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../Types/ReviewTypes.js";

export interface MechanicReviewProps {
    id?: string;
    mechanicId: string;
    customerId: string;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: StarValue;
    comment?: string | undefined;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    editedAt?: Date | undefined;
    moderationReason?: string | undefined;
    moderatedBy?: string | undefined;
    moderatedAt?: Date | undefined;
    moderationHistory: ReviewModerationHistoryEntry[];
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface CreateNewMechanicReviewInput {
    mechanicId: string;
    customerId: string;
    serviceType: ReviewServiceType;
    serviceId: string;
    rating: number;
    comment?: string | undefined;
    feedbackTags?: readonly string[] | undefined;
    createdAt?: Date | undefined;
}

export interface EditMechanicReviewInput {
    customerId: string;
    rating?: number | undefined;
    comment?: string | null | undefined;
    feedbackTags?: readonly string[] | undefined;
    now?: Date | undefined;
}

export interface ReviewEditEligibility {
    allowed: boolean;
    reasonCode?: string;
    reasonMessage?: string;
    editDeadline?: Date;
}

export function assertValidStarRating(rating: unknown): StarValue {
    if (
        typeof rating !== "number" ||
        !Number.isFinite(rating) ||
        !Number.isSafeInteger(rating) ||
        rating < REVIEW_MIN_RATING ||
        rating > REVIEW_MAX_RATING
    ) {
        throw new DomainError(
            `Star rating must be an integer between ${REVIEW_MIN_RATING} and ${REVIEW_MAX_RATING}`,
            "INVALID_REVIEW_RATING"
        );
    }

    return rating as StarValue;
}

export function normalizeOptionalReviewComment(
    comment: unknown
): string | undefined {
    if (comment === undefined || comment === null) {
        return undefined;
    }

    if (typeof comment !== "string") {
        throw new DomainError(
            "Review comment must be a string",
            "INVALID_REVIEW_COMMENT"
        );
    }

    const trimmed = comment.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length > REVIEW_MAX_COMMENT_LENGTH) {
        throw new DomainError(
            `Review comment must not exceed ${REVIEW_MAX_COMMENT_LENGTH} characters`,
            "REVIEW_COMMENT_TOO_LONG"
        );
    }

    return trimmed;
}

export function normalizeAndValidateFeedbackTags(
    feedbackTags: unknown
): FeedbackTag[] {
    if (feedbackTags === undefined || feedbackTags === null) {
        return [];
    }

    if (!Array.isArray(feedbackTags)) {
        throw new DomainError(
            "Feedback tags must be an array",
            "INVALID_FEEDBACK_TAGS"
        );
    }

    const seen = new Set<FeedbackTag>();
    const normalized: FeedbackTag[] = [];

    for (const rawTag of feedbackTags) {
        if (typeof rawTag !== "string") {
            throw new DomainError(
                "Each feedback tag must be a string",
                "INVALID_FEEDBACK_TAG"
            );
        }

        const tag = rawTag.trim();
        if (!isFeedbackTag(tag)) {
            throw new DomainError(
                `Unsupported feedback tag: ${tag}`,
                "UNSUPPORTED_FEEDBACK_TAG"
            );
        }

        if (seen.has(tag)) {
            throw new DomainError(
                `Duplicate feedback tag: ${tag}`,
                "DUPLICATE_FEEDBACK_TAG"
            );
        }

        seen.add(tag);
        normalized.push(tag);
    }

    return normalized;
}

export function normalizeRequiredModerationReason(reason: unknown): string {
    if (typeof reason !== "string") {
        throw new DomainError(
            "Moderation reason is required",
            "INVALID_MODERATION_REASON"
        );
    }

    const trimmed = reason.trim();
    if (trimmed.length === 0) {
        throw new DomainError(
            "Moderation reason cannot be empty",
            "INVALID_MODERATION_REASON"
        );
    }

    if (trimmed.length > REVIEW_MAX_MODERATION_REASON_LENGTH) {
        throw new DomainError(
            `Moderation reason must not exceed ${REVIEW_MAX_MODERATION_REASON_LENGTH} characters`,
            "MODERATION_REASON_TOO_LONG"
        );
    }

    return trimmed;
}

function assertNonEmptyIdentifier(value: string, fieldName: string): string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new DomainError(
            `${fieldName} is required`,
            "INVALID_REVIEW_IDENTIFIER"
        );
    }
    return value.trim();
}

export class MechanicReview {
    private constructor(private readonly props: MechanicReviewProps) {}

    static create(props: MechanicReviewProps): MechanicReview {
        const mechanicId = assertNonEmptyIdentifier(
            props.mechanicId,
            "mechanicId"
        );
        const customerId = assertNonEmptyIdentifier(
            props.customerId,
            "customerId"
        );

        if (customerId === mechanicId) {
            throw new DomainError(
                "Mechanics cannot review their own services",
                "MECHANIC_SELF_REVIEW_FORBIDDEN"
            );
        }

        if (!isReviewServiceType(props.serviceType)) {
            throw new DomainError(
                `Unsupported review service type: ${String(props.serviceType)}`,
                "INVALID_REVIEW_SERVICE_TYPE"
            );
        }

        const serviceId = assertNonEmptyIdentifier(
            props.serviceId,
            "serviceId"
        );
        const rating = assertValidStarRating(props.rating);
        const comment = normalizeOptionalReviewComment(props.comment);
        const feedbackTags = normalizeAndValidateFeedbackTags(
            props.feedbackTags
        );

        if (!isReviewStatus(props.status)) {
            throw new DomainError(
                `Invalid review status: ${String(props.status)}`,
                "INVALID_REVIEW_STATUS"
            );
        }

        const history: ReviewModerationHistoryEntry[] = Array.isArray(
            props.moderationHistory
        )
            ? props.moderationHistory.map((entry) => ({
                  action: entry.action,
                  previousStatus: entry.previousStatus,
                  newStatus: entry.newStatus,
                  moderatedBy: assertNonEmptyIdentifier(
                      entry.moderatedBy,
                      "moderatedBy"
                  ),
                  reason: normalizeRequiredModerationReason(entry.reason),
                  moderatedAt: new Date(entry.moderatedAt.getTime()),
                  ...(entry.associatedReportId !== undefined
                      ? {
                            associatedReportId: assertNonEmptyIdentifier(
                                entry.associatedReportId,
                                "associatedReportId"
                            ),
                        }
                      : {}),
              }))
            : [];

        return new MechanicReview({
            ...(props.id !== undefined ? { id: props.id } : {}),
            mechanicId,
            customerId,
            serviceType: props.serviceType,
            serviceId,
            rating,
            ...(comment !== undefined ? { comment } : {}),
            feedbackTags,
            status: props.status,
            ...(props.editedAt !== undefined
                ? { editedAt: new Date(props.editedAt.getTime()) }
                : {}),
            ...(props.moderationReason !== undefined
                ? { moderationReason: props.moderationReason }
                : {}),
            ...(props.moderatedBy !== undefined
                ? { moderatedBy: props.moderatedBy }
                : {}),
            ...(props.moderatedAt !== undefined
                ? { moderatedAt: new Date(props.moderatedAt.getTime()) }
                : {}),
            moderationHistory: history,
            ...(props.createdAt !== undefined
                ? { createdAt: new Date(props.createdAt.getTime()) }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: new Date(props.updatedAt.getTime()) }
                : {}),
        });
    }

    static createNew(input: CreateNewMechanicReviewInput): MechanicReview {
        const now = input.createdAt ?? new Date();
        return MechanicReview.create({
            mechanicId: input.mechanicId,
            customerId: input.customerId,
            serviceType: input.serviceType,
            serviceId: input.serviceId,
            rating: assertValidStarRating(input.rating),
            comment: input.comment,
            feedbackTags: normalizeAndValidateFeedbackTags(input.feedbackTags),
            status: "published",
            moderationHistory: [],
            createdAt: now,
            updatedAt: now,
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get customerId(): string {
        return this.props.customerId;
    }

    get serviceType(): ReviewServiceType {
        return this.props.serviceType;
    }

    get serviceId(): string {
        return this.props.serviceId;
    }

    get rating(): StarValue {
        return this.props.rating;
    }

    get comment(): string | undefined {
        return this.props.comment;
    }

    get feedbackTags(): FeedbackTag[] {
        return [...this.props.feedbackTags];
    }

    get status(): ReviewStatus {
        return this.props.status;
    }

    get editedAt(): Date | undefined {
        return this.props.editedAt
            ? new Date(this.props.editedAt.getTime())
            : undefined;
    }

    get moderationReason(): string | undefined {
        return this.props.moderationReason;
    }

    get moderatedBy(): string | undefined {
        return this.props.moderatedBy;
    }

    get moderatedAt(): Date | undefined {
        return this.props.moderatedAt
            ? new Date(this.props.moderatedAt.getTime())
            : undefined;
    }

    get moderationHistory(): ReviewModerationHistoryEntry[] {
        return this.props.moderationHistory.map((entry) => ({
            ...entry,
            moderatedAt: new Date(entry.moderatedAt.getTime()),
        }));
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt
            ? new Date(this.props.createdAt.getTime())
            : undefined;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt
            ? new Date(this.props.updatedAt.getTime())
            : undefined;
    }

    getEditDeadline(): Date | undefined {
        if (!this.props.createdAt) {
            return undefined;
        }
        return new Date(this.props.createdAt.getTime() + REVIEW_EDIT_WINDOW_MS);
    }

    canCustomerEdit(
        actorCustomerId: string,
        now: Date = new Date()
    ): ReviewEditEligibility {
        const normalizedActor =
            typeof actorCustomerId === "string" ? actorCustomerId.trim() : "";

        if (!normalizedActor || normalizedActor !== this.props.customerId) {
            return {
                allowed: false,
                reasonCode: "REVIEW_OWNERSHIP_FORBIDDEN",
                reasonMessage: "You can only edit reviews you submitted",
            };
        }

        if (this.props.status === "hidden") {
            return {
                allowed: false,
                reasonCode: "HIDDEN_REVIEW_EDIT_FORBIDDEN",
                reasonMessage: "Hidden reviews cannot be edited",
            };
        }

        const editDeadline = this.getEditDeadline();
        if (!editDeadline) {
            return {
                allowed: false,
                reasonCode: "REVIEW_EDIT_WINDOW_EXPIRED",
                reasonMessage: "Review submission timestamp is unavailable",
            };
        }

        if (now.getTime() > editDeadline.getTime()) {
            return {
                allowed: false,
                reasonCode: "REVIEW_EDIT_WINDOW_EXPIRED",
                reasonMessage:
                    "Reviews can only be edited within 7 days of submission",
                editDeadline,
            };
        }

        return {
            allowed: true,
            editDeadline,
        };
    }

    editByCustomer(input: EditMechanicReviewInput): MechanicReview {
        const now = input.now ?? new Date();
        const eligibility = this.canCustomerEdit(input.customerId, now);
        if (!eligibility.allowed) {
            throw new DomainError(
                eligibility.reasonMessage ?? "Review cannot be edited",
                eligibility.reasonCode ?? "REVIEW_EDIT_FORBIDDEN"
            );
        }

        if (
            input.rating === undefined &&
            input.comment === undefined &&
            input.feedbackTags === undefined
        ) {
            throw new DomainError(
                "At least one field (rating, comment, or feedbackTags) must be provided to edit a review",
                "EMPTY_REVIEW_EDIT"
            );
        }

        const nextRating =
            input.rating !== undefined
                ? assertValidStarRating(input.rating)
                : this.props.rating;

        const nextComment =
            input.comment !== undefined
                ? normalizeOptionalReviewComment(input.comment)
                : this.props.comment;

        const nextTags =
            input.feedbackTags !== undefined
                ? normalizeAndValidateFeedbackTags(input.feedbackTags)
                : [...this.props.feedbackTags];

        return MechanicReview.create({
            ...this.props,
            rating: nextRating,
            comment: nextComment,
            feedbackTags: nextTags,
            // Preserve original createdAt, immutable IDs, and published status; record editedAt separately
            status: "published",
            editedAt: now,
            updatedAt: now,
        });
    }

    hideByAdmin(
        adminId: string,
        reason: string,
        now: Date = new Date(),
        associatedReportId?: string
    ): MechanicReview {
        const normalizedAdminId = assertNonEmptyIdentifier(adminId, "adminId");
        const normalizedReason = normalizeRequiredModerationReason(reason);
        const normalizedReportId =
            associatedReportId !== undefined
                ? assertNonEmptyIdentifier(
                      associatedReportId,
                      "associatedReportId"
                  )
                : undefined;

        if (this.props.status === "hidden") {
            throw new DomainError(
                "Review is already hidden",
                "REVIEW_ALREADY_HIDDEN"
            );
        }

        const historyEntry: ReviewModerationHistoryEntry = {
            action: "hidden",
            previousStatus: this.props.status,
            newStatus: "hidden",
            moderatedBy: normalizedAdminId,
            reason: normalizedReason,
            moderatedAt: now,
            ...(normalizedReportId !== undefined
                ? { associatedReportId: normalizedReportId }
                : {}),
        };

        return MechanicReview.create({
            ...this.props,
            status: "hidden",
            moderationReason: normalizedReason,
            moderatedBy: normalizedAdminId,
            moderatedAt: now,
            moderationHistory: [...this.props.moderationHistory, historyEntry],
            updatedAt: now,
        });
    }

    restoreByAdmin(
        adminId: string,
        reason: string,
        now: Date = new Date()
    ): MechanicReview {
        const normalizedAdminId = assertNonEmptyIdentifier(adminId, "adminId");
        const normalizedReason = normalizeRequiredModerationReason(reason);

        if (this.props.status === "published") {
            throw new DomainError(
                "Review is already published",
                "REVIEW_ALREADY_PUBLISHED"
            );
        }

        const historyEntry: ReviewModerationHistoryEntry = {
            action: "restored",
            previousStatus: this.props.status,
            newStatus: "published",
            moderatedBy: normalizedAdminId,
            reason: normalizedReason,
            moderatedAt: now,
        };

        return MechanicReview.create({
            ...this.props,
            status: "published",
            moderationReason: normalizedReason,
            moderatedBy: normalizedAdminId,
            moderatedAt: now,
            moderationHistory: [...this.props.moderationHistory, historyEntry],
            updatedAt: now,
        });
    }

    toObject(): MechanicReviewProps {
        return {
            ...this.props,
            feedbackTags: [...this.props.feedbackTags],
            moderationHistory: this.moderationHistory,
        };
    }
}

