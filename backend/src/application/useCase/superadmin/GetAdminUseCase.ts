import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import {
    AdminStats,
    ISuperAdminRepository,
} from "../../../domain/repositories/superadmin/ISuperAdminRepository.js";
import type { SuperAdminAdminListResponseDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IAdminSubscriptionEntitlementService } from "../../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import { IGetAdminsUseCase } from "../../interfaces/superadmin/IGetAdminsUseCase.js";
import { SuperAdminSubscriptionMapper } from "../../mappers/SuperAdminSubscriptionMapper.ts";
import { AdminUser } from "../../types/admin/AdminUser.js";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import { validateSuperAdminAdminListQuery } from "../../validators/SuperAdminSubscriptionValidator.ts";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

export class GetAdminUseCase implements IGetAdminsUseCase {
    constructor(
        private readonly _superAdminRepository: ISuperAdminRepository,
        private readonly _userRepository?: IUserRepository,
        private readonly _entitlementService?: IAdminSubscriptionEntitlementService
    ) {}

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

    async executeForSuperAdmin(
        actorUserId: string,
        rawQuery: unknown
    ): Promise<SuperAdminAdminListResponseDTO> {
        if (this._userRepository) {
            const actor = await this._userRepository.findById(actorUserId);
            assertSuperAdminReviewerAccount(actor);
        }

        const query = validateSuperAdminAdminListQuery(rawQuery);
        const now = new Date();

        if (
            !this._superAdminRepository.findAdminsWithSubscriptionFilter ||
            !this._superAdminRepository.getAdminSubscriptionStatistics ||
            !this._entitlementService
        ) {
            throw new Error(
                "Super Admin subscription list dependencies are not configured"
            );
        }

        const [filteredResult, fullStats] = await Promise.all([
            this._superAdminRepository.findAdminsWithSubscriptionFilter({
                filter: query.status,
                page: query.page,
                limit: query.limit,
                now,
                ...(query.search !== undefined ? { search: query.search } : {}),
                ...(query.planId !== undefined ? { planId: query.planId } : {}),
            }),
            this._superAdminRepository.getAdminSubscriptionStatistics(now),
        ]);

        const entitlementService = this._entitlementService;
        const admins = filteredResult.rows.map((row) => {
            const entitlement = entitlementService.evaluateWithResolvedSubscription(
                row.user,
                row.subscription,
                now
            );
            return SuperAdminSubscriptionMapper.toAdminListItemDto(
                row.user,
                row.subscription,
                entitlement,
                now
            );
        });

        const totalPage =
            filteredResult.totalRecords === 0
                ? 0
                : Math.ceil(filteredResult.totalRecords / query.limit);

        return {
            admins,
            pagination: {
                currentPage: query.page,
                totalPage,
                totalRecords: filteredResult.totalRecords,
                pageSize: query.limit,
            },
            stats: {
                totalAdmins: fullStats.totalAdmins,
                activeAdmins: fullStats.activeAdmins,
                blockedAdmins: fullStats.blockedAdmins,
            },
        };
    }
}