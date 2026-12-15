import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../../constants/walletConfig.js";
import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { ISuperAdminRepository } from "../../../domain/repositories/superadmin/ISuperAdminRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type { IWalletEarningsSummaryRepository } from "../../../domain/repositories/IWalletTransactionRepository.js";
import type { SuperAdminAdminSubscriptionStatsDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IGetSuperAdminSubscriptionStatsUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";

const GROSS_REVENUE_DISCLAIMER =
    "Gross recorded ADMIN_SUBSCRIPTION_REVENUE_CREDITED credits in the platform revenue ledger; does not deduct Razorpay gateway fees, refunds, or external chargebacks.";

export class GetSuperAdminSubscriptionStatsUseCase
    implements IGetSuperAdminSubscriptionStatsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly superAdminRepository: ISuperAdminRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly walletRepository: IWalletRepository,
        private readonly walletEarningsSummaryRepository: IWalletEarningsSummaryRepository
    ) {}

    async execute(
        actorUserId: string
    ): Promise<SuperAdminAdminSubscriptionStatsDTO> {
        const actor = await this.userRepository.findById(actorUserId);
        assertSuperAdminReviewerAccount(actor);

        if (
            !this.superAdminRepository.getAdminSubscriptionStatistics ||
            !this.paymentRepository.countReconciliationRequired ||
            !this.walletEarningsSummaryRepository.getSubscriptionRevenueSummary
        ) {
            throw new Error(
                "Super Admin subscription statistics dependencies are not configured"
            );
        }

        const now = new Date();
        const [
            adminStats,
            reconciliationRequiredPayments,
            successfulSubscriptionPayments,
            platformWallet,
        ] = await Promise.all([
            this.superAdminRepository.getAdminSubscriptionStatistics(now),
            this.paymentRepository.countReconciliationRequired(),
            this.paymentRepository.countSuccessfulPayments
                ? this.paymentRepository.countSuccessfulPayments()
                : Promise.resolve(0),
            this.walletRepository.findByOwner(
                "platform_revenue",
                SYSTEM_PLATFORM_REVENUE_OWNER_KEY
            ),
        ]);

        let grossSubscriptionRevenuePaise = 0;
        let recordedRevenueEntriesCount = 0;

        if (platformWallet?.id) {
            const revenueSummary =
                await this.walletEarningsSummaryRepository.getSubscriptionRevenueSummary(
                    platformWallet.id
                );
            grossSubscriptionRevenuePaise = revenueSummary.grossRevenuePaise;
            recordedRevenueEntriesCount = revenueSummary.entriesCount;
        }

        return {
            totalAdmins: adminStats.totalAdmins,
            activeAdmins: adminStats.activeAdmins,
            blockedAdmins: adminStats.blockedAdmins,
            activePaidSubscriptions: adminStats.activePaidSubscriptions,
            expiredPaidSubscriptions: adminStats.expiredPaidSubscriptions,
            grandfatheredAdmins: adminStats.grandfatheredAdmins,
            suspendedAdmins: adminStats.suspendedAdmins,
            missingSubscriptionRecords: adminStats.missingSubscriptionRecords,
            successfulSubscriptionPayments,
            reconciliationRequiredPayments,
            grossSubscriptionRevenuePaise,
            recordedRevenueEntriesCount,
            grossRevenueDisclaimer: GROSS_REVENUE_DISCLAIMER,
        };
    }
}

