import { model, Schema, Types, type Document } from "mongoose";
import {
    REVIEW_FEEDBACK_TAGS,
    REVIEW_MAX_COMMENT_LENGTH,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_RATING,
    REVIEW_MIN_RATING,
    REVIEW_MODERATION_ACTIONS,
    REVIEW_SERVICE_TYPES,
    REVIEW_STATUSES,
    type FeedbackTag,
    type ReviewModerationAction,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../../../domain/User/Types/ReviewTypes.js";

export interface ReviewModerationHistorySubdocument {
    action: ReviewModerationAction;
    previousStatus: ReviewStatus;
    newStatus: ReviewStatus;
    moderatedBy: Types.ObjectId;
    reason: string;
    moderatedAt: Date;
    associatedReportId?: Types.ObjectId | undefined;
}

export interface IMechanicReviewDocument extends Document {
    mechanicId: Types.ObjectId;
    customerId: Types.ObjectId;
    serviceType: ReviewServiceType;
    serviceId: Types.ObjectId;
    rating: StarValue;
    comment?: string;
    feedbackTags: FeedbackTag[];
    status: ReviewStatus;
    editedAt?: Date;
    moderationReason?: string;
    moderatedBy?: Types.ObjectId;
    moderatedAt?: Date;
    moderationHistory: ReviewModerationHistorySubdocument[];
    createdAt: Date;
    updatedAt: Date;
}

const reviewModerationHistorySchema =
    new Schema<ReviewModerationHistorySubdocument>(
        {
            action: {
                type: String,
                enum: REVIEW_MODERATION_ACTIONS,
                required: true,
            },
            previousStatus: {
                type: String,
                enum: REVIEW_STATUSES,
                required: true,
            },
            newStatus: {
                type: String,
                enum: REVIEW_STATUSES,
                required: true,
            },
            moderatedBy: {
                type: Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            reason: {
                type: String,
                required: true,
                trim: true,
                maxlength: REVIEW_MAX_MODERATION_REASON_LENGTH,
            },
            moderatedAt: {
                type: Date,
                required: true,
            },
            associatedReportId: {
                type: Schema.Types.ObjectId,
                ref: "MechanicReviewReport",
            },
        },
        {
            _id: false,
        }
    );

const mechanicReviewSchema = new Schema<IMechanicReviewDocument>(
    {
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        customerId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        serviceType: {
            type: String,
            enum: REVIEW_SERVICE_TYPES,
            required: true,
            immutable: true,
        },
        serviceId: {
            type: Schema.Types.ObjectId,
            required: true,
            immutable: true,
        },
        rating: {
            type: Number,
            required: true,
            min: REVIEW_MIN_RATING,
            max: REVIEW_MAX_RATING,
            validate: {
                validator: (value: number) => Number.isSafeInteger(value),
                message: "Rating must be an integer between 1 and 5",
            },
        },
        comment: {
            type: String,
            trim: true,
            maxlength: REVIEW_MAX_COMMENT_LENGTH,
        },
        feedbackTags: {
            type: [
                {
                    type: String,
                    enum: REVIEW_FEEDBACK_TAGS,
                },
            ],
            default: [],
            validate: {
                validator: (tags: string[]) =>
                    new Set(tags).size === tags.length,
                message: "Duplicate feedback tags are not allowed",
            },
        },
        status: {
            type: String,
            enum: REVIEW_STATUSES,
            default: "published",
            required: true,
        },
        editedAt: {
            type: Date,
        },
        moderationReason: {
            type: String,
            trim: true,
            maxlength: REVIEW_MAX_MODERATION_REASON_LENGTH,
        },
        moderatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        moderatedAt: {
            type: Date,
        },
        moderationHistory: {
            type: [reviewModerationHistorySchema],
            default: [],
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Enforce at most one review per completed service
mechanicReviewSchema.index(
    { serviceType: 1, serviceId: 1 },
    { unique: true, name: "unique_review_per_service" }
);

// Published reviews by mechanic sorted by newest
mechanicReviewSchema.index(
    { mechanicId: 1, status: 1, createdAt: -1 },
    { name: "mechanic_published_reviews_recent_idx" }
);

// Partial index for batch recent written review previews in discovery cards
mechanicReviewSchema.index(
    { mechanicId: 1, status: 1, createdAt: -1 },
    {
        partialFilterExpression: {
            status: "published",
            comment: { $exists: true },
        },
        name: "mechanic_published_written_previews_idx",
    }
);

// Rating-based sorting/filtering for mechanic reviews
mechanicReviewSchema.index(
    { mechanicId: 1, status: 1, rating: -1, createdAt: -1 },
    { name: "mechanic_published_reviews_rating_idx" }
);

// Customer review history lookup
mechanicReviewSchema.index(
    { customerId: 1, createdAt: -1 },
    { name: "customer_reviews_history_idx" }
);

// Admin moderation queue queries
mechanicReviewSchema.index(
    { status: 1, createdAt: -1 },
    { name: "admin_reviews_status_created_idx" }
);

export const MechanicReviewModel = model<IMechanicReviewDocument>(
    "MechanicReview",
    mechanicReviewSchema,
    "mechanicreviews"
);

