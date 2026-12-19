import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    SuperAdminUserSubscribersResponse,
    SuperAdminUserSubscriptionPaymentsResponse,
    UserSubscriptionPaymentStatus,
    UserSubscriptionPlan,
    UserSubscriptionPurchaseType,
} from "@/types/userSubscription";

interface ApiEnvelope<T> {
    success: boolean;
    message: string;
    data: T;
}

export const superAdminUserSubscriptionService = {
    async getPlans(signal?: AbortSignal): Promise<UserSubscriptionPlan[]> {
        const res = await apiClient.get<ApiEnvelope<UserSubscriptionPlan[]>>(
            API_ROUTES.SUPERADMIN.USER_SUBSCRIPTION_PLANS.LIST,
            { signal }
        );
        return res.data.data;
    },

    async createPlan(payload: {
        code: string;
        name: string;
        description?: string;
        pricePaise: number;
        durationDays: number;
        isActive?: boolean;
    }): Promise<UserSubscriptionPlan> {
        const res = await apiClient.post<ApiEnvelope<UserSubscriptionPlan>>(
            API_ROUTES.SUPERADMIN.USER_SUBSCRIPTION_PLANS.CREATE,
            payload
        );
        return res.data.data;
    },

    async updatePlan(
        planId: string,
        payload: {
            name?: string;
            description?: string;
            clearDescription?: boolean;
            pricePaise?: number;
            durationDays?: number;
        }
    ): Promise<UserSubscriptionPlan> {
        const res = await apiClient.patch<ApiEnvelope<UserSubscriptionPlan>>(
            API_ROUTES.SUPERADMIN.USER_SUBSCRIPTION_PLANS.UPDATE(planId),
            payload
        );
        return res.data.data;
    },

    async updatePlanStatus(
        planId: string,
        isActive: boolean
    ): Promise<UserSubscriptionPlan> {
        const res = await apiClient.patch<ApiEnvelope<UserSubscriptionPlan>>(
            API_ROUTES.SUPERADMIN.USER_SUBSCRIPTION_PLANS.STATUS(planId),
            { isActive }
        );
        return res.data.data;
    },

    async getSubscribers(params: {
        page?: number;
        limit?: number;
        status?: "all" | "active" | "expired";
        search?: string;
    }): Promise<SuperAdminUserSubscribersResponse> {
        const res = await apiClient.get<
            ApiEnvelope<SuperAdminUserSubscribersResponse>
        >(API_ROUTES.SUPERADMIN.USER_SUBSCRIPTIONS.LIST, { params });
        return res.data.data;
    },

    async getPayments(params: {
        page?: number;
        limit?: number;
        status?: UserSubscriptionPaymentStatus | "";
        purchaseType?: UserSubscriptionPurchaseType | "";
        planId?: string;
        search?: string;
    }): Promise<SuperAdminUserSubscriptionPaymentsResponse> {
        const cleanParams: Record<string, unknown> = {
            page: params.page ?? 1,
            limit: params.limit ?? 10,
        };
        if (params.status) cleanParams.status = params.status;
        if (params.purchaseType) cleanParams.purchaseType = params.purchaseType;
        if (params.planId) cleanParams.planId = params.planId;
        if (params.search?.trim()) cleanParams.search = params.search.trim();

        const res = await apiClient.get<
            ApiEnvelope<SuperAdminUserSubscriptionPaymentsResponse>
        >(API_ROUTES.SUPERADMIN.USER_SUBSCRIPTIONS.PAYMENTS, {
            params: cleanParams,
        });
        return res.data.data;
    },
};

