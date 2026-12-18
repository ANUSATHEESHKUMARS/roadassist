import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminReviewDetails,
    AdminReviewListQuery,
    AdminReviewListResponse,
    AdminReviewReportListResponse,
    AdminReviewReportQuery,
    AdminReviewStatistics,
    ModerateReviewPayload,
    ResolveReviewReportPayload,
    ReviewModerationHistoryQuery,
    ReviewModerationHistoryResponse,
    ReviewModerationResult,
    ReviewReportItem,
} from "@/types/review";
import { unwrapReviewEnvelope, type ReviewApiEnvelope } from "@/utils/reviewFormat";

export function serializeAdminReviewsQuery(
    query?: AdminReviewListQuery
): Record<string, string | number | boolean> {
    if (!query) return {};
    const params: Record<string, string | number | boolean> = {};
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.mechanicId && query.mechanicId.trim()) {
        params.mechanicId = query.mechanicId.trim();
    }
    if (query.customerId && query.customerId.trim()) {
        params.customerId = query.customerId.trim();
    }
    if (query.rating !== undefined) params.rating = query.rating;
    if (query.serviceType && query.serviceType !== "all") {
        params.serviceType = query.serviceType;
    }
    if (query.status && query.status !== "all") {
        params.status = query.status;
    }
    if (query.hasOpenReports !== undefined) {
        params.hasOpenReports = query.hasOpenReports;
    }
    if (query.fromDate) params.fromDate = query.fromDate;
    if (query.toDate) params.toDate = query.toDate;
    if (query.search && query.search.trim()) {
        params.search = query.search.trim();
    }
    if (query.sortBy) params.sortBy = query.sortBy;
    return params;
}

export function serializeAdminReviewReportsQuery(
    query?: AdminReviewReportQuery
): Record<string, string | number> {
    if (!query) return {};
    const params: Record<string, string | number> = {};
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.status && query.status !== "all") params.status = query.status;
    if (query.reason && query.reason !== "all") params.reason = query.reason;
    if (query.mechanicId && query.mechanicId.trim()) {
        params.mechanicId = query.mechanicId.trim();
    }
    if (query.reviewId && query.reviewId.trim()) {
        params.reviewId = query.reviewId.trim();
    }
    if (query.reporterRole && query.reporterRole !== "all") {
        params.reporterRole = query.reporterRole;
    }
    if (query.fromDate) params.fromDate = query.fromDate;
    if (query.toDate) params.toDate = query.toDate;
    return params;
}

export const adminReviewService = {
    async getStatistics(signal?: AbortSignal): Promise<AdminReviewStatistics> {
        const res = await apiClient.get<
            ReviewApiEnvelope<AdminReviewStatistics>
        >(
            API_ROUTES.ADMIN.REVIEWS.STATISTICS,
            signal ? { signal } : undefined
        );
        return unwrapReviewEnvelope(res.data, "admin review statistics");
    },

    async listReviews(
        query?: AdminReviewListQuery,
        signal?: AbortSignal
    ): Promise<AdminReviewListResponse> {
        const res = await apiClient.get<
            ReviewApiEnvelope<AdminReviewListResponse>
        >(API_ROUTES.ADMIN.REVIEWS.LIST, {
            params: serializeAdminReviewsQuery(query),
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "admin review listing");
    },

    async getReviewDetails(
        reviewId: string,
        signal?: AbortSignal
    ): Promise<AdminReviewDetails> {
        const res = await apiClient.get<ReviewApiEnvelope<AdminReviewDetails>>(
            API_ROUTES.ADMIN.REVIEWS.DETAILS(reviewId),
            signal ? { signal } : undefined
        );
        return unwrapReviewEnvelope(res.data, "admin review details");
    },

    async getModerationHistory(
        reviewId: string,
        query?: ReviewModerationHistoryQuery,
        signal?: AbortSignal
    ): Promise<ReviewModerationHistoryResponse> {
        const params: Record<string, number> = {};
        if (query?.page !== undefined) params.page = query.page;
        if (query?.limit !== undefined) params.limit = query.limit;

        const res = await apiClient.get<
            ReviewApiEnvelope<ReviewModerationHistoryResponse>
        >(API_ROUTES.ADMIN.REVIEWS.MODERATION_HISTORY(reviewId), {
            params,
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "review moderation history");
    },

    async listReports(
        query?: AdminReviewReportQuery,
        signal?: AbortSignal
    ): Promise<AdminReviewReportListResponse> {
        const res = await apiClient.get<
            ReviewApiEnvelope<AdminReviewReportListResponse>
        >(API_ROUTES.ADMIN.REVIEWS.REPORTS, {
            params: serializeAdminReviewReportsQuery(query),
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "admin review reports");
    },

    async dismissReport(
        reportId: string,
        payload: ResolveReviewReportPayload
    ): Promise<ReviewReportItem> {
        const res = await apiClient.patch<ReviewApiEnvelope<ReviewReportItem>>(
            API_ROUTES.ADMIN.REVIEWS.DISMISS_REPORT(reportId),
            payload
        );
        return unwrapReviewEnvelope(res.data, "dismiss review report");
    },

    async resolveReport(
        reportId: string,
        payload: ResolveReviewReportPayload
    ): Promise<ReviewReportItem> {
        const res = await apiClient.patch<ReviewApiEnvelope<ReviewReportItem>>(
            API_ROUTES.ADMIN.REVIEWS.RESOLVE_REPORT(reportId),
            payload
        );
        return unwrapReviewEnvelope(res.data, "resolve review report");
    },

    async hideReview(
        reviewId: string,
        payload: ModerateReviewPayload
    ): Promise<ReviewModerationResult> {
        const res = await apiClient.patch<
            ReviewApiEnvelope<ReviewModerationResult>
        >(API_ROUTES.ADMIN.REVIEWS.HIDE(reviewId), payload);
        return unwrapReviewEnvelope(res.data, "hide mechanic review");
    },

    async restoreReview(
        reviewId: string,
        payload: ModerateReviewPayload
    ): Promise<ReviewModerationResult> {
        const res = await apiClient.patch<
            ReviewApiEnvelope<ReviewModerationResult>
        >(API_ROUTES.ADMIN.REVIEWS.RESTORE(reviewId), payload);
        return unwrapReviewEnvelope(res.data, "restore mechanic review");
    },
};

