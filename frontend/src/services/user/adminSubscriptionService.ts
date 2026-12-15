import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminSubscriptionPaymentHistoryResponse,
    CreateAdminSubscriptionOrderPayload,
    CreateAdminSubscriptionOrderResponse,
    MyAdminSubscriptionStatusResponse,
    PublicAdminSubscriptionPlan,
    RecoverAdminSubscriptionPaymentPayload,
    RecoverAdminSubscriptionPaymentResponse,
    VerifyAdminSubscriptionPaymentPayload,
    VerifyAdminSubscriptionPaymentResponse,
} from "@/types/adminApplication";

interface ApiEnvelope<T> {
    success: boolean;
    message: string;
    data: T;
}

export const adminSubscriptionService = {
    async getActivePlans(): Promise<PublicAdminSubscriptionPlan[]> {
        const response = await apiClient.get<
            ApiEnvelope<PublicAdminSubscriptionPlan[]>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.PLANS);
        return response.data.data;
    },

    async getMySubscriptionStatus(): Promise<MyAdminSubscriptionStatusResponse> {
        const response = await apiClient.get<
            ApiEnvelope<MyAdminSubscriptionStatusResponse>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.ME);
        return response.data.data;
    },

    async getPaymentHistory(
        page = 1,
        limit = 10
    ): Promise<AdminSubscriptionPaymentHistoryResponse> {
        const response = await apiClient.get<
            ApiEnvelope<AdminSubscriptionPaymentHistoryResponse>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.PAYMENTS, {
            params: { page, limit },
        });
        return response.data.data;
    },

    async createPaymentOrder(
        payload: CreateAdminSubscriptionOrderPayload
    ): Promise<CreateAdminSubscriptionOrderResponse> {
        const response = await apiClient.post<
            ApiEnvelope<CreateAdminSubscriptionOrderResponse>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.PAYMENT_ORDER, payload);
        return response.data.data;
    },

    async createRenewalOrder(
        payload: CreateAdminSubscriptionOrderPayload
    ): Promise<CreateAdminSubscriptionOrderResponse> {
        const response = await apiClient.post<
            ApiEnvelope<CreateAdminSubscriptionOrderResponse>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.RENEWAL_ORDER, payload);
        return response.data.data;
    },

    async verifyPayment(
        payload: VerifyAdminSubscriptionPaymentPayload
    ): Promise<VerifyAdminSubscriptionPaymentResponse> {
        const response = await apiClient.post<
            ApiEnvelope<VerifyAdminSubscriptionPaymentResponse>
        >(API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.VERIFY_PAYMENT, payload);
        return response.data.data;
    },

    async checkPaymentStatus(
        payload?: RecoverAdminSubscriptionPaymentPayload
    ): Promise<RecoverAdminSubscriptionPaymentResponse> {
        const response = await apiClient.post<
            ApiEnvelope<RecoverAdminSubscriptionPaymentResponse>
        >(
            API_ROUTES.USER.ADMIN_SUBSCRIPTIONS.CHECK_PAYMENT_STATUS,
            payload ?? {}
        );
        return response.data.data;
    },
};

