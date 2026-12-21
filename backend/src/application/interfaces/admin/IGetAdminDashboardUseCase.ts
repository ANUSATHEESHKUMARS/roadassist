import type { AdminDashboardResponseDto } from "../../dtos/admin/AdminDashboardDto.js";

export interface IGetAdminDashboardUseCase {
    execute(adminUserId: string): Promise<AdminDashboardResponseDto>;
}

