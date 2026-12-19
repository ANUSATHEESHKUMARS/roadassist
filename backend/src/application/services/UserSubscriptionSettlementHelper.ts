import { UserSubscription } from "../../domain/userSubscription/UserSubscription.js";
import type { UserSubscriptionPayment } from "../../domain/userSubscription/UserSubscriptionPayment.js";
import { WalletTransaction } from "../../domain/User/entities/WalletTransaction.js";
import type { IUserSubscriptionPaymentRepository } from "../../domain/repositories/IUserSubscriptionPaymentRepository.js";
import type { IUserSubscriptionRepository } from "../../domain/repositories/IUserSubscriptionRepository.js";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../domain/repositories/IWalletTransactionRepository.js";
import type { ITransactionManager } from "../../infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import { NotfoundError } from "../../shared/errors/NotFoundError.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../constants/walletConfig.js";

export interface SettleCapturedUserSubscriptionPaymentParams {
    paymentId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string | undefined;
    paidAt: Date;
    now?: Date | undefined;
}

export interface SettleCapturedUserSubscriptionPaymentResult {
    activated: boolean;
    alreadyProcessed: boolean;
    payment: UserSubscriptionPayment;
    subscription: UserSubscription | null;
}

export class UserSubscriptionSettlementHelper {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly transactionManager: ITransactionManager,
        private readonly walletRepository: IWalletRepository,
        private readonly walletTransactionRepository: IWalletTransactionRepository
    ) {}

    async settleCapturedPayment(
        params: SettleCapturedUserSubscriptionPaymentParams
    ): Promise<SettleCapturedUserSubscriptionPaymentResult> {
        const now = params.now ?? new Date();

        return await this.transactionManager.execute(async (transaction) => {
            const freshPayment = await this.paymentRepository.findById(
                params.paymentId,
                transaction
            );

            if (!freshPayment || !freshPayment.id) {
                throw new NotfoundError(
                    "User subscription payment record not found",
                    "SUBSCRIPTION_PAYMENT_NOT_FOUND"
                );
            }

            if (freshPayment.status === "refunded") {
                return {
                    activated: false,
                    alreadyProcessed: true,
                    payment: freshPayment,
                    subscription: await this.subscriptionRepository.findByUserId(
                        freshPayment.userId,
                        transaction
                    ),
                };
            }

            if (freshPayment.status === "captured") {
                await this.ensureSubscriptionRevenueCredited(
                    freshPayment,
                    transaction
                );
                return {
                    activated: true,
                    alreadyProcessed: true,
                    payment: freshPayment,
                    subscription: await this.subscriptionRepository.findByUserId(
                        freshPayment.userId,
                        transaction
                    ),
                };
            }

            if (
                freshPayment.razorpayPaymentId &&
                freshPayment.razorpayPaymentId !== params.razorpayPaymentId
            ) {
                const flagged =
                    await this.paymentRepository.markNonActivatedState(
                        {
                            paymentId: freshPayment.id,
                            targetStatus: "requires_reconciliation",
                            failureReason:
                                "Captured payment ID differs from previously recorded payment ID",
                            paidAt: params.paidAt,
                        },
                        transaction
                    );
                return {
                    activated: false,
                    alreadyProcessed: false,
                    payment: flagged ?? freshPayment,
                    subscription: await this.subscriptionRepository.findByUserId(
                        freshPayment.userId,
                        transaction
                    ),
                };
            }

            const user = await this.userRepository.findById(freshPayment.userId);
            if (!user || user.status !== "active") {
                const flagged =
                    await this.paymentRepository.markNonActivatedState(
                        {
                            paymentId: freshPayment.id,
                            targetStatus: "requires_reconciliation",
                            failureReason:
                                "User account is missing or inactive during subscription settlement",
                            razorpayPaymentId: params.razorpayPaymentId,
                            razorpaySignature: params.razorpaySignature,
                            paidAt: params.paidAt,
                        },
                        transaction
                    );
                return {
                    activated: false,
                    alreadyProcessed: false,
                    payment: flagged ?? freshPayment,
                    subscription: null,
                };
            }

            const existingSubscription =
                await this.subscriptionRepository.findByUserId(
                    freshPayment.userId,
                    transaction
                );

            let settledSubscription: UserSubscription;

            if (existingSubscription && existingSubscription.id) {
                const { newExpiresAt } =
                    existingSubscription.calculateRenewalWindow(
                        now,
                        freshPayment.planSnapshot.durationDays
                    );

                const extended =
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

                if (!extended) {
                    throw new ConflictError(
                        "Concurrent user subscription update detected; please retry verification",
                        "SUBSCRIPTION_CONCURRENT_MODIFICATION"
                    );
                }

                settledSubscription = extended;
            } else {
                const initialSub = UserSubscription.createInitial({
                    userId: freshPayment.userId,
                    planSnapshot: freshPayment.planSnapshot,
                    startsAt: now,
                    latestPaymentId: freshPayment.id,
                });

                settledSubscription =
                    await this.subscriptionRepository.createInitial(
                        initialSub,
                        transaction
                    );
            }

            const capturedPayment =
                await this.paymentRepository.markProcessedCaptured(
                    {
                        paymentId: freshPayment.id,
                        razorpayPaymentId: params.razorpayPaymentId,
                        razorpaySignature: params.razorpaySignature,
                        subscriptionId: settledSubscription.id!,
                        paidAt: params.paidAt,
                        processedAt: now,
                    },
                    transaction
                );

            if (!capturedPayment) {
                throw new ConflictError(
                    "Concurrent subscription payment state transition detected",
                    "SUBSCRIPTION_PAYMENT_CONFLICT"
                );
            }

            await this.ensureSubscriptionRevenueCredited(
                capturedPayment,
                transaction
            );

            return {
                activated: true,
                alreadyProcessed: false,
                payment: capturedPayment,
                subscription: settledSubscription,
            };
        });
    }

    private async ensureSubscriptionRevenueCredited(
        payment: UserSubscriptionPayment,
        transaction: ITransactionContext
    ): Promise<void> {
        if (!payment.id) {
            return;
        }

        const idempotencyKey = `user_subscription_revenue:${payment.id}`;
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
            type: "USER_SUBSCRIPTION_REVENUE_CREDITED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: payment.amountInPaise,
            currency: payment.currency,
            previousBalancePaise: mutation.previousBalancePaise,
            newBalancePaise: mutation.newBalancePaise,
            status: "posted",
            referenceType: "user_subscription_payment",
            referenceId: payment.id,
            idempotencyKey,
            description: `User subscription revenue (${payment.planSnapshot.name})`,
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

