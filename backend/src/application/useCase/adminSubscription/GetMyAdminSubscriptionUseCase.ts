import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IAdminSubscriptionRepository } from "../../../domain/repositories/IAdminSubscriptionRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type {
    AdminSubscriptionEligibilityDTO,
    MyAdminSubscriptionStatusResponseDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { IGetMyAdminSubscriptionUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { AdminSubscriptionMapper } from "../../mappers/AdminSubscriptionMapper.ts";
import { AdminSubscriptionEntitlementService } from "../../services/AdminSubscriptionEntitlementService.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

export class GetMyAdminSubscriptionUseCase
    implements IGetMyAdminSubscriptionUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly subscriptionRepository: IAdminSubscriptionRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly entitlementService: AdminSubscriptionEntitlementService,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string
    ): Promise<MyAdminSubscriptionStatusResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const now = this.clock();

        const user = await this.userRepository.findById(userId);
        if (!user || !user.userId) {
            throw new NotfoundError("User account not found", "USER_NOT_FOUND");
        }

        const [subscription, latestPayment, latestApplication, entitlement] =
            await Promise.all([
                this.subscriptionRepository.findByUserId(userId),
                this.paymentRepository.findLatestByUserId(userId),
                this.applicationRepository.findLatestByUserId(userId),
                this.entitlementService.evaluateEntitlement(user, now),
            ]);

        const identityDocument = latestApplication
            ? await this.documentRepository.findById(
                  latestApplication.identityDocumentId
              )
            : null;

        const initialCheck =
            this.entitlementService.evaluateInitialPurchaseEligibility({
                user,
                existingSubscriptionExists: subscription !== null,
                latestApplication,
                identityDocument,
                now,
            });

        const renewalCheck = this.entitlementService.evaluateRenewalEligibility({
            user,
            subscription,
        });

        const hasReconciliationBlock =
            latestPayment?.status === "requires_reconciliation";

        const eligibility: AdminSubscriptionEligibilityDTO = {
            canPurchaseInitial:
                initialCheck.eligible && !hasReconciliationBlock,
            canRenew: renewalCheck.eligible && !hasReconciliationBlock,
            ...(hasReconciliationBlock
                ? {
                      renewalReasonCode:
                          "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED",
                      renewalReason:
                          latestPayment?.failureReason ??
                          "A captured subscription payment is pending reconciliation. Check payment status before renewing.",
                  }
                : renewalCheck.reasonCode
                  ? {
                        renewalReasonCode: renewalCheck.reasonCode,
                        ...(renewalCheck.reason
                            ? { renewalReason: renewalCheck.reason }
                            : {}),
                    }
                  : {}),
            ...(initialCheck.application?.id
                ? { eligibleApplicationId: initialCheck.application.id }
                : {}),
            ...(initialCheck.application?.approvalExpiresAt
                ? {
                      approvalExpiresAt:
                          initialCheck.application.approvalExpiresAt,
                  }
                : {}),
            ...(hasReconciliationBlock && latestPayment?.id
                ? {
                      pendingReconciliationPaymentId: latestPayment.id,
                      reasonCode: "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED",
                      reason:
                          latestPayment.failureReason ??
                          "A captured subscription payment is pending reconciliation. Check payment status before attempting another purchase.",
                  }
                : initialCheck.reasonCode
                  ? {
                        reasonCode: initialCheck.reasonCode,
                        ...(initialCheck.reason
                            ? { reason: initialCheck.reason }
                            : {}),
                    }
                  : {}),
        };

        let status: MyAdminSubscriptionStatusResponseDTO["status"] = "none";
        if (user.status !== "active" || user.adminSuspended) {
            status = "suspended";
        } else if (user.isGrandfatheredAdmin) {
            status = "grandfathered";
        } else if (subscription) {
            status = subscription.getEffectiveStatus(now);
        }

        const summaryDto = subscription
            ? AdminSubscriptionMapper.toSummaryDto(subscription, now)
            : null;
        const latestPaymentDto = latestPayment
            ? AdminSubscriptionMapper.toPaymentRecordDto(latestPayment)
            : null;

        return {
            status,
            ...(summaryDto
                ? {
                      planName: summaryDto.planName,
                      startsAt: summaryDto.startsAt,
                      expiresAt: summaryDto.expiresAt,
                      remainingDays: summaryDto.remainingDays,
                  }
                : { remainingDays: 0 }),
            isGrandfatheredAdmin: Boolean(user.isGrandfatheredAdmin),
            adminSuspended: Boolean(user.adminSuspended),
            canAccessAdmin: entitlement.entitled,
            subscription: summaryDto,
            eligibility,
            latestPayment: latestPaymentDto,
        };
    }
}

