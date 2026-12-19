import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    PaginatedUserSubscriptionPayments,
    ScheduledBookingEligibility,
    UserSubscriptionOrderResponse,
    UserSubscriptionPaymentVerificationResult,
    UserSubscriptionPlan,
    UserSubscriptionStatusResponse,
} from "@/types/userSubscription";

interface ApiEnvelope<T> {
    success: boolean;
    message: string;
    data: T;
}

export const userSubscriptionService = {
    async getActivePlans(signal?: AbortSignal): Promise<UserSubscriptionPlan[]> {
        const res = await apiClient.get<ApiEnvelope<UserSubscriptionPlan[]>>(
            API_ROUTES.USER.SUBSCRIPTIONS.PLANS,
            { signal }
        );
        return res.data.data;
    },

    async getMySubscription(
        signal?: AbortSignal
    ): Promise<UserSubscriptionStatusResponse> {
        const res = await apiClient.get<
            ApiEnvelope<UserSubscriptionStatusResponse>
        >(API_ROUTES.USER.SUBSCRIPTIONS.ME, { signal });
        return res.data.data;
    },

    async getPaymentHistory(
        page = 1,
        limit = 10,
        signal?: AbortSignal
    ): Promise<PaginatedUserSubscriptionPayments> {
        const res = await apiClient.get<
            ApiEnvelope<PaginatedUserSubscriptionPayments>
        >(API_ROUTES.USER.SUBSCRIPTIONS.PAYMENTS, {
            params: { page, limit },
            signal,
        });
        return res.data.data;
    },

    async createPaymentOrder(
        planId: string
    ): Promise<UserSubscriptionOrderResponse> {
        const res = await apiClient.post<
            ApiEnvelope<UserSubscriptionOrderResponse>
        >(API_ROUTES.USER.SUBSCRIPTIONS.CREATE_ORDER, { planId });
        return res.data.data;
    },

    async verifyPayment(payload: {
        razorpayOrderId: string;
        razorpayPaymentId: string;
        razorpaySignature: string;
    }): Promise<UserSubscriptionPaymentVerificationResult> {
        const res = await apiClient.post<
            ApiEnvelope<UserSubscriptionPaymentVerificationResult>
        >(API_ROUTES.USER.SUBSCRIPTIONS.VERIFY_PAYMENT, payload);
        return res.data.data;
    },

    async checkPaymentStatus(payload?: {
        paymentId?: string;
        razorpayOrderId?: string;
    }): Promise<UserSubscriptionPaymentVerificationResult> {
        const res = await apiClient.post<
            ApiEnvelope<UserSubscriptionPaymentVerificationResult>
        >(API_ROUTES.USER.SUBSCRIPTIONS.CHECK_STATUS, payload ?? {});
        return res.data.data;
    },

    async getScheduledBookingEligibility(
        signal?: AbortSignal
    ): Promise<ScheduledBookingEligibility> {
        const res = await apiClient.get<
            ApiEnvelope<ScheduledBookingEligibility>
        >(API_ROUTES.BOOKING.ELIGIBILITY, { signal });
        return res.data.data;
    },
};

