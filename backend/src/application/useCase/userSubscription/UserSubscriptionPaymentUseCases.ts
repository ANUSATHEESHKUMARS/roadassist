import { randomUUID } from "node:crypto";
import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IUserSubscriptionPaymentRepository } from "../../../domain/repositories/IUserSubscriptionPaymentRepository.js";
import type { IUserSubscriptionPlanRepository } from "../../../domain/repositories/IUserSubscriptionPlanRepository.js";
import type { IUserSubscriptionRepository } from "../../../domain/repositories/IUserSubscriptionRepository.js";
import { ScheduledBookingEligibilityPolicy } from "../../../domain/userSubscription/ScheduledBookingEligibilityPolicy.js";
import type { UserSubscriptionPlanSnapshot } from "../../../domain/userSubscription/UserSubscription.js";
import {
    UserSubscriptionPayment,
    type UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import {
    USER_SUBSCRIPTION_CHECKOUT_TTL_MS,
    type CheckUserSubscriptionPaymentStatusDTO,
    type UserSubscriptionOrderResponseDTO,
    type UserSubscriptionPaymentDTO,
    type UserSubscriptionPaymentVerificationResultDTO,
    type UserSubscriptionStatusResponseDTO,
    type VerifyUserSubscriptionPaymentDTO,
} from "../../dtos/userSubscription/UserSubscriptionDtos.js";
import type {
    ICreateUserSubscriptionOrderUseCase,
    IGetMyUserSubscriptionUseCase,
    IGetUserSubscriptionHistoryUseCase,
    IRecoverUserSubscriptionPaymentUseCase,
    IVerifyUserSubscriptionPaymentUseCase,
} from "../../interfaces/userSubscription/IUserSubscriptionUseCases.js";
import { UserSubscriptionMapper } from "../../mappers/UserSubscriptionMapper.js";
import type { UserSubscriptionSettlementHelper } from "../../services/UserSubscriptionSettlementHelper.js";

function snapshotsMatch(
    a: UserSubscriptionPlanSnapshot,
    b: UserSubscriptionPlanSnapshot
): boolean {
    return (
        a.planId === b.planId &&
        a.code === b.code &&
        a.name === b.name &&
        a.pricePaise === b.pricePaise &&
        a.durationDays === b.durationDays &&
        a.currency === b.currency
    );
}

function isRazorpayPaymentCaptured(status: string, captured?: boolean): boolean {
    return status === "captured" || captured === true;
}

export class GetMyUserSubscriptionUseCase
    implements IGetMyUserSubscriptionUseCase
{
    constructor(
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly bookingRepository: IBookingRepository
    ) {}

    async execute(userId: string): Promise<UserSubscriptionStatusResponseDTO> {
        const now = new Date();
        await this.bookingRepository.expireStaleReservations(now);

        const [subscription, latestPayment, latestCompletedAt, activeBooking] =
            await Promise.all([
                this.subscriptionRepository.findByUserId(userId),
                this.paymentRepository.findLatestByUserId(userId),
                this.bookingRepository.findLatestCompletedScheduledByUserId
                    ? this.bookingRepository.findLatestCompletedScheduledByUserId(
                          userId
                      )
                    : Promise.resolve(null),
                this.bookingRepository.findBlockingActiveScheduledByUserId
                    ? this.bookingRepository.findBlockingActiveScheduledByUserId(
                          userId
                      )
                    : Promise.resolve(null),
            ]);

        const isPremiumActive = Boolean(subscription && subscription.isActive(now));
        const eligibility = ScheduledBookingEligibilityPolicy.evaluate({
            subscription,
            latestCompletedBookingAt: latestCompletedAt,
            activeScheduledBooking: activeBooking,
            now,
        });

        const hasReconciliationBlock =
            latestPayment?.status === "requires_reconciliation";

        return {
            status: subscription
                ? subscription.getEffectiveStatus(now)
                : "none",
            isPremiumActive,
            canPurchaseInitial: !subscription && !hasReconciliationBlock,
            canRenew: Boolean(subscription) && !hasReconciliationBlock,
            subscription: subscription
                ? UserSubscriptionMapper.toSubscriptionDTO(subscription, now)
                : null,
            latestPayment: latestPayment
                ? UserSubscriptionMapper.toPaymentDTO(latestPayment)
                : null,
            bookingEligibility:
                UserSubscriptionMapper.toEligibilityDTO(eligibility),
        };
    }
}

export class GetUserSubscriptionHistoryUseCase
    implements IGetUserSubscriptionHistoryUseCase
{
    constructor(
        private readonly paymentRepository: IUserSubscriptionPaymentRepository
    ) {}

    async execute(
        userId: string,
        page = 1,
        limit = 10
    ): Promise<{
        items: UserSubscriptionPaymentDTO[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    }> {
        const safePage = Math.max(1, Math.floor(page));
        const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
        const result = await this.paymentRepository.findHistoryByUserId(
            userId,
            safePage,
            safeLimit
        );

        return {
            items: result.items.map(UserSubscriptionMapper.toPaymentDTO),
            total: result.total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.max(1, Math.ceil(result.total / safeLimit)),
        };
    }
}

export class CreateUserSubscriptionOrderUseCase
    implements ICreateUserSubscriptionOrderUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly planRepository: IUserSubscriptionPlanRepository,
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly paymentGateway: IPaymentGateway
    ) {}

    async execute(
        userId: string,
        planId: string
    ): Promise<UserSubscriptionOrderResponseDTO> {
        const now = new Date();
        const user = await this.userRepository.findById(userId);
        if (!user || user.status !== "active") {
            throw new ForbiddenError(
                "Active user account is required to purchase a subscription",
                "ACCOUNT_INACTIVE"
            );
        }

        const latestPayment =
            await this.paymentRepository.findLatestByUserId(userId);
        if (latestPayment?.status === "requires_reconciliation") {
            throw new ConflictError(
                "A previous subscription payment is pending reconciliation. Please check payment status before starting a new checkout.",
                "SUBSCRIPTION_RECONCILIATION_PENDING"
            );
        }

        const plan = await this.planRepository.findById(planId);
        if (!plan || !plan.id) {
            throw new NotfoundError(
                "Subscription plan not found",
                "PLAN_NOT_FOUND"
            );
        }
        if (!plan.isActive) {
            throw new BadRequest(
                "Selected subscription plan is not currently active",
                "PLAN_INACTIVE"
            );
        }

        const existingSubscription =
            await this.subscriptionRepository.findByUserId(userId);
        const purchaseType: UserSubscriptionPurchaseType = existingSubscription
            ? "renewal"
            : "initial";

        const snapshot: UserSubscriptionPlanSnapshot = {
            planId: plan.id,
            code: plan.code,
            name: plan.name,
            pricePaise: plan.pricePaise,
            durationDays: plan.durationDays,
            currency: plan.currency,
        };

        // Check for any active checkout for this user (handles concurrent / multi-tab / plan-switch attempts)
        const activeCheckout =
            await this.paymentRepository.findActiveCheckoutByUser(userId, now);

        if (activeCheckout && activeCheckout.id) {
            if (
                activeCheckout.planId === plan.id &&
                activeCheckout.purchaseType === purchaseType &&
                snapshotsMatch(activeCheckout.planSnapshot, snapshot)
            ) {
                return {
                    keyId: this.paymentGateway.getKeyId(),
                    orderId: activeCheckout.razorpayOrderId,
                    amountInPaise: activeCheckout.amountInPaise,
                    currency: activeCheckout.currency,
                    purchaseType: activeCheckout.purchaseType,
                    reusedExistingOrder: true,
                    checkoutExpiresAt:
                        activeCheckout.checkoutExpiresAt.toISOString(),
                    payment: UserSubscriptionMapper.toPaymentDTO(activeCheckout),
                };
            }

            // Before expiring an active checkout for a different plan, check if provider already captured it
            if (typeof this.paymentGateway.fetchOrderPayments === "function") {
                const orderPayments =
                    await this.paymentGateway.fetchOrderPayments(
                        activeCheckout.razorpayOrderId
                    );
                const capturedRemote = orderPayments.find((p) =>
                    isRazorpayPaymentCaptured(p.status, p.captured)
                );
                if (capturedRemote) {
                    throw new ConflictError(
                        "An existing checkout already has a captured payment. Please check payment status to complete activation.",
                        "EXISTING_CHECKOUT_CAPTURED"
                    );
                }
            }

            await this.paymentRepository.markNonActivatedState({
                paymentId: activeCheckout.id,
                targetStatus: "expired",
                failureReason:
                    "Superseded by a new subscription checkout selection",
            });
        }

        const receipt = `usub_${userId.slice(-8)}_${Date.now().toString(36)}`;
        const order = await this.paymentGateway.createOrder({
            amountPaise: plan.pricePaise,
            currency: plan.currency,
            receipt,
            notes: {
                purpose: "user_subscription",
                userId,
                planId: plan.id,
                purchaseType,
                ...(existingSubscription?.id
                    ? { subscriptionId: existingSubscription.id }
                    : {}),
            },
        });

        const checkoutExpiresAt = new Date(
            now.getTime() + USER_SUBSCRIPTION_CHECKOUT_TTL_MS
        );

        const paymentRecord = new UserSubscriptionPayment({
            userId,
            ...(existingSubscription?.id
                ? { subscriptionId: existingSubscription.id }
                : {}),
            planId: plan.id,
            planSnapshot: snapshot,
            purchaseType,
            amountInPaise: plan.pricePaise,
            currency: plan.currency,
            razorpayOrderId: order.orderId,
            idempotencyKey: `usub:${userId}:${order.orderId}:${randomUUID()}`,
            status: "created",
            checkoutExpiresAt,
        });

        const createdPayment = await this.paymentRepository.create(paymentRecord);

        return {
            keyId: this.paymentGateway.getKeyId(),
            orderId: createdPayment.razorpayOrderId,
            amountInPaise: createdPayment.amountInPaise,
            currency: createdPayment.currency,
            purchaseType: createdPayment.purchaseType,
            reusedExistingOrder: false,
            checkoutExpiresAt: createdPayment.checkoutExpiresAt.toISOString(),
            payment: UserSubscriptionMapper.toPaymentDTO(createdPayment),
        };
    }
}

