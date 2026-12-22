import type { AdminCustomerFilterOptions } from "../../../domain/repositories/admin/IAdminUserRepository.js";
import { AdminUserStatsDto, GetUsersResponseDto } from "../../dtos/admin.js";

export interface IGetUserUseCase {
    execute(
        search: string | undefined,
        page: number,
        limit: number,
        filters?: AdminCustomerFilterOptions
    ): Promise<{
        users: GetUsersResponseDto[];
        stats: AdminUserStatsDto;
        pagination: {
            currentPage: number;
            totalPage: number;
            totalRecords: number;
            pageSize: number;
        };
    }>;
}