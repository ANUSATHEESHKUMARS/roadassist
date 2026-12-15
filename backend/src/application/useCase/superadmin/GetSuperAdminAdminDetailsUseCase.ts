import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { ISuperAdminRepository } from "../../../domain/repositories/superadmin/ISuperAdminRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { SuperAdminAdminDetailDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IAdminSubscriptionEntitlementService } from "../../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import type { IGetSuperAdminAdminDetailsUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { SuperAdminSubscriptionMapper } from "../../mappers/SuperAdminSubscriptionMapper.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import { validateSuperAdminTargetId } from "../../validators/SuperAdminSubscriptionValidator.ts";

const RECENT_PAYMENTS_LIMIT = 10;

export class GetSuperAdminAdminDetailsUseCase
    implements IGetSuperAdminAdminDetailsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly superAdminRepository: ISuperAdminRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly entitlementService: IAdminSubscriptionEntitlementService
    ) {}

    async execute(
        actorUserId: string,
        rawTargetUserId: string
    ): Promise<SuperAdminAdminDetailDTO> {
        const actor = await this.userRepository.findById(actorUserId);
        assertSuperAdminReviewerAccount(actor);

        const targetUserId = validateSuperAdminTargetId(
            rawTargetUserId,
            "Admin user ID",
            "INVALID_ADMIN_ID"
        );

        if (!this.superAdminRepository.findAdminByIdWithSubscription) {
            throw new Error(
                "Super Admin repository findAdminByIdWithSubscription is not configured"
            );
        }

        const [record, paymentHistory] = await Promise.all([
            this.superAdminRepository.findAdminByIdWithSubscription(targetUserId),
            this.paymentRepository.findHistoryByUserId(
                targetUserId,
                1,
                RECENT_PAYMENTS_LIMIT
            ),
        ]);

        if (!record) {
            throw new NotfoundError("Admin account not found", "ADMIN_NOT_FOUND");
        }

        const now = new Date();
        const entitlement =
            this.entitlementService.evaluateWithResolvedSubscription(
                record.user,
                record.subscription,
                now
            );

        return SuperAdminSubscriptionMapper.toAdminDetailDto(
            record.user,
            record.subscription,
            entitlement,
            paymentHistory.payments,
            now
        );
    }
}

