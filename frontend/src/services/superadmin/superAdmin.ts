import apiClient from "../apiClient";
import type { AdminStats, SuperAdminAccount } from "@/types/admin/user";
import type { AdminSubscriptionFilterStatus } from "@/types/superAdminSubscription";
import API_ROUTES from "../apiRoutes";

export interface GetAdminsFilters {
    status?: AdminSubscriptionFilterStatus;
    planId?: string;
}

export interface GetAdminsResponse {
    success: boolean;
    data: SuperAdminAccount[];
    pagination: {
        currentPage: number;
        totalPage: number;
        totalRecords: number;
        pageSize: number;
    };
    stats?: AdminStats;
}

export const getAdmins = async (
    search: string = "",
    page: number = 1,
    limit: number = 10,
    filters?: GetAdminsFilters
): Promise<GetAdminsResponse> => {
    const params: Record<string, string | number> = {
        search,
        page,
        limit,
    };

    if (filters?.status && filters.status !== "all") {
        params.status = filters.status;
    }
    if (filters?.planId && filters.planId.trim().length > 0) {
        params.planId = filters.planId.trim();
    }

    const response = await apiClient.get<GetAdminsResponse>(
        API_ROUTES.SUPERADMIN.ADMINS,
        {
            params,
        }
    );
    return response.data;
};