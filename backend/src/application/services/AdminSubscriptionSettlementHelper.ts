import { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import type { AdminSubscriptionPayment } from "../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { IAdminApplicationRepository } from "../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IAdminSubscriptionPaymentRepository } from "../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IAdminSubscriptionRepository } from "../../domain/repositories/IAdminSubscriptionRepository.ts";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../domain/repositories/IWalletTransactionRepository.js";
import { WalletTransaction } from "../../domain/User/entities/WalletTransaction.js";
import type { User } from "../../domain/User/entities/User.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.ts";
import type { ITransactionManager } from "../../infrastructure/databases/interface/IMongoTransactionManger.ts";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../constants/walletConfig.js";
import type { VerifyAdminSubscriptionPaymentResponseDTO } from "../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import { AdminSubscriptionMapper } from "../mappers/AdminSubscriptionMapper.ts";

export interface SettleCapturedSubscriptionPaymentInput {
    payment: AdminSubscriptionPayment;
    razorpayPaymentId: string;
    razorpaySignature?: string;
}

type SettlementOutcome =
    | {
          kind: "settled";
          alreadyProcessed: boolean;
          subscription: AdminSubscription;
          payment: AdminSubscriptionPayment;
          user: User;
          settledAt: Date;
      }
    | {
          kind: "reconciliation";
          reason: string;
      }
    | {
          kind: "conflict";
          reason: string;
          errorCode: string;
      };

