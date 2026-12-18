import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { MechanicReviewReport } from "../User/entities/MechanicReviewReport.js";
import type {
    ReviewReportReason,
    ReviewReportReporterRole,
    ReviewReportStatus,
} from "../User/Types/ReviewTypes.js";

export interface AdminReviewReportsFilter {
    page: number;
    limit: number;
    status?: ReviewReportStatus | "all" | undefined;
    reason?: ReviewReportReason | "all" | undefined;
    reporterRole?: ReviewReportReporterRole | "all" | undefined;
    reviewId?: string | undefined;
    mechanicId?: string | undefined;
    fromDate?: Date | undefined;
    toDate?: Date | undefined;
}

export interface ReporterReviewReportsQuery {
    page: number;
    limit: number;
    status?: ReviewReportStatus | "all" | undefined;
}

export interface IMechanicReviewReportRepository {
    create(
        report: MechanicReviewReport,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport>;

    findById(
        reportId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null>;

    findByReviewAndReporter(
        reviewId: string,
        reporterId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null>;

    findByReviewId(
        reviewId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport[]>;

    findByReviewIds(
        reviewIds: readonly string[]
    ): Promise<MechanicReviewReport[]>;

    findReportedReviewIdsByReporter(
        reviewIds: readonly string[],
        reporterId: string
    ): Promise<Set<string>>;

    findByReporterIdPaginated(
        reporterId: string,
        query: ReporterReviewReportsQuery
    ): Promise<{ reports: MechanicReviewReport[]; total: number }>;

    countByReporterId(
        reporterId: string
    ): Promise<{ total: number; open: number }>;

    findDistinctReviewIdsWithOpenReports(): Promise<string[]>;

    countOpenReportsByReviewIds(
        reviewIds: readonly string[]
    ): Promise<Map<string, number>>;

    findForAdmin(
        filter: AdminReviewReportsFilter
    ): Promise<{ reports: MechanicReviewReport[]; total: number }>;

    updateResolution(
        report: MechanicReviewReport,
        expectedStatus?: ReviewReportStatus,
        transaction?: ITransactionContext
    ): Promise<MechanicReviewReport | null>;

    resolveOpenReportsForReview(
        reviewId: string,
        resolvedBy: string,
        resolution: Extract<ReviewReportStatus, "dismissed" | "action_taken">,
        resolutionNote?: string,
        resolvedAt?: Date,
        transaction?: ITransactionContext
    ): Promise<number>;

    countByStatus(): Promise<{
        open: number;
        dismissed: number;
        actionTaken: number;
    }>;
}

