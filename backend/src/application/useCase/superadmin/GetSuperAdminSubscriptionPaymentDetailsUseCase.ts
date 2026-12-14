import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { SuperAdminSubscriptionPaymentDetailDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IGetSuperAdminSubscriptionPaymentDetailsUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { SuperAdminSubscriptionMapper } from "../../mappers/SuperAdminSubscriptionMapper.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import { validateSuperAdminTargetId } from "../../validators/SuperAdminSubscriptionValidator.ts";

export class GetSuperAdminSubscriptionPaymentDetailsUseCase
    implements IGetSuperAdminSubscriptionPaymentDetailsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository
    ) {}

    async execute(
        actorUserId: string,
        rawPaymentId: string
    ): Promise<SuperAdminSubscriptionPaymentDetailDTO> {
        const actor = await this.userRepository.findById(actorUserId);
        assertSuperAdminReviewerAccount(actor);

        const paymentId = validateSuperAdminTargetId(
            rawPaymentId,
            "subscription payment ID",
            "INVALID_PAYMENT_ID"
        );

        if (!this.paymentRepository.findByIdWithDetails) {
            throw new Error(
                "Payment repository findByIdWithDetails is not configured"
            );
        }

        const record = await this.paymentRepository.findByIdWithDetails(paymentId);
        if (!record) {
            throw new NotfoundError(
                "Admin subscription payment not found",
                "SUBSCRIPTION_PAYMENT_NOT_FOUND"
            );
        }

        return SuperAdminSubscriptionMapper.toPaymentDetailDto(
            record.payment,
            record.user,
            record.subscription,
            new Date()
        );
    }
}

