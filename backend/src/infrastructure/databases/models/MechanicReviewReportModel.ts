import { model, Schema, Types, type Document } from "mongoose";
import {
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    REVIEW_REPORT_REASONS,
    REVIEW_REPORT_REPORTER_ROLES,
    REVIEW_REPORT_STATUSES,
    type ReviewReportReason,
    type ReviewReportReporterRole,
    type ReviewReportStatus,
} from "../../../domain/User/Types/ReviewTypes.js";

export interface IMechanicReviewReportDocument extends Document {
    reviewId: Types.ObjectId;
    mechanicId: Types.ObjectId;
    reporterId: Types.ObjectId;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string;
    status: ReviewReportStatus;
    resolvedBy?: Types.ObjectId;
    resolvedAt?: Date;
    resolutionNote?: string;
    createdAt: Date;
    updatedAt: Date;
}

const mechanicReviewReportSchema = new Schema<IMechanicReviewReportDocument>(
    {
        reviewId: {
            type: Schema.Types.ObjectId,
            ref: "MechanicReview",
            required: true,
            immutable: true,
        },
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        reporterId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        reporterRole: {
            type: String,
            enum: REVIEW_REPORT_REPORTER_ROLES,
            required: true,
            immutable: true,
        },
        reason: {
            type: String,
            enum: REVIEW_REPORT_REASONS,
            required: true,
            immutable: true,
        },
        details: {
            type: String,
            trim: true,
            maxlength: REVIEW_MAX_REPORT_DETAILS_LENGTH,
        },
        status: {
            type: String,
            enum: REVIEW_REPORT_STATUSES,
            default: "open",
            required: true,
        },
        resolvedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        resolvedAt: {
            type: Date,
        },
        resolutionNote: {
            type: String,
            trim: true,
            maxlength: REVIEW_MAX_MODERATION_REASON_LENGTH,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Prevent duplicate reports by the same account against the same review (even across role switches)
mechanicReviewReportSchema.index(
    { reviewId: 1, reporterId: 1 },
    { unique: true, name: "unique_report_per_review_and_reporter" }
);

mechanicReviewReportSchema.index(
    { status: 1, createdAt: -1 },
    { name: "review_reports_status_created_idx" }
);

mechanicReviewReportSchema.index(
    { reviewId: 1, status: 1 },
    { name: "review_reports_review_status_idx" }
);

export const MechanicReviewReportModel = model<IMechanicReviewReportDocument>(
    "MechanicReviewReport",
    mechanicReviewReportSchema,
    "mechanicreviewreports"
);

