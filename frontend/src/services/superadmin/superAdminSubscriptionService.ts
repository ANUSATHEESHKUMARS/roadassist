import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    CreateAdminSubscriptionPlanPayload,
    SuperAdminAdminActionResponse,
    SuperAdminAdminDetail,
    SuperAdminAdminPaymentsResponse,
    SuperAdminAdminSubscriptionStats,
    SuperAdminPaginationMeta,
    SuperAdminSubscriptionPaymentDetail,
    SuperAdminSubscriptionPaymentItem,
    SuperAdminSubscriptionPaymentListQuery,
    SuperAdminSubscriptionPaymentsResponse,
    SuperAdminSubscriptionPlan,
    UpdateAdminSubscriptionPlanPayload,
} from "@/types/superAdminSubscription";

interface ApiEnvelope<T> {
    success: boolean;
    message?: string;
    data: T;
    pagination?: SuperAdminPaginationMeta;
}

export const superAdminSubscriptionService = {
    async getSubscriptionPlans(): Promise<SuperAdminSubscriptionPlan[]> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminSubscriptionPlan[]>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PLANS.LIST);
        return response.data.data;
    },

    async getSubscriptionPlanById(
        planId: string
    ): Promise<SuperAdminSubscriptionPlan> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminSubscriptionPlan>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PLANS.DETAILS(planId));
        return response.data.data;
    },

    async createSubscriptionPlan(
        payload: CreateAdminSubscriptionPlanPayload
    ): Promise<SuperAdminSubscriptionPlan> {
        const response = await apiClient.post<
            ApiEnvelope<SuperAdminSubscriptionPlan>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PLANS.CREATE, payload);
        return response.data.data;
    },

    async updateSubscriptionPlan(
        planId: string,
        payload: UpdateAdminSubscriptionPlanPayload
    ): Promise<SuperAdminSubscriptionPlan> {
        const response = await apiClient.patch<
            ApiEnvelope<SuperAdminSubscriptionPlan>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PLANS.UPDATE(planId), payload);
        return response.data.data;
    },

    async updateSubscriptionPlanStatus(
        planId: string,
        isActive: boolean
    ): Promise<SuperAdminSubscriptionPlan> {
        const response = await apiClient.patch<
            ApiEnvelope<SuperAdminSubscriptionPlan>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PLANS.STATUS(planId), {
            isActive,
        });
        return response.data.data;
    },

    async getAdminStats(): Promise<SuperAdminAdminSubscriptionStats> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminAdminSubscriptionStats>
        >(API_ROUTES.SUPERADMIN.ADMIN_STATS);
        return response.data.data;
    },

    async getAdminDetails(adminId: string): Promise<SuperAdminAdminDetail> {
        const response = await apiClient.get<ApiEnvelope<SuperAdminAdminDetail>>(
            API_ROUTES.SUPERADMIN.ADMIN_DETAILS(adminId)
        );
        return response.data.data;
    },

    async getAdminPayments(
        adminId: string,
        page = 1,
        limit = 10
    ): Promise<SuperAdminAdminPaymentsResponse> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminAdminPaymentsResponse["payments"]>
        >(API_ROUTES.SUPERADMIN.ADMIN_PAYMENTS(adminId), {
            params: { page, limit },
        });
        return {
            payments: response.data.data,
            pagination: response.data.pagination ?? {
                currentPage: page,
                totalPage: 0,
                totalRecords: response.data.data.length,
                pageSize: limit,
            },
        };
    },

    async suspendAdmin(
        adminId: string,
        reason: string
    ): Promise<SuperAdminAdminActionResponse> {
        const response = await apiClient.patch<
            ApiEnvelope<SuperAdminAdminActionResponse>
        >(API_ROUTES.SUPERADMIN.ADMIN_SUSPEND(adminId), { reason });
        return response.data.data;
    },

    async restoreAdmin(
        adminId: string,
        reason: string
    ): Promise<SuperAdminAdminActionResponse> {
        const response = await apiClient.patch<
            ApiEnvelope<SuperAdminAdminActionResponse>
        >(API_ROUTES.SUPERADMIN.ADMIN_RESTORE(adminId), { reason });
        return response.data.data;
    },

    async getSubscriptionPayments(
        query: SuperAdminSubscriptionPaymentListQuery
    ): Promise<SuperAdminSubscriptionPaymentsResponse> {
        const params: Record<string, string | number | boolean> = {
            page: query.page ?? 1,
            limit: query.limit ?? 10,
        };
        if (query.search && query.search.trim().length > 0) {
            params.search = query.search.trim();
        }
        if (query.status && query.status !== "all") {
            params.status = query.status;
        }
        if (query.planId && query.planId.trim().length > 0) {
            params.planId = query.planId.trim();
        }
        if (query.userId && query.userId.trim().length > 0) {
            params.userId = query.userId.trim();
        }
        if (query.purchaseType && query.purchaseType !== "all") {
            params.purchaseType = query.purchaseType;
        }
        if (query.requiresReconciliation !== undefined) {
            params.requiresReconciliation = query.requiresReconciliation;
        }
        if (query.fromDate) {
            params.fromDate = query.fromDate;
        }
        if (query.toDate) {
            params.toDate = query.toDate;
        }

        const response = await apiClient.get<
            ApiEnvelope<SuperAdminSubscriptionPaymentItem[]>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PAYMENTS.LIST, { params });

        return {
            payments: response.data.data,
            pagination: response.data.pagination ?? {
                currentPage: query.page ?? 1,
                totalPage: 0,
                totalRecords: response.data.data.length,
                pageSize: query.limit ?? 10,
            },
        };
    },

    async getSubscriptionPaymentDetails(
        paymentId: string
    ): Promise<SuperAdminSubscriptionPaymentDetail> {
        const response = await apiClient.get<
            ApiEnvelope<SuperAdminSubscriptionPaymentDetail>
        >(API_ROUTES.SUPERADMIN.SUBSCRIPTION_PAYMENTS.DETAILS(paymentId));
        return response.data.data;
    },
};

