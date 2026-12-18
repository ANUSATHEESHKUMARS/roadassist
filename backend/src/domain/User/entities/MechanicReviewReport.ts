import { DomainError } from "../../errors/DomainError.js";
import {
    isReviewReportReason,
    isReviewReportReporterRole,
    isReviewReportStatus,
    REVIEW_MAX_MODERATION_REASON_LENGTH,
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    type ReviewReportReason,
    type ReviewReportReporterRole,
    type ReviewReportStatus,
} from "../Types/ReviewTypes.js";

export interface MechanicReviewReportProps {
    id?: string;
    reviewId: string;
    mechanicId: string;
    reporterId: string;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string | undefined;
    status: ReviewReportStatus;
    resolvedBy?: string | undefined;
    resolvedAt?: Date | undefined;
    resolutionNote?: string | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface CreateNewReviewReportInput {
    reviewId: string;
    mechanicId: string;
    reporterId: string;
    reporterRole: ReviewReportReporterRole;
    reason: ReviewReportReason;
    details?: string | undefined;
    createdAt?: Date | undefined;
}

function assertNonEmptyField(value: string, fieldName: string): string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new DomainError(
            `${fieldName} is required`,
            "INVALID_REVIEW_REPORT"
        );
    }
    return value.trim();
}

export function normalizeOptionalReportDetails(
    details: unknown
): string | undefined {
    if (details === undefined || details === null) {
        return undefined;
    }

    if (typeof details !== "string") {
        throw new DomainError(
            "Report details must be a string",
            "INVALID_REPORT_DETAILS"
        );
    }

    const trimmed = details.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length > REVIEW_MAX_REPORT_DETAILS_LENGTH) {
        throw new DomainError(
            `Report details must not exceed ${REVIEW_MAX_REPORT_DETAILS_LENGTH} characters`,
            "REPORT_DETAILS_TOO_LONG"
        );
    }

    return trimmed;
}

export function normalizeOptionalResolutionNote(
    note: unknown
): string | undefined {
    if (note === undefined || note === null) {
        return undefined;
    }

    if (typeof note !== "string") {
        throw new DomainError(
            "Resolution note must be a string",
            "INVALID_RESOLUTION_NOTE"
        );
    }

    const trimmed = note.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length > REVIEW_MAX_MODERATION_REASON_LENGTH) {
        throw new DomainError(
            `Resolution note must not exceed ${REVIEW_MAX_MODERATION_REASON_LENGTH} characters`,
            "RESOLUTION_NOTE_TOO_LONG"
        );
    }

    return trimmed;
}

export class MechanicReviewReport {
    private constructor(private readonly props: MechanicReviewReportProps) {}

    static create(props: MechanicReviewReportProps): MechanicReviewReport {
        const reviewId = assertNonEmptyField(props.reviewId, "reviewId");
        const mechanicId = assertNonEmptyField(props.mechanicId, "mechanicId");
        const reporterId = assertNonEmptyField(props.reporterId, "reporterId");

        if (!isReviewReportReporterRole(props.reporterRole)) {
            throw new DomainError(
                `Invalid reporter role: ${String(props.reporterRole)}`,
                "INVALID_REPORTER_ROLE"
            );
        }

        if (!isReviewReportReason(props.reason)) {
            throw new DomainError(
                `Unsupported review report reason: ${String(props.reason)}`,
                "INVALID_REPORT_REASON"
            );
        }

        const details = normalizeOptionalReportDetails(props.details);

        if (!isReviewReportStatus(props.status)) {
            throw new DomainError(
                `Invalid review report status: ${String(props.status)}`,
                "INVALID_REPORT_STATUS"
            );
        }

        const resolutionNote = normalizeOptionalResolutionNote(
            props.resolutionNote
        );

        return new MechanicReviewReport({
            ...(props.id !== undefined ? { id: props.id } : {}),
            reviewId,
            mechanicId,
            reporterId,
            reporterRole: props.reporterRole,
            reason: props.reason,
            ...(details !== undefined ? { details } : {}),
            status: props.status,
            ...(props.resolvedBy !== undefined
                ? { resolvedBy: assertNonEmptyField(props.resolvedBy, "resolvedBy") }
                : {}),
            ...(props.resolvedAt !== undefined
                ? { resolvedAt: new Date(props.resolvedAt.getTime()) }
                : {}),
            ...(resolutionNote !== undefined ? { resolutionNote } : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: new Date(props.createdAt.getTime()) }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: new Date(props.updatedAt.getTime()) }
                : {}),
        });
    }

    static createNew(input: CreateNewReviewReportInput): MechanicReviewReport {
        const now = input.createdAt ?? new Date();
        return MechanicReviewReport.create({
            reviewId: input.reviewId,
            mechanicId: input.mechanicId,
            reporterId: input.reporterId,
            reporterRole: input.reporterRole,
            reason: input.reason,
            details: input.details,
            status: "open",
            createdAt: now,
            updatedAt: now,
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get reviewId(): string {
        return this.props.reviewId;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get reporterId(): string {
        return this.props.reporterId;
    }

    get reporterRole(): ReviewReportReporterRole {
        return this.props.reporterRole;
    }

    get reason(): ReviewReportReason {
        return this.props.reason;
    }

    get details(): string | undefined {
        return this.props.details;
    }

    get status(): ReviewReportStatus {
        return this.props.status;
    }

    get resolvedBy(): string | undefined {
        return this.props.resolvedBy;
    }

    get resolvedAt(): Date | undefined {
        return this.props.resolvedAt
            ? new Date(this.props.resolvedAt.getTime())
            : undefined;
    }

    get resolutionNote(): string | undefined {
        return this.props.resolutionNote;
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

    resolve(
        adminId: string,
        resolution: Extract<ReviewReportStatus, "dismissed" | "action_taken">,
        note?: string,
        now: Date = new Date()
    ): MechanicReviewReport {
        const normalizedAdminId = assertNonEmptyField(adminId, "adminId");
        const normalizedNote = normalizeOptionalResolutionNote(note);

        if (this.props.status !== "open") {
            throw new DomainError(
                "Review report has already been resolved",
                "REVIEW_REPORT_ALREADY_RESOLVED"
            );
        }

        return MechanicReviewReport.create({
            ...this.props,
            status: resolution,
            resolvedBy: normalizedAdminId,
            resolvedAt: now,
            ...(normalizedNote !== undefined
                ? { resolutionNote: normalizedNote }
                : {}),
            updatedAt: now,
        });
    }

    toObject(): MechanicReviewReportProps {
        return { ...this.props };
    }
}

