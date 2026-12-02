import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminEmergencyLiveLocationResponse,
    AdminEmergencyServiceReport,
    AdminJobDetails,
    AdminJobOverviewStats,
    AdminJobQuery,
    PaginatedAdminJobs,
} from "@/types/admin/adminJob";

interface ApiEnvelope<T> {
    success: boolean;
    message?: string;
    data: T;
}

export function serializeAdminJobQuery(
    query?: AdminJobQuery
): Record<string, string | number> {
    if (!query) return {};
    const params: Record<string, string | number> = {};

    if (query.jobType) params.jobType = query.jobType;
    if (query.status && query.status !== "all") params.status = query.status;
    if (query.paymentStatus && query.paymentStatus !== "all") {
        params.paymentStatus = query.paymentStatus;
    }
    if (query.search && query.search.trim()) {
        params.search = query.search.trim();
    }
    if (query.fromDate) params.fromDate = query.fromDate;
    if (query.toDate) params.toDate = query.toDate;
    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.sort) params.sort = query.sort;

    return params;
}

export const adminJobService = {
    async getStats(): Promise<AdminJobOverviewStats> {
        const res = await apiClient.get<ApiEnvelope<AdminJobOverviewStats>>(
            API_ROUTES.ADMIN.JOBS.STATS
        );
        return res.data.data;
    },

    async listJobs(query?: AdminJobQuery): Promise<PaginatedAdminJobs> {
        const res = await apiClient.get<ApiEnvelope<PaginatedAdminJobs>>(
            API_ROUTES.ADMIN.JOBS.LIST,
            {
                params: serializeAdminJobQuery(query),
            }
        );
        return res.data.data;
    },

    async getJobDetails(
        jobType: "emergency" | "scheduled",
        jobId: string
    ): Promise<AdminJobDetails> {
        const res = await apiClient.get<ApiEnvelope<AdminJobDetails>>(
            API_ROUTES.ADMIN.JOBS.DETAILS(jobType, jobId)
        );
        return res.data.data;
    },

    async getEmergencyServiceReport(
        requestId: string
    ): Promise<AdminEmergencyServiceReport> {
        const res = await apiClient.get<
            ApiEnvelope<AdminEmergencyServiceReport>
        >(API_ROUTES.ADMIN.JOBS.EMERGENCY_REPORT(requestId));
        return res.data.data;
    },

    async getEmergencyLiveLocation(
        requestId: string
    ): Promise<AdminEmergencyLiveLocationResponse> {
        const res = await apiClient.get<
            ApiEnvelope<AdminEmergencyLiveLocationResponse>
        >(API_ROUTES.ADMIN.JOBS.EMERGENCY_LIVE_LOCATION(requestId));
        return res.data.data;
    },
};

