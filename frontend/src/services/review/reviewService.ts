import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    EditServiceReviewPayload,
    MechanicOwnReviewsQuery,
    MechanicOwnReviewsResponse,
    MechanicReviewDashboard,
    MyReviewReportsQuery,
    MyReviewReportsResponse,
    PublishedMechanicReviewsQuery,
    PublishedMechanicReviewsResponse,
    ReviewMutationResponse,
    ReviewReportItem,
    ReviewServiceType,
    ServiceReviewEligibility,
    SubmitReviewReportPayload,
    SubmitServiceReviewPayload,
} from "@/types/review";
import { unwrapReviewEnvelope, type ReviewApiEnvelope } from "@/utils/reviewFormat";

export function serializePublishedMechanicReviewsQuery(
    query?: PublishedMechanicReviewsQuery
): Record<string, string | number> {
    if (!query) return {};
    const params: Record<string, string | number> = {};
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.rating !== undefined) params.rating = query.rating;
    if (query.serviceType !== undefined) params.serviceType = query.serviceType;
    if (query.sortBy !== undefined) params.sortBy = query.sortBy;
    return params;
}

export function serializeMechanicOwnReviewsQuery(
    query?: MechanicOwnReviewsQuery
): Record<string, string | number | boolean> {
    if (!query) return {};
    const params: Record<string, string | number | boolean> = {};
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.rating !== undefined) params.rating = query.rating;
    if (query.serviceType !== undefined) params.serviceType = query.serviceType;
    if (query.writtenOnly !== undefined) params.writtenOnly = query.writtenOnly;
    if (query.sortBy !== undefined) params.sortBy = query.sortBy;
    return params;
}

export function serializeMyReviewReportsQuery(
    query?: MyReviewReportsQuery
): Record<string, string | number> {
    if (!query) return {};
    const params: Record<string, string | number> = {};
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.status && query.status !== "all") {
        params.status = query.status;
    }
    return params;
}

export const reviewService = {
    async getServiceEligibility(
        serviceType: ReviewServiceType,
        serviceId: string,
        signal?: AbortSignal
    ): Promise<ServiceReviewEligibility> {
        const res = await apiClient.get<
            ReviewApiEnvelope<ServiceReviewEligibility>
        >(
            API_ROUTES.REVIEWS.SERVICE_ELIGIBILITY(serviceType, serviceId),
            signal ? { signal } : undefined
        );
        return unwrapReviewEnvelope(res.data, "service review eligibility");
    },

    async submitReview(
        payload: SubmitServiceReviewPayload
    ): Promise<ReviewMutationResponse> {
        const res = await apiClient.post<
            ReviewApiEnvelope<ReviewMutationResponse>
        >(API_ROUTES.REVIEWS.BASE, payload);
        return unwrapReviewEnvelope(res.data, "review submission");
    },

    async editReview(
        reviewId: string,
        payload: EditServiceReviewPayload
    ): Promise<ReviewMutationResponse> {
        const res = await apiClient.patch<
            ReviewApiEnvelope<ReviewMutationResponse>
        >(API_ROUTES.REVIEWS.BY_ID(reviewId), payload);
        return unwrapReviewEnvelope(res.data, "review update");
    },

    async getPublishedMechanicReviews(
        mechanicId: string,
        query?: PublishedMechanicReviewsQuery,
        signal?: AbortSignal
    ): Promise<PublishedMechanicReviewsResponse> {
        const res = await apiClient.get<
            ReviewApiEnvelope<PublishedMechanicReviewsResponse>
        >(API_ROUTES.REVIEWS.MECHANIC_REVIEWS(mechanicId), {
            params: serializePublishedMechanicReviewsQuery(query),
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "mechanic reviews");
    },

    async reportReview(
        reviewId: string,
        payload: SubmitReviewReportPayload
    ): Promise<ReviewReportItem> {
        const res = await apiClient.post<ReviewApiEnvelope<ReviewReportItem>>(
            API_ROUTES.REVIEWS.REPORT(reviewId),
            payload
        );
        return unwrapReviewEnvelope(res.data, "review report submission");
    },

    async getMyReports(
        query?: MyReviewReportsQuery,
        signal?: AbortSignal
    ): Promise<MyReviewReportsResponse> {
        const res = await apiClient.get<
            ReviewApiEnvelope<MyReviewReportsResponse>
        >(API_ROUTES.REVIEWS.MY_REPORTS, {
            params: serializeMyReviewReportsQuery(query),
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "my review reports");
    },

    async getMechanicDashboard(
        signal?: AbortSignal
    ): Promise<MechanicReviewDashboard> {
        const res = await apiClient.get<
            ReviewApiEnvelope<MechanicReviewDashboard>
        >(
            API_ROUTES.REVIEWS.MECHANIC_DASHBOARD,
            signal ? { signal } : undefined
        );
        return unwrapReviewEnvelope(res.data, "mechanic rating dashboard");
    },

    async getMechanicOwnReviews(
        query?: MechanicOwnReviewsQuery,
        signal?: AbortSignal
    ): Promise<MechanicOwnReviewsResponse> {
        const res = await apiClient.get<
            ReviewApiEnvelope<MechanicOwnReviewsResponse>
        >(API_ROUTES.REVIEWS.MECHANIC_MY_REVIEWS, {
            params: serializeMechanicOwnReviewsQuery(query),
            ...(signal ? { signal } : {}),
        });
        return unwrapReviewEnvelope(res.data, "mechanic own reviews");
    },
};