export class VerifyUserSubscriptionPaymentUseCase
    implements IVerifyUserSubscriptionPaymentUseCase
{
    constructor(
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: UserSubscriptionSettlementHelper
    ) {}

    async execute(
        userId: string,
        dto: VerifyUserSubscriptionPaymentDTO
    ): Promise<UserSubscriptionPaymentVerificationResultDTO> {
        const orderId = dto.razorpayOrderId?.trim();
        const rzpPaymentId = dto.razorpayPaymentId?.trim();
        const signature = dto.razorpaySignature?.trim();

        if (!orderId || !rzpPaymentId || !signature) {
            throw new BadRequest(
                "razorpayOrderId, razorpayPaymentId, and razorpaySignature are required",
                "INVALID_PAYMENT_VERIFICATION_PAYLOAD"
            );
        }

        const payment =
            await this.paymentRepository.findByRazorpayOrderId(orderId);
        if (!payment || !payment.id) {
            throw new NotfoundError(
                "Subscription payment order not found",
                "SUBSCRIPTION_PAYMENT_NOT_FOUND"
            );
        }

        if (payment.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to verify this subscription payment",
                "SUBSCRIPTION_PAYMENT_OWNERSHIP_MISMATCH"
            );
        }

        if (payment.status === "refunded") {
            throw new ConflictError(
                "This subscription payment was refunded and cannot activate Premium",
                "SUBSCRIPTION_PAYMENT_REFUNDED"
            );
        }

        if (payment.status === "requires_reconciliation") {
            throw new ConflictError(
                payment.failureReason ||
                    "Subscription payment requires reconciliation",
                "SUBSCRIPTION_RECONCILIATION_PENDING"
            );
        }

        const signatureValid = this.paymentGateway.verifyPaymentSignature({
            orderId,
            paymentId: rzpPaymentId,
            signature,
        });

        if (!signatureValid) {
            throw new BadRequest(
                "Invalid Razorpay payment signature",
                "INVALID_PAYMENT_SIGNATURE"
            );
        }

        if (payment.status === "captured") {
            const sub = await this.subscriptionRepository.findByUserId(userId);
            return {
                activated: true,
                alreadyProcessed: true,
                payment: UserSubscriptionMapper.toPaymentDTO(payment),
                subscription: sub
                    ? UserSubscriptionMapper.toSubscriptionDTO(sub)
                    : null,
            };
        }

        const fetched = await this.paymentGateway.fetchPayment(rzpPaymentId);
        if (
            fetched.orderId !== payment.razorpayOrderId ||
            fetched.amount !== payment.amountInPaise ||
            fetched.currency.toUpperCase() !== payment.currency
        ) {
            const flagged = await this.paymentRepository.markNonActivatedState({
                paymentId: payment.id,
                targetStatus: "requires_reconciliation",
                failureReason:
                    "Razorpay payment order/amount/currency mismatch during verification",
                razorpayPaymentId: rzpPaymentId,
                razorpaySignature: signature,
            });
            throw new ConflictError(
                flagged?.failureReason || "Payment amount or order mismatch",
                "SUBSCRIPTION_PAYMENT_MISMATCH"
            );
        }

        if (!isRazorpayPaymentCaptured(fetched.status, fetched.captured)) {
            await this.paymentRepository.markNonActivatedState({
                paymentId: payment.id,
                targetStatus: "failed",
                failureReason: `Payment status is '${fetched.status}' instead of captured`,
                razorpayPaymentId: rzpPaymentId,
            });
            throw new BadRequest(
                "Payment is not captured by Razorpay yet",
                "PAYMENT_NOT_CAPTURED"
            );
        }

        const settled = await this.settlementHelper.settleCapturedPayment({
            paymentId: payment.id,
            razorpayPaymentId: rzpPaymentId,
            razorpaySignature: signature,
            paidAt: new Date(),
        });

        return {
            activated: settled.activated,
            alreadyProcessed: settled.alreadyProcessed,
            payment: UserSubscriptionMapper.toPaymentDTO(settled.payment),
            subscription: settled.subscription
                ? UserSubscriptionMapper.toSubscriptionDTO(settled.subscription)
                : null,
        };
    }
}

