import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { SuperAdminSubscriptionPaymentListResponseDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IGetSuperAdminSubscriptionPaymentsUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { SuperAdminSubscriptionMapper } from "../../mappers/SuperAdminSubscriptionMapper.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import { validateSuperAdminPaymentListQuery } from "../../validators/SuperAdminSubscriptionValidator.ts";

export class GetSuperAdminSubscriptionPaymentsUseCase
    implements IGetSuperAdminSubscriptionPaymentsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository
    ) {}

    async execute(
        actorUserId: string,
        rawQuery: unknown
    ): Promise<SuperAdminSubscriptionPaymentListResponseDTO> {
        const actor = await this.userRepository.findById(actorUserId);
        assertSuperAdminReviewerAccount(actor);

        if (!this.paymentRepository.findPaginatedForSuperAdmin) {
            throw new Error(
                "Payment repository findPaginatedForSuperAdmin is not configured"
            );
        }

        const query = validateSuperAdminPaymentListQuery(rawQuery);
        const result = await this.paymentRepository.findPaginatedForSuperAdmin({
            status: query.status,
            purchaseType: query.purchaseType,
            page: query.page,
            limit: query.limit,
            ...(query.search !== undefined ? { search: query.search } : {}),
            ...(query.planId !== undefined ? { planId: query.planId } : {}),
            ...(query.userId !== undefined ? { userId: query.userId } : {}),
            ...(query.requiresReconciliation !== undefined
                ? { requiresReconciliation: query.requiresReconciliation }
                : {}),
            ...(query.fromDate !== undefined ? { fromDate: query.fromDate } : {}),
            ...(query.toDate !== undefined ? { toDate: query.toDate } : {}),
        });

        const totalPage =
            result.total === 0 ? 0 : Math.ceil(result.total / query.limit);

        return {
            payments: result.payments.map((payment) =>
                SuperAdminSubscriptionMapper.toPaymentItemDto(
                    payment,
                    result.usersById.get(payment.userId) ?? null
                )
            ),
            pagination: {
                currentPage: query.page,
                totalPage,
                totalRecords: result.total,
                pageSize: query.limit,
            },
        };
    }
}
