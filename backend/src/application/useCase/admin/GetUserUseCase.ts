import {
    AdminCustomerFilterOptions,
    IAdminUserRepository,
} from "../../../domain/repositories/admin/IAdminUserRepository.js";
import { AdminUserStatsDto, GetUsersResponseDto } from "../../dtos/admin.js";
import { IGetUserUseCase } from "../../interfaces/admin/IGetUserUseCase.js";

export class GetUserUseCase implements IGetUserUseCase {
  constructor(
    private adminUserRepository: IAdminUserRepository
  ) { }
  async execute(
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
  }> {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const safeLimit =
      Number.isFinite(limit) && limit >= 1
        ? Math.min(100, Math.floor(limit))
        : 10;

    const result = await this.adminUserRepository.findAllUser(
      search,
      safePage,
      safeLimit,
      filters
    );
    const totalPage = Math.ceil(result.totalRecords / safeLimit);

    const users: GetUsersResponseDto[] = result.users.map((user) => ({
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      roles: user.roles,
      activeRole: user.activeRole,
      authProvider: user.authProvider,
      status: user.status,
    }));

    return {
      users,
      stats: result.stats,
      pagination: {
        currentPage: safePage,
        totalPage,
        totalRecords: result.totalRecords,
        pageSize: safeLimit,
      },
    };
  }
}




