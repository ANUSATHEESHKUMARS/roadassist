import { AdminUser } from "../../../application/types/admin/AdminUser.js";

export interface AdminStats {
    totalAdmins: number;
    activeAdmins: number;
    blockedAdmins: number;
}

export interface ISuperAdminRepository {
    findAdmins(
        search: string | undefined,
        page: number,
        limit: number
    ): Promise<{
        admins: AdminUser[];
        totalRecords: number;
        stats: AdminStats;
    }>;
}