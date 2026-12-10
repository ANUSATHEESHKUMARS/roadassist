import {
    AdminStats,
    ISuperAdminRepository,
} from "../../../domain/repositories/superadmin/ISuperAdminRepository.js";
import { IGetAdminsUseCase } from "../../interfaces/superadmin/IGetAdminsUseCase.js";
import { AdminUser } from "../../types/admin/AdminUser.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

export class GetAdminUseCase implements IGetAdminsUseCase {
    constructor(private readonly _superAdminRepository: ISuperAdminRepository) {}

    async execute(
        search: string | undefined,
        page: number,
        limit: number
    ): Promise<{
        admins: AdminUser[];
        pagination: {
            currentPage: number;
            totalPage: number;
            totalRecords: number;
            pageSize: number;
        };
        stats: AdminStats;
    }> {
        const safePage =
            Number.isFinite(page) && page >= 1 ? Math.floor(page) : DEFAULT_PAGE;
        const safeLimit =
            Number.isFinite(limit) && limit >= 1
                ? Math.min(MAX_LIMIT, Math.floor(limit))
                : DEFAULT_LIMIT;
        const normalizedSearch =
            typeof search === "string" && search.trim()
                ? search.trim()
                : undefined;

        const result = await this._superAdminRepository.findAdmins(
            normalizedSearch,
            safePage,
            safeLimit
        );

        const totalPage =
            result.totalRecords === 0
                ? 0
                : Math.ceil(result.totalRecords / safeLimit);

        return {
            admins: result.admins,
            pagination: {
                currentPage: safePage,
                totalPage,
                totalRecords: result.totalRecords,
                pageSize: safeLimit,
            },
            stats: result.stats,
        };
    }
}