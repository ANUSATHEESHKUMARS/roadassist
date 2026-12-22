import {
    AdminUser,
    AdminUserStats,
} from "../../../application/types/admin/AdminUser.js";
import { AccountStatus, AuthProvider } from "../../User/entities/User.js";

export interface AdminCustomerFilterOptions {
    status?: AccountStatus;
    authProvider?: AuthProvider;
}

export interface IAdminUserRepository {
    findAllUser(
        search: string | undefined,
        page: number,
        limit: number,
        filters?: AdminCustomerFilterOptions
    ): Promise<{
        users: AdminUser[];
        totalRecords: number;
        stats: AdminUserStats;
    }>;
    updateUserStatus(
        userId: string,
        status: AccountStatus
    ): Promise<AdminUser | null>;
}