import type { AdminUser, AuthProvider, UserStats } from "@/types/admin/user";
import apiClient from "../apiClient";
import API_ROUTES from "../apiRoutes";

export type AdminUserStatus = "active" | "blocked";

export interface UpdateUserStatusResponse {
    message: string;
    user: {
        userId: string;
        fullName: string;
        email: string;
        phoneNumber: string;
        role?: "user" | "mechanic" | "admin" | "superadmin";
        roles?: ("user" | "mechanic" | "admin" | "superadmin")[];
        activeRole?: "user" | "mechanic" | "admin" | "superadmin";
        authProvider: AuthProvider;
        status: AdminUserStatus;
    };
}

export interface GetAdminUserParams {
    search?: string;
    page?: number;
    limit?: number;
    status?: AdminUserStatus;
    authProvider?: AuthProvider;
}

export interface GetAdminUserResponse {
    success?: boolean;
    succes?: boolean;
    data: AdminUser[];
    stats?: UserStats;
    pagination: {
        currentPage: number;
        totalPage: number;
        totalRecords: number;
        pageSize: number;
    };
}

export const getAdminUser = async (
    searchOrParams: string | GetAdminUserParams = "",
    page = 1,
    limit = 10
): Promise<GetAdminUserResponse> => {
    const params: GetAdminUserParams =
        typeof searchOrParams === "string"
            ? { search: searchOrParams, page, limit }
            : searchOrParams;

    const response = await apiClient.get<GetAdminUserResponse>(
        API_ROUTES.ADMIN.USERS,
        {
            params: {
                ...(params.search?.trim()
                    ? { search: params.search.trim() }
                    : {}),
                page: params.page ?? 1,
                limit: params.limit ?? 10,
                ...(params.status ? { status: params.status } : {}),
                ...(params.authProvider
                    ? { authProvider: params.authProvider }
                    : {}),
            },
        }
    );
    return response.data;
};

export const blockAdminUser = async (
    userId: string
): Promise<UpdateUserStatusResponse> => {
    const response = await apiClient.patch<UpdateUserStatusResponse>(
        API_ROUTES.ADMIN.BLOCK_USER(userId)
    );
    return response.data;
};

export const unblockAdminuser = async (
    userId: string
): Promise<UpdateUserStatusResponse> => {
    const response = await apiClient.patch<UpdateUserStatusResponse>(
        API_ROUTES.ADMIN.UNBLOCK_USER(userId)
    );
    return response.data;
};