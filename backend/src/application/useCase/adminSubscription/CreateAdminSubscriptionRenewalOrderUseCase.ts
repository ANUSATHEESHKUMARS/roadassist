import crypto from "node:crypto";
import { AdminSubscriptionPayment } from "../../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IAdminSubscriptionPlanRepository } from "../../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import type { IAdminSubscriptionRepository } from "../../../domain/repositories/IAdminSubscriptionRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { AppError } from "../../../shared/errors/AppError.ts";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { ILogger } from "../../contracts/ILogger.js";
import type { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import {
    ADMIN_SUBSCRIPTION_CHECKOUT_TTL_MS,
    type AdminSubscriptionOrderResponseDTO,
    type CreateAdminSubscriptionOrderInputDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { ICreateAdminSubscriptionRenewalOrderUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { AdminSubscriptionMapper } from "../../mappers/AdminSubscriptionMapper.ts";
import { AdminSubscriptionEntitlementService } from "../../services/AdminSubscriptionEntitlementService.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
} from "../../validators/AdminApplicationValidator.ts";

export class CreateAdminSubscriptionRenewalOrderUseCase
    implements ICreateAdminSubscriptionRenewalOrderUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly planRepository: IAdminSubscriptionPlanRepository,
        private readonly subscriptionRepository: IAdminSubscriptionRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly entitlementService: AdminSubscriptionEntitlementService,
        private readonly logger?: ILogger,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string,
        input: CreateAdminSubscriptionOrderInputDTO
    ): Promise<AdminSubscriptionOrderResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const planId = validateApplicationObjectId(
            input?.planId,
            "subscription plan ID",
            "INVALID_SUBSCRIPTION_PLAN_ID"
        );

        const now = this.clock();

        const [user, existingSub, latestPayment] = await Promise.all([
            this.userRepository.findById(userId),
            this.subscriptionRepository.findByUserId(userId),
            this.paymentRepository.findLatestByUserId(userId),
        ]);

        if (!user || !user.userId) {
            throw new NotfoundError("User account not found", "USER_NOT_FOUND");
        }

        if (latestPayment?.status === "requires_reconciliation") {
            throw new ConflictError(
                "A previous captured subscription payment is awaiting reconciliation. Check your payment status before creating a renewal order.",
                "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
            );
        }

        const eligibility = this.entitlementService.evaluateRenewalEligibility({
            user,
            subscription: existingSub,
        });

        if (!eligibility.eligible || !existingSub?.id) {
            if (
                eligibility.reasonCode === "ACCOUNT_BLOCKED" ||
                eligibility.reasonCode === "ADMIN_ACCESS_SUSPENDED" ||
                eligibility.reasonCode === "INVALID_ACTIVE_ROLE"
            ) {
                throw new ForbiddenError(
                    eligibility.reason ??
                        "Not authorized to renew an Admin subscription",
                    eligibility.reasonCode
                );
            }

            throw new ConflictError(
                eligibility.reason ??
                    "Account is not eligible to renew an Admin subscription",
                eligibility.reasonCode ?? "SUBSCRIPTION_RENEWAL_INELIGIBLE"
            );
        }

        const plan = await this.planRepository.findById(planId);
        if (!plan || !plan.id) {
            throw new NotfoundError(
                "Subscription plan not found",
                "SUBSCRIPTION_PLAN_NOT_FOUND"
            );
        }
        if (!plan.isActive) {
            throw new ConflictError(
                "Selected subscription plan is no longer active. Please choose an active plan.",
                "SUBSCRIPTION_PLAN_INACTIVE"
            );
        }

        const existingActiveCheckout =
            await this.paymentRepository.findActiveCheckoutByUserAndPlan(
                userId,
                plan.id,
                now,
                "renewal"
            );
        if (existingActiveCheckout && existingActiveCheckout.id) {
            const termsMatch =
                existingActiveCheckout.planSnapshot.pricePaise ===
                    plan.pricePaise &&
                existingActiveCheckout.planSnapshot.durationDays ===
                    plan.durationDays &&
                existingActiveCheckout.planSnapshot.code === plan.code;

            if (termsMatch) {
                return AdminSubscriptionMapper.toOrderResponseDto(
                    existingActiveCheckout,
                    this.paymentGateway.getKeyId(),
                    true
                );
            }

            await this.paymentRepository.markNonActivatedState({
                paymentId: existingActiveCheckout.id,
                targetStatus: "expired",
                failureReason:
                    "Superseded because plan pricing or duration was updated before checkout completed",
            });
        }

        const checkoutExpiresAt = new Date(
            now.getTime() + ADMIN_SUBSCRIPTION_CHECKOUT_TTL_MS
        );

        const planSnapshot = {
            planId: plan.id,
            code: plan.code,
            name: plan.name,
            pricePaise: plan.pricePaise,
            durationDays: plan.durationDays,
            currency: plan.currency,
        };

        let order;
        try {
            order = await this.paymentGateway.createOrder({
                amountPaise: planSnapshot.pricePaise,
                currency: planSnapshot.currency,
                receipt: `admren_${userId.slice(-8)}_${now.getTime().toString(36)}`,
                notes: {
                    purpose: "admin_subscription",
                    userId,
                    applicationId: existingSub.applicationId,
                    subscriptionId: existingSub.id,
                    planId: plan.id,
                    purchaseType: "renewal",
                },
            });
        } catch (error: unknown) {
            if (error instanceof AppError) {
                throw error;
            }
            this.logger?.error?.(
                `Razorpay renewal order creation failed for Admin subscription user=${userId} plan=${plan.id}`
            );
            throw new AppError(
                "Unable to create Razorpay renewal order right now. Please try again shortly.",
                502,
                "PAYMENT_GATEWAY_ORDER_FAILED"
            );
        }

        const idempotencyKey = `admren:${userId}:${order.orderId}:${crypto.randomUUID()}`;
        let paymentEntity: AdminSubscriptionPayment;
        try {
            paymentEntity = new AdminSubscriptionPayment({
                userId,
                applicationId: existingSub.applicationId,
                subscriptionId: existingSub.id,
                planId: plan.id,
                planSnapshot,
                purchaseType: "renewal",
                amountInPaise: planSnapshot.pricePaise,
                currency: planSnapshot.currency,
                razorpayOrderId: order.orderId,
                idempotencyKey,
                status: "created",
                checkoutExpiresAt,
            });
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        let persisted;
        try {
            persisted = await this.paymentRepository.create(paymentEntity);
        } catch (error: unknown) {
            this.logger?.error?.(
                `Failed to persist renewal AdminSubscriptionPayment for Razorpay orderId=${order.orderId} userId=${userId}`
            );
            throw error;
        }

        return AdminSubscriptionMapper.toOrderResponseDto(
            persisted,
            this.paymentGateway.getKeyId(),
            false
        );
    }
}