export class AdminSubscriptionSettlementHelper {
    constructor(
        private readonly subscriptionRepository: IAdminSubscriptionRepository,
        private readonly subscriptionPaymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly userRepository: IUserRepository,
        private readonly transactionManager: ITransactionManager,
        private readonly walletRepository?: IWalletRepository,
        private readonly walletTransactionRepository?: IWalletTransactionRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async settleCapturedPayment(
        input: SettleCapturedSubscriptionPaymentInput
    ): Promise<VerifyAdminSubscriptionPaymentResponseDTO> {
        const now = this.clock();

        const outcome: SettlementOutcome =
            await this.transactionManager.execute(async (transaction) => {
                const freshPayment =
                    await this.subscriptionPaymentRepository.findById(
                        input.payment.id!,
                        transaction
                    );

                if (!freshPayment || !freshPayment.id) {
                    return {
                        kind: "conflict",
                        reason: "Admin subscription payment record not found during settlement",
                        errorCode: "SUBSCRIPTION_PAYMENT_NOT_FOUND",
                    };
                }

                const freshUser = await this.userRepository.findById(
                    freshPayment.userId
                );
                if (!freshUser || !freshUser.userId) {
                    return {
                        kind: "conflict",
                        reason: "Applicant account not found during settlement",
                        errorCode: "USER_NOT_FOUND",
                    };
                }

                // Idempotent branch: already captured & processed
                if (freshPayment.status === "captured") {
                    if (
                        freshPayment.razorpayPaymentId &&
                        freshPayment.razorpayPaymentId !== input.razorpayPaymentId
                    ) {
                        return {
                            kind: "conflict",
                            reason: "Different Razorpay payment ID received for already captured order",
                            errorCode: "PAYMENT_ID_MISMATCH",
                        };
                    }

                    const existingSub =
                        await this.subscriptionRepository.findByUserId(
                            freshPayment.userId,
                            transaction
                        );
                    if (!existingSub) {
                        return {
                            kind: "reconciliation",
                            reason: "Captured payment missing corresponding Admin subscription; manual reconciliation required.",
                        };
                    }

                    await this.ensureSubscriptionRevenueCredited(
                        freshPayment,
                        transaction
                    );

                    return {
                        kind: "settled",
                        alreadyProcessed: true,
                        subscription: existingSub,
                        payment: freshPayment,
                        user: freshUser,
                        settledAt: now,
                    };
                }

                if (freshPayment.status === "refunded") {
                    return {
                        kind: "conflict",
                        reason: "Subscription payment has been refunded",
                        errorCode: "PAYMENT_ALREADY_REFUNDED",
                    };
                }

                if (freshPayment.purchaseType === "renewal") {
                    const existingSubscription =
                        await this.subscriptionRepository.findByUserId(
                            freshPayment.userId,
                            transaction
                        );

                    const isAccountValidForRenewal =
                        freshUser.status === "active" &&
                        !freshUser.adminSuspended &&
                        !freshUser.isGrandfatheredAdmin &&
                        freshUser.roles.includes("admin");

                    if (
                        !existingSubscription ||
                        !existingSubscription.id ||
                        !isAccountValidForRenewal ||
                        freshPayment.isCheckoutExpired(now)
                    ) {
                        const reason = !existingSubscription?.id
                            ? "Renewal payment captured without an existing paid Admin subscription; preserved safely for reconciliation"
                            : freshPayment.isCheckoutExpired(now)
                              ? "Renewal payment captured after local checkout deadline expired; preserved safely for reconciliation"
                              : "Renewal payment captured while account is blocked, suspended, or ineligible; preserved safely for reconciliation";

                        await this.subscriptionPaymentRepository.markNonActivatedState(
                            {
                                paymentId: freshPayment.id,
                                targetStatus: "requires_reconciliation",
                                razorpayPaymentId: input.razorpayPaymentId,
                                paidAt: now,
                                failureReason: reason,
                            },
                            transaction
                        );
                        return {
                            kind: "reconciliation",
                            reason,
                        };
                    }

                    const { newExpiresAt } =
                        existingSubscription.calculateRenewalWindow(
                            now,
                            freshPayment.planSnapshot.durationDays
                        );

                    const extendedSub =
                        await this.subscriptionRepository.extendValidity(
                            {
                                subscriptionId: existingSubscription.id,
                                expectedExpiresAt: existingSubscription.expiresAt,
                                newExpiresAt,
                                planId: freshPayment.planId,
                                planSnapshot: freshPayment.planSnapshot,
                                latestPaymentId: freshPayment.id,
                            },
                            transaction
                        );

                    if (!extendedSub) {
                        throw new ConflictError(
                            "Concurrent Admin subscription renewal conflict; please retry",
                            "SUBSCRIPTION_RENEWAL_CONFLICT"
                        );
                    }

                    const updatedPayment =
                        await this.subscriptionPaymentRepository.markProcessedCaptured(
                            {
                                paymentId: freshPayment.id,
                                razorpayPaymentId: input.razorpayPaymentId,
                                ...(input.razorpaySignature !== undefined
                                    ? { razorpaySignature: input.razorpaySignature }
                                    : {}),
                                subscriptionId: extendedSub.id!,
                                paidAt: now,
                                processedAt: now,
                            },
                            transaction
                        );

                    if (!updatedPayment) {
                        throw new ConflictError(
                            "Concurrent Admin subscription renewal payment conflict",
                            "SUBSCRIPTION_PAYMENT_CONFLICT"
                        );
                    }

                    await this.ensureSubscriptionRevenueCredited(
                        updatedPayment,
                        transaction
                    );

                    return {
                        kind: "settled",
                        alreadyProcessed: false,
                        subscription: extendedSub,
                        payment: updatedPayment,
                        user: freshUser,
                        settledAt: now,
                    };
                }

                if (freshPayment.purchaseType !== "initial") {
                    return {
                        kind: "reconciliation",
                        reason: `Unsupported purchaseType '${freshPayment.purchaseType}' captured; persisted for reconciliation.`,
                    };
                }

                const existingSubscription =
                    await this.subscriptionRepository.findByUserId(
                        freshPayment.userId,
                        transaction
                    );
                if (existingSubscription) {
                    await this.subscriptionPaymentRepository.markNonActivatedState(
                        {
                            paymentId: freshPayment.id,
                            targetStatus: "requires_reconciliation",
                            razorpayPaymentId: input.razorpayPaymentId,
                            paidAt: now,
                            failureReason:
                                "Duplicate captured payment after subscription already exists; requires refund/reconciliation review",
                        },
                        transaction
                    );
                    return {
                        kind: "reconciliation",
                        reason: "Subscription already active on account; captured payment saved for refund/reconciliation review.",
                    };
                }

                const application = freshPayment.applicationId
                    ? await this.applicationRepository.findById(
                          freshPayment.applicationId
                      )
                    : null;
                const document = application
                    ? await this.documentRepository.findById(
                          application.identityDocumentId
                      )
                    : null;

                const isApplicationApprovedAndValid = Boolean(
                    application &&
                        application.userId === freshPayment.userId &&
                        application.getEffectiveStatus(now) === "approved" &&
                        document &&
                        document.uploadStatus === "attached" &&
                        document.attachedApplicationId === application.id &&
                        document.scanStatus !== "infected" &&
                        document.isIdentityVerified()
                );

                const isAccountValid =
                    freshUser.status === "active" &&
                    !freshUser.adminSuspended &&
                    !freshUser.isGrandfatheredAdmin;

                if (
                    !isAccountValid ||
                    !isApplicationApprovedAndValid ||
                    freshPayment.isCheckoutExpired(now)
                ) {
                    const reason = freshPayment.isCheckoutExpired(now)
                        ? "Payment captured after local checkout deadline expired; preserved safely for reconciliation"
                        : !isApplicationApprovedAndValid
                          ? "Payment captured after application eligibility/approval expired; preserved safely for reconciliation"
                          : "Payment captured while account is blocked or suspended; preserved safely for reconciliation";

                    await this.subscriptionPaymentRepository.markNonActivatedState(
                        {
                            paymentId: freshPayment.id,
                            targetStatus: "requires_reconciliation",
                            razorpayPaymentId: input.razorpayPaymentId,
                            paidAt: now,
                            failureReason: reason,
                        },
                        transaction
                    );
                    return {
                        kind: "reconciliation",
                        reason,
                    };
                }

                const newSubscription = AdminSubscription.createInitial({
                    userId: freshUser.userId,
                    applicationId: application!.id!,
                    planSnapshot: freshPayment.planSnapshot,
                    startsAt: now,
                    latestPaymentId: freshPayment.id,
                });

                const createdSub =
                    await this.subscriptionRepository.createInitial(
                        newSubscription,
                        transaction
                    );

                const updatedPayment =
                    await this.subscriptionPaymentRepository.markProcessedCaptured(
                        {
                            paymentId: freshPayment.id,
                            razorpayPaymentId: input.razorpayPaymentId,
                            ...(input.razorpaySignature !== undefined
                                ? { razorpaySignature: input.razorpaySignature }
                                : {}),
                            subscriptionId: createdSub.id!,
                            paidAt: now,
                            processedAt: now,
                        },
                        transaction
                    );

                if (!updatedPayment) {
                    throw new ConflictError(
                        "Concurrent Admin subscription payment processing conflict",
                        "SUBSCRIPTION_PAYMENT_CONFLICT"
                    );
                }

                const updatedUser = await this.userRepository.addRole(
                    freshUser.userId,
                    "admin",
                    transaction
                );
                if (!updatedUser) {
                    throw new ConflictError(
                        "Unable to grant Admin role during subscription activation",
                        "ROLE_ASSIGNMENT_FAILED"
                    );
                }

                await this.ensureSubscriptionRevenueCredited(
                    updatedPayment,
                    transaction
                );

                return {
                    kind: "settled",
                    alreadyProcessed: false,
                    subscription: createdSub,
                    payment: updatedPayment,
                    user: updatedUser,
                    settledAt: now,
                };
            });

        if (outcome.kind === "reconciliation") {
            throw new ConflictError(
                outcome.reason,
                "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
            );
        }

        if (outcome.kind === "conflict") {
            throw new ConflictError(outcome.reason, outcome.errorCode);
        }

        const subDto = AdminSubscriptionMapper.toSummaryDto(
            outcome.subscription,
            outcome.settledAt
        );
        const paymentDto = AdminSubscriptionMapper.toPaymentRecordDto(
            outcome.payment
        );

        return {
            alreadyProcessed: outcome.alreadyProcessed,
            status: "active",
            planName: outcome.subscription.planSnapshot.name,
            startsAt: outcome.subscription.startsAt,
            expiresAt: outcome.subscription.expiresAt,
            canAccessAdmin:
                outcome.user.status === "active" &&
                !outcome.user.adminSuspended &&
                outcome.user.roles.includes("admin") &&
                outcome.subscription.isActive(outcome.settledAt),
            roles: [...outcome.user.roles],
            activeRole: outcome.user.activeRole,
            subscription: subDto,
            payment: paymentDto,
        };
    }

    private async ensureSubscriptionRevenueCredited(
        payment: AdminSubscriptionPayment,
        transaction: ITransactionContext
    ): Promise<void> {
        if (
            !this.walletRepository ||
            !this.walletTransactionRepository ||
            !payment.id
        ) {
            return;
        }

        const idempotencyKey = `admin_sub_rev:${payment.id}`;
        const existingEntry =
            await this.walletTransactionRepository.findByIdempotencyKey(
                idempotencyKey,
                transaction
            );
        if (existingEntry) {
            return;
        }

        const wallet = await this.walletRepository.findOrCreateWallet(
            {
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                isWithdrawable: false,
            },
            transaction
        );

        const mutation = await this.walletRepository.creditAvailableBalance(
            wallet.id!,
            payment.amountInPaise,
            transaction
        );

        const entry = WalletTransaction.create({
            walletId: wallet.id!,
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            type: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: payment.amountInPaise,
            currency: payment.currency,
            previousBalancePaise: mutation.previousBalancePaise,
            newBalancePaise: mutation.newBalancePaise,
            status: "posted",
            referenceType: "admin_subscription_payment",
            referenceId: payment.id,
            idempotencyKey,
            description: `Admin subscription revenue (${payment.planSnapshot.name})`,
            metadata: {
                planCode: payment.planSnapshot.code,
                purchaseType: payment.purchaseType,
                subscriberUserId: payment.userId,
                razorpayOrderId: payment.razorpayOrderId,
            },
        });

        await this.walletTransactionRepository.createEntry(entry, transaction);
    }
}

