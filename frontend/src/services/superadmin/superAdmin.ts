import apiClient from "../apiClient";
import type { AdminStats, SuperAdminAccount } from "@/types/admin/user";
import API_ROUTES from "../apiRoutes";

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
    limit: number = 10
): Promise<GetAdminsResponse> => {
    const response = await apiClient.get<GetAdminsResponse>(
        API_ROUTES.SUPERADMIN.ADMINS,
        {
            params: {
                search,
                page,
                limit,
            },
        }
    );
    return response.data;
};