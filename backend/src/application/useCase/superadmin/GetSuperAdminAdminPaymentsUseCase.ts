import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { AdminSubscriptionPaymentRecordDTO } from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { IGetSuperAdminAdminPaymentsUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { AdminSubscriptionMapper } from "../../mappers/AdminSubscriptionMapper.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import {
    validateSuperAdminPaymentListQuery,
    validateSuperAdminTargetId,
} from "../../validators/SuperAdminSubscriptionValidator.ts";

export class GetSuperAdminAdminPaymentsUseCase
    implements IGetSuperAdminAdminPaymentsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository
    ) {}

    async execute(
        actorUserId: string,
        rawTargetUserId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<{
        payments: AdminSubscriptionPaymentRecordDTO[];
        pagination: {
            currentPage: number;
            totalPage: number;
            totalRecords: number;
            pageSize: number;
        };
    }> {
        const actor = await this.userRepository.findById(actorUserId);
        assertSuperAdminReviewerAccount(actor);

        const targetUserId = validateSuperAdminTargetId(
            rawTargetUserId,
            "Admin user ID",
            "INVALID_ADMIN_ID"
        );

        const targetUser = await this.userRepository.findById(targetUserId);
        if (!targetUser || !targetUser.roles.includes("admin")) {
            throw new NotfoundError("Admin account not found", "ADMIN_NOT_FOUND");
        }

        const query = validateSuperAdminPaymentListQuery({
            page: rawPage,
            limit: rawLimit,
        });

        const result = await this.paymentRepository.findHistoryByUserId(
            targetUserId,
            query.page,
            query.limit
        );

        const totalPage =
            result.total === 0 ? 0 : Math.ceil(result.total / query.limit);

        return {
            payments: result.payments.map((payment) =>
                AdminSubscriptionMapper.toPaymentRecordDto(payment)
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