export class RecoverUserSubscriptionPaymentUseCase
    implements IRecoverUserSubscriptionPaymentUseCase
{
    constructor(
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: UserSubscriptionSettlementHelper
    ) {}

    async execute(
        userId: string,
        dto: CheckUserSubscriptionPaymentStatusDTO
    ): Promise<UserSubscriptionPaymentVerificationResultDTO> {
        let payment = dto.paymentId?.trim()
            ? await this.paymentRepository.findById(dto.paymentId.trim())
            : dto.razorpayOrderId?.trim()
              ? await this.paymentRepository.findByRazorpayOrderId(
                    dto.razorpayOrderId.trim()
                )
              : await this.paymentRepository.findLatestByUserId(userId);

        if (!payment || !payment.id) {
            throw new NotfoundError(
                "No user subscription payment found to recover",
                "SUBSCRIPTION_PAYMENT_NOT_FOUND"
            );
        }

        if (payment.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to inspect this subscription payment",
                "SUBSCRIPTION_PAYMENT_OWNERSHIP_MISMATCH"
            );
        }

        if (payment.status === "captured") {
            const sub = await this.subscriptionRepository.findByUserId(userId);
            return {
                activated: true,
                alreadyProcessed: true,
                payment: UserSubscriptionMapper.toPaymentDTO(payment),
                subscription: sub
                    ? UserSubscriptionMapper.toSubscriptionDTO(sub)
                    : null,
            };
        }

        if (
            payment.status === "refunded" ||
            payment.status === "requires_reconciliation"
        ) {
            const sub = await this.subscriptionRepository.findByUserId(userId);
            return {
                activated: false,
                alreadyProcessed: true,
                payment: UserSubscriptionMapper.toPaymentDTO(payment),
                subscription: sub
                    ? UserSubscriptionMapper.toSubscriptionDTO(sub)
                    : null,
            };
        }

        let capturedPayment = null;

        if (payment.razorpayPaymentId) {
            const fetched = await this.paymentGateway.fetchPayment(
                payment.razorpayPaymentId
            );
            if (isRazorpayPaymentCaptured(fetched.status, fetched.captured)) {
                capturedPayment = fetched;
            }
        } else if (typeof this.paymentGateway.fetchOrderPayments === "function") {
            const orderPayments = await this.paymentGateway.fetchOrderPayments(
                payment.razorpayOrderId
            );
            capturedPayment =
                orderPayments.find((item) =>
                    isRazorpayPaymentCaptured(item.status, item.captured)
                ) ?? null;
        }

        if (capturedPayment) {
            if (
                capturedPayment.orderId !== payment.razorpayOrderId ||
                capturedPayment.amount !== payment.amountInPaise ||
                capturedPayment.currency.toUpperCase() !== payment.currency
            ) {
                const flagged =
                    await this.paymentRepository.markNonActivatedState({
                        paymentId: payment.id,
                        targetStatus: "requires_reconciliation",
                        failureReason:
                            "Captured payment details do not match subscription checkout snapshot",
                        razorpayPaymentId: capturedPayment.paymentId,
                        paidAt: new Date(),
                    });
                return {
                    activated: false,
                    alreadyProcessed: false,
                    payment: UserSubscriptionMapper.toPaymentDTO(
                        flagged ?? payment
                    ),
                    subscription: null,
                };
            }

            const settled = await this.settlementHelper.settleCapturedPayment({
                paymentId: payment.id,
                razorpayPaymentId: capturedPayment.paymentId,
                paidAt: new Date(),
            });

            return {
                activated: settled.activated,
                alreadyProcessed: settled.alreadyProcessed,
                payment: UserSubscriptionMapper.toPaymentDTO(settled.payment),
                subscription: settled.subscription
                    ? UserSubscriptionMapper.toSubscriptionDTO(
                          settled.subscription
                      )
                    : null,
            };
        }

        const now = new Date();
        if (payment.isCheckoutExpired(now) && payment.status === "created") {
            const expired = await this.paymentRepository.markNonActivatedState({
                paymentId: payment.id,
                targetStatus: "expired",
                failureReason: "Subscription checkout expired without payment",
            });
            payment = expired ?? payment;
        }

        const sub = await this.subscriptionRepository.findByUserId(userId);
        return {
            activated: false,
            alreadyProcessed: false,
            payment: UserSubscriptionMapper.toPaymentDTO(payment),
            subscription: sub
                ? UserSubscriptionMapper.toSubscriptionDTO(sub, now)
                : null,
        };
    }
}
