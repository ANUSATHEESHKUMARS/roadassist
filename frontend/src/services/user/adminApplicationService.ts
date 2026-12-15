import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminIdentityDocumentType,
    ApplicantAdminApplication,
    ApplicantApplicationConfig,
    ApplicantApplicationHistoryResponse,
    SubmitAdminApplicationPayload,
    UploadedIdentityDocument,
} from "@/types/adminApplication";

interface ApiEnvelope<T> {
    success: boolean;
    message: string;
    data: T;
}

export const applicantAdminApplicationService = {
    async getConfig(): Promise<ApplicantApplicationConfig> {
        const response = await apiClient.get<
            ApiEnvelope<ApplicantApplicationConfig>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.CONFIG);
        return response.data.data;
    },

    async getMyApplication(): Promise<ApplicantAdminApplication | null> {
        const response = await apiClient.get<
            ApiEnvelope<ApplicantAdminApplication | null>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.ME);
        return response.data.data;
    },

    async getApplicationHistory(
        page = 1,
        limit = 10
    ): Promise<ApplicantApplicationHistoryResponse> {
        const response = await apiClient.get<
            ApiEnvelope<ApplicantApplicationHistoryResponse>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.HISTORY, {
            params: { page, limit },
        });
        return response.data.data;
    },

    async uploadIdentityDocument(
        file: File,
        documentType: AdminIdentityDocumentType
    ): Promise<UploadedIdentityDocument> {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("documentType", documentType);

        const response = await apiClient.post<
            ApiEnvelope<UploadedIdentityDocument>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.UPLOAD_DOCUMENT, formData);
        return response.data.data;
    },

    async submitApplication(
        payload: SubmitAdminApplicationPayload
    ): Promise<ApplicantAdminApplication> {
        const response = await apiClient.post<
            ApiEnvelope<ApplicantAdminApplication>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.SUBMIT, payload);
        return response.data.data;
    },

    async withdrawApplication(
        applicationId: string
    ): Promise<ApplicantAdminApplication> {
        const response = await apiClient.patch<
            ApiEnvelope<{ application: ApplicantAdminApplication }>
        >(API_ROUTES.USER.ADMIN_APPLICATIONS.WITHDRAW(applicationId));
        return response.data.data.application;
    },
};

