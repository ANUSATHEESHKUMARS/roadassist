import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    SuperAdminApplicationDetail,
    SuperAdminApplicationDetailRecord,
    SuperAdminApplicationDocumentAccess,
    SuperAdminApplicationHistoryResponse,
    SuperAdminApplicationListQuery,
    SuperAdminApplicationListResponse,
    SuperAdminApplicationStats,
    SuperAdminIdentityVerificationResult,
    SuperAdminRescanDocumentResult,
} from "@/types/adminApplication";

interface ApiEnvelope<T> {
    success: boolean;
    message: string;
    data: T;
}

export const superAdminApplicationService = {
    async getApplications(
        query: SuperAdminApplicationListQuery
    ): Promise<SuperAdminApplicationListResponse> {
        const params: Record<string, string | number> = {
            page: query.page ?? 1,
            limit: query.limit ?? 10,
            status: query.status ?? "all",
            sortBy: query.sortBy ?? "createdAt",
            sortOrder: query.sortOrder ?? "desc",
        };
        if (query.search && query.search.trim().length > 0) {
            params.search = query.search.trim();
        }

        const response = await apiClient.get<
            ApiEnvelope<SuperAdminApplicationListResponse>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.LIST, { params });
        return response.data.data;
    },

    async getApplicationStats(): Promise<SuperAdminApplicationStats> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminApplicationStats>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.STATS);
        return response.data.data;
    },

    async getApplicationDetails(
        applicationId: string
    ): Promise<SuperAdminApplicationDetail> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminApplicationDetail>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.DETAILS(applicationId));
        return response.data.data;
    },

    async getApplicationHistory(
        applicationId: string,
        page = 1,
        limit = 10
    ): Promise<SuperAdminApplicationHistoryResponse> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminApplicationHistoryResponse>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.HISTORY(applicationId), {
            params: { page, limit },
        });
        return response.data.data;
    },

    async getDocumentAccess(
        applicationId: string
    ): Promise<SuperAdminApplicationDocumentAccess> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminApplicationDocumentAccess>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.DOCUMENT(applicationId));
        return response.data.data;
    },

    async approveApplication(
        applicationId: string
    ): Promise<SuperAdminApplicationDetailRecord> {
        const response = await apiClient.patch<
            ApiEnvelope<{ application: SuperAdminApplicationDetailRecord }>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.APPROVE(applicationId));
        return response.data.data.application;
    },

    async rejectApplication(
        applicationId: string,
        reason: string
    ): Promise<SuperAdminApplicationDetailRecord> {
        const response = await apiClient.patch<
            ApiEnvelope<{ application: SuperAdminApplicationDetailRecord }>
        >(API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.REJECT(applicationId), {
            reason,
        });
        return response.data.data.application;
    },

    async verifyIdentityDocument(
        applicationId: string
    ): Promise<SuperAdminIdentityVerificationResult> {
        const response = await apiClient.patch<
            ApiEnvelope<SuperAdminIdentityVerificationResult>
        >(
            API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.IDENTITY_VERIFICATION(
                applicationId
            ),
            { decision: "verified" }
        );
        return response.data.data;
    },

    async rescanIdentityDocument(
        applicationId: string
    ): Promise<SuperAdminRescanDocumentResult> {
        const response = await apiClient.post<
            ApiEnvelope<SuperAdminRescanDocumentResult>
        >(
            API_ROUTES.SUPERADMIN.ADMIN_APPLICATIONS.RESCAN_DOCUMENT(
                applicationId
            )
        );
        return response.data.data;
    },
};

