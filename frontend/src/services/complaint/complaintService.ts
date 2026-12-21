import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminComplaintDetail,
    AdminComplaintListResponse,
    ComplaintCategory,
    ComplaintDecision,
    ComplaintEvidenceInput,
    ComplaintPagination,
    ComplaintServiceType,
    ComplaintStatus,
    CreateComplaintPayload,
    CustomerComplaintDetail,
    CustomerComplaintSummary,
    MechanicComplaintDetail,
    MechanicComplaintSummary,
    MechanicDisciplinaryStatus,
    ResolveComplaintResponse,
    UploadedComplaintEvidenceItem,
} from "@/types/complaint";

interface ApiResponse<T> {
    success: boolean;
    message: string;
    data: T;
}

export const complaintService = {
    async uploadCustomerEvidence(
        files: File[],
        onProgress?: (percent: number) => void
    ): Promise<UploadedComplaintEvidenceItem[]> {
        if (files.length === 0) return [];
        const formData = new FormData();
        files.forEach((file) => formData.append("files", file));

        const res = await apiClient.post<
            ApiResponse<UploadedComplaintEvidenceItem[]>
        >(API_ROUTES.COMPLAINTS.UPLOAD_EVIDENCE, formData, {
            onUploadProgress: (evt) => {
                if (onProgress && evt.total) {
                    onProgress(Math.round((evt.loaded / evt.total) * 100));
                }
            },
        });
        return res.data.data;
    },

    async createComplaint(
        payload: CreateComplaintPayload
    ): Promise<CustomerComplaintDetail> {
        const res = await apiClient.post<ApiResponse<CustomerComplaintDetail>>(
            API_ROUTES.COMPLAINTS.BASE,
            payload
        );
        return res.data.data;
    },

    async getMyComplaints(query?: {
        status?: ComplaintStatus | "all";
        serviceType?: ComplaintServiceType | "all";
        page?: number;
        limit?: number;
    }): Promise<{
        items: CustomerComplaintSummary[];
        pagination: ComplaintPagination;
    }> {
        const params: Record<string, string | number> = {};
        if (query?.status && query.status !== "all") {
            params.status = query.status;
        }
        if (query?.serviceType && query.serviceType !== "all") {
            params.serviceType = query.serviceType;
        }
        if (query?.page !== undefined) params.page = query.page;
        if (query?.limit !== undefined) params.limit = query.limit;

        const res = await apiClient.get<
            ApiResponse<{
                items: CustomerComplaintSummary[];
                pagination: ComplaintPagination;
            }>
        >(API_ROUTES.COMPLAINTS.MY, { params });
        return res.data.data;
    },

    async getMyComplaintDetails(id: string): Promise<CustomerComplaintDetail> {
        const res = await apiClient.get<ApiResponse<CustomerComplaintDetail>>(
            API_ROUTES.COMPLAINTS.BY_ID(id)
        );
        return res.data.data;
    },

    async getMechanicDisciplinaryStatus(): Promise<MechanicDisciplinaryStatus> {
        const res = await apiClient.get<
            ApiResponse<MechanicDisciplinaryStatus>
        >(API_ROUTES.COMPLAINTS.MECHANIC_DISCIPLINARY_STATUS);
        return res.data.data;
    },

    async uploadMechanicEvidence(
        files: File[],
        onProgress?: (percent: number) => void
    ): Promise<UploadedComplaintEvidenceItem[]> {
        if (files.length === 0) return [];
        const formData = new FormData();
        files.forEach((file) => formData.append("files", file));

        const res = await apiClient.post<
            ApiResponse<UploadedComplaintEvidenceItem[]>
        >(API_ROUTES.COMPLAINTS.MECHANIC_UPLOAD_EVIDENCE, formData, {
            onUploadProgress: (evt) => {
                if (onProgress && evt.total) {
                    onProgress(Math.round((evt.loaded / evt.total) * 100));
                }
            },
        });
        return res.data.data;
    },

    async getMechanicComplaints(query?: {
        status?: ComplaintStatus | "all";
        page?: number;
        limit?: number;
    }): Promise<{
        items: MechanicComplaintSummary[];
        pagination: ComplaintPagination;
    }> {
        const params: Record<string, string | number> = {};
        if (query?.status && query.status !== "all") {
            params.status = query.status;
        }
        if (query?.page !== undefined) params.page = query.page;
        if (query?.limit !== undefined) params.limit = query.limit;

        const res = await apiClient.get<
            ApiResponse<{
                items: MechanicComplaintSummary[];
                pagination: ComplaintPagination;
            }>
        >(API_ROUTES.COMPLAINTS.MECHANIC_LIST, { params });
        return res.data.data;
    },

    async getMechanicComplaintDetails(
        id: string
    ): Promise<MechanicComplaintDetail> {
        const res = await apiClient.get<ApiResponse<MechanicComplaintDetail>>(
            API_ROUTES.COMPLAINTS.MECHANIC_BY_ID(id)
        );
        return res.data.data;
    },

    async submitMechanicResponse(
        id: string,
        payload: {
            response: string;
            evidenceAttachments?: ComplaintEvidenceInput[];
        }
    ): Promise<MechanicComplaintDetail> {
        const res = await apiClient.post<ApiResponse<MechanicComplaintDetail>>(
            API_ROUTES.COMPLAINTS.MECHANIC_RESPOND(id),
            payload
        );
        return res.data.data;
    },

    async getAdminComplaints(query?: {
        status?: ComplaintStatus | "all";
        category?: ComplaintCategory | "all";
        serviceType?: ComplaintServiceType | "all";
        search?: string;
        fromDate?: string;
        toDate?: string;
        unassignedOnly?: boolean;
        page?: number;
        limit?: number;
    }): Promise<AdminComplaintListResponse> {
        const params: Record<string, string | number | boolean> = {};
        if (query?.status && query.status !== "all") {
            params.status = query.status;
        }
        if (query?.category && query.category !== "all") {
            params.category = query.category;
        }
        if (query?.serviceType && query.serviceType !== "all") {
            params.serviceType = query.serviceType;
        }
        if (query?.search?.trim()) {
            params.search = query.search.trim();
        }
        if (query?.fromDate) params.fromDate = query.fromDate;
        if (query?.toDate) params.toDate = query.toDate;
        if (query?.unassignedOnly) params.unassignedOnly = true;
        if (query?.page !== undefined) params.page = query.page;
        if (query?.limit !== undefined) params.limit = query.limit;

        const res = await apiClient.get<
            ApiResponse<AdminComplaintListResponse>
        >(API_ROUTES.COMPLAINTS.ADMIN_LIST, { params });
        return res.data.data;
    },

    async getAdminComplaintDetails(id: string): Promise<AdminComplaintDetail> {
        const res = await apiClient.get<ApiResponse<AdminComplaintDetail>>(
            API_ROUTES.COMPLAINTS.ADMIN_BY_ID(id)
        );
        return res.data.data;
    },

    async claimAdminComplaint(id: string): Promise<AdminComplaintDetail> {
        const res = await apiClient.patch<ApiResponse<AdminComplaintDetail>>(
            API_ROUTES.COMPLAINTS.ADMIN_CLAIM(id)
        );
        return res.data.data;
    },

    async requestMechanicResponse(
        id: string,
        note?: string
    ): Promise<AdminComplaintDetail> {
        const res = await apiClient.patch<ApiResponse<AdminComplaintDetail>>(
            API_ROUTES.COMPLAINTS.ADMIN_REQUEST_RESPONSE(id),
            note ? { note } : {}
        );
        return res.data.data;
    },

    async resolveAdminComplaint(
        id: string,
        payload: { decision: ComplaintDecision; reason: string }
    ): Promise<ResolveComplaintResponse> {
        const res = await apiClient.patch<ApiResponse<ResolveComplaintResponse>>(
            API_ROUTES.COMPLAINTS.ADMIN_RESOLVE(id),
            payload
        );
        return res.data.data;
    },
};

