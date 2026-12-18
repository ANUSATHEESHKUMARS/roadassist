import { MechanicRatingSummary } from "../../domain/User/entities/MechanicRatingSummary.js";
import { MechanicReview } from "../../domain/User/entities/MechanicReview.js";
import { MechanicReviewReport } from "../../domain/User/entities/MechanicReviewReport.js";
import type {
    MechanicRatingSummaryDto,
    MechanicReviewDto,
    PublicMechanicReviewDto,
    ReviewReportDto,
} from "../dtos/review/ReviewDtos.js";
import {
    createEmptyRatingDistribution,
    type FeedbackTag,
    type RatingDistribution,
    type ReviewModerationAction,
    type ReviewReportReason,
    type ReviewReportReporterRole,
    type ReviewReportStatus,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "../../domain/User/Types/ReviewTypes.js";

export interface ReviewModerationHistoryRecord {
    action: ReviewModerationAction;
    previousStatus: ReviewStatus;
    newStatus: ReviewStatus;
    moderatedBy: { toString(): string } | string;
    reason: string;
    moderatedAt: Date;
    associatedReportId?: { toString(): string } | string | null | undefined;
}

export interface MechanicReviewPersistenceRecord {
    _id: { toString(): string };
    mechanicId: { toString(): string } | string;
    customerId: { toString(): string } | string;
    serviceType: ReviewServiceType;
    serviceId: { toString(): string } | string;
    rating: StarValue;
    comment?: string | null | undefined;
    feedbackTags?: FeedbackTag[] | undefined;
    status: ReviewStatus;
    editedAt?: Date | null | undefined;
    moderationReason?: string | null | undefined;
    moderatedBy?: { toString(): string } | string | null | undefined;
    moderatedAt?: Date | null | undefined;
    moderationHistory?: ReviewModerationHistoryRecord[] | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface MechanicRatingSummaryPersistenceRecord {
    _id: { toString(): string };
    mechanicId: { toString(): string } | string;
    ratingSum: number;
    totalRatings: number;
    averageRating: number;
    ratingDistribution?: Partial<RatingDistribution> | undefined;
    lastReviewAt?: Date | null | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface MechanicReviewReportPersistenceRecord {
    _id: { toString(): string };
    reviewId: { toString(): string } | string;
    mechanicId: { toString(): string } | string;
    reporterId: { toString(): string } | string;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string | null | undefined;
    status: ReviewReportStatus;
    resolvedBy?: { toString(): string } | string | null | undefined;
    resolvedAt?: Date | null | undefined;
    resolutionNote?: string | null | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

function toIdString(value: { toString(): string } | string): string {
    return typeof value === "string" ? value : value.toString();
}

export function formatReviewerDisplayName(
    fullName?: string | null | undefined
): string {
    if (typeof fullName !== "string") {
        return "Verified Customer";
    }

    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    const first = parts[0];
    if (!first) {
        return "Verified Customer";
    }

    if (parts.length === 1) {
        return first;
    }

    const lastToken = parts[parts.length - 1] ?? "";
    const letterMatch = lastToken.match(/\p{L}/u);
    if (!letterMatch?.[0]) {
        return first;
    }

    return `${first} ${letterMatch[0].toUpperCase()}.`;
}

export function truncateReviewPreviewComment(
    comment: string,
    maxLength: number
): string {
    const trimmed = comment.trim();
    if (trimmed.length <= maxLength) {
        return trimmed;
    }
    const cutoff = Math.max(1, maxLength - 3);
    return `${trimmed.slice(0, cutoff).trimEnd()}...`;
}

export class MechanicReviewMapper {
    static toReviewDomain(
        record: MechanicReviewPersistenceRecord
    ): MechanicReview {
        return MechanicReview.create({
            id: toIdString(record._id),
            mechanicId: toIdString(record.mechanicId),
            customerId: toIdString(record.customerId),
            serviceType: record.serviceType,
            serviceId: toIdString(record.serviceId),
            rating: record.rating,
            ...(record.comment !== undefined && record.comment !== null
                ? { comment: record.comment }
                : {}),
            feedbackTags: record.feedbackTags ? [...record.feedbackTags] : [],
            status: record.status,
            ...(record.editedAt ? { editedAt: record.editedAt } : {}),
            ...(record.moderationReason !== undefined &&
            record.moderationReason !== null
                ? { moderationReason: record.moderationReason }
                : {}),
            ...(record.moderatedBy
                ? { moderatedBy: toIdString(record.moderatedBy) }
                : {}),
            ...(record.moderatedAt ? { moderatedAt: record.moderatedAt } : {}),
            moderationHistory: (record.moderationHistory ?? []).map((entry) => ({
                action: entry.action,
                previousStatus: entry.previousStatus,
                newStatus: entry.newStatus,
                moderatedBy: toIdString(entry.moderatedBy),
                reason: entry.reason,
                moderatedAt: entry.moderatedAt,
                ...(entry.associatedReportId
                    ? {
                          associatedReportId: toIdString(
                              entry.associatedReportId
                          ),
                      }
                    : {}),
            })),
            ...(record.createdAt ? { createdAt: record.createdAt } : {}),
            ...(record.updatedAt ? { updatedAt: record.updatedAt } : {}),
        });
    }

    static toSummaryDomain(
        record: MechanicRatingSummaryPersistenceRecord
    ): MechanicRatingSummary {
        const empty = createEmptyRatingDistribution();
        const dist: RatingDistribution = {
            1: record.ratingDistribution?.[1] ?? empty[1],
            2: record.ratingDistribution?.[2] ?? empty[2],
            3: record.ratingDistribution?.[3] ?? empty[3],
            4: record.ratingDistribution?.[4] ?? empty[4],
            5: record.ratingDistribution?.[5] ?? empty[5],
        };

        return MechanicRatingSummary.create({
            id: toIdString(record._id),
            mechanicId: toIdString(record.mechanicId),
            ratingSum: record.ratingSum,
            totalRatings: record.totalRatings,
            averageRating: record.averageRating,
            ratingDistribution: dist,
            ...(record.lastReviewAt
                ? { lastReviewAt: record.lastReviewAt }
                : {}),
            ...(record.createdAt ? { createdAt: record.createdAt } : {}),
            ...(record.updatedAt ? { updatedAt: record.updatedAt } : {}),
        });
    }

    static toReportDomain(
        record: MechanicReviewReportPersistenceRecord
    ): MechanicReviewReport {
        return MechanicReviewReport.create({
            id: toIdString(record._id),
            reviewId: toIdString(record.reviewId),
            mechanicId: toIdString(record.mechanicId),
            reporterId: toIdString(record.reporterId),
            reporterRole: record.reporterRole,
            reason: record.reason,
            ...(record.details !== undefined && record.details !== null
                ? { details: record.details }
                : {}),
            status: record.status,
            ...(record.resolvedBy
                ? { resolvedBy: toIdString(record.resolvedBy) }
                : {}),
            ...(record.resolvedAt ? { resolvedAt: record.resolvedAt } : {}),
            ...(record.resolutionNote !== undefined &&
            record.resolutionNote !== null
                ? { resolutionNote: record.resolutionNote }
                : {}),
            ...(record.createdAt ? { createdAt: record.createdAt } : {}),
            ...(record.updatedAt ? { updatedAt: record.updatedAt } : {}),
        });
    }

    static toMechanicReviewDto(
        review: MechanicReview,
        actorCustomerId: string,
        now: Date = new Date()
    ): MechanicReviewDto {
        const editCheck = review.canCustomerEdit(actorCustomerId, now);
        const editDeadline = review.getEditDeadline();
        const createdAt = review.createdAt ?? now;
        const updatedAt = review.updatedAt ?? createdAt;

        return {
            id: review.id ?? "",
            mechanicId: review.mechanicId,
            customerId: review.customerId,
            serviceType: review.serviceType,
            serviceId: review.serviceId,
            rating: review.rating,
            ...(review.comment !== undefined ? { comment: review.comment } : {}),
            feedbackTags: review.feedbackTags,
            status: review.status,
            isEdited: review.editedAt !== undefined,
            ...(review.editedAt !== undefined ? { editedAt: review.editedAt } : {}),
            canEdit: editCheck.allowed,
            ...(editDeadline !== undefined ? { editExpiresAt: editDeadline } : {}),
            createdAt,
            updatedAt,
        };
    }

    static toPublicMechanicReviewDto(
        review: MechanicReview,
        reviewerDisplayName: string
    ): PublicMechanicReviewDto {
        const createdAt = review.createdAt ?? new Date();
        return {
            id: review.id ?? "",
            mechanicId: review.mechanicId,
            reviewerDisplayName,
            serviceType: review.serviceType,
            rating: review.rating,
            ...(review.comment !== undefined ? { comment: review.comment } : {}),
            feedbackTags: review.feedbackTags,
            isEdited: review.editedAt !== undefined,
            ...(review.editedAt !== undefined ? { editedAt: review.editedAt } : {}),
            createdAt,
        };
    }

    static toRatingSummaryDto(
        summary: MechanicRatingSummary
    ): MechanicRatingSummaryDto {
        const averageRating = summary.hasRatings
            ? Number(summary.averageRating.toFixed(2))
            : null;

        return {
            mechanicId: summary.mechanicId,
            averageRating,
            totalRatings: summary.totalRatings,
            hasRatings: summary.hasRatings,
            ratingDistribution: summary.ratingDistribution,
            ...(summary.lastReviewAt !== undefined
                ? { lastReviewAt: summary.lastReviewAt }
                : {}),
        };
    }

    static toMyReviewReportDto(report: MechanicReviewReport): ReviewReportDto {
        const resolutionOutcome =
            report.status === "dismissed"
                ? "Dismissed after Admin review"
                : report.status === "action_taken"
                  ? "Action taken on reported review"
                  : undefined;

        return {
            reportId: report.id ?? "",
            reviewId: report.reviewId,
            reason: report.reason,
            ...(report.details !== undefined ? { details: report.details } : {}),
            status: report.status,
            submittedAt: report.createdAt ?? new Date(),
            ...(report.resolvedAt !== undefined
                ? { resolvedAt: report.resolvedAt }
                : {}),
            ...(resolutionOutcome !== undefined ? { resolutionOutcome } : {}),
        };
    }
}

