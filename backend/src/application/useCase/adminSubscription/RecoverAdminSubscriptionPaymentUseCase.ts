import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import type { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import type {
    RecoverAdminSubscriptionPaymentInputDTO,
    RecoverAdminSubscriptionPaymentResponseDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { IRecoverAdminSubscriptionPaymentUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { AdminSubscriptionMapper } from "../../mappers/AdminSubscriptionMapper.ts";
import { AdminSubscriptionSettlementHelper } from "../../services/AdminSubscriptionSettlementHelper.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

export class RecoverAdminSubscriptionPaymentUseCase
    implements IRecoverAdminSubscriptionPaymentUseCase
{
    constructor(
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: AdminSubscriptionSettlementHelper,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string,
        input?: RecoverAdminSubscriptionPaymentInputDTO
    ): Promise<RecoverAdminSubscriptionPaymentResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const now = this.clock();

        let payment = null;
        if (input?.paymentId && input.paymentId.trim()) {
            const paymentId = validateApplicationObjectId(
                input.paymentId,
                "subscription payment ID",
                "INVALID_PAYMENT_ID"
            );
            payment = await this.paymentRepository.findById(paymentId);
        } else if (input?.razorpayOrderId && input.razorpayOrderId.trim()) {
            payment = await this.paymentRepository.findByRazorpayOrderId(
                input.razorpayOrderId.trim()
            );
        } else {
            payment = await this.paymentRepository.findLatestByUserId(userId);
        }

        if (!payment || !payment.id) {
            return {
                outcome: "no_payment",
                message: "No Admin subscription payment record found to check.",
                payment: null,
            };
        }

        if (payment.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to check this subscription payment",
                "SUBSCRIPTION_PAYMENT_FORBIDDEN"
            );
        }

        if (payment.status === "refunded") {
            return {
                outcome: "refunded",
                message: "This subscription payment has already been refunded.",
                payment: AdminSubscriptionMapper.toPaymentRecordDto(payment),
            };
        }

        if (payment.status === "requires_reconciliation") {
            return {
                outcome: "requires_reconciliation",
                message:
                    payment.failureReason ??
                    "This captured payment requires manual reconciliation by Super Admin.",
                payment: AdminSubscriptionMapper.toPaymentRecordDto(payment),
            };
        }

        if (payment.status === "captured") {
            if (!payment.razorpayPaymentId) {
                return {
                    outcome: "requires_reconciliation",
                    message:
                        "Captured subscription payment is missing Razorpay payment ID.",
                    payment: AdminSubscriptionMapper.toPaymentRecordDto(payment),
                };
            }

            try {
                const settlement =
                    await this.settlementHelper.settleCapturedPayment({
                        payment,
                        razorpayPaymentId: payment.razorpayPaymentId,
                    });
                return {
                    outcome: "already_settled",
                    message:
                        "Subscription payment is verified and active on your account.",
                    payment: settlement.payment,
                    settlement,
                };
            } catch (error: unknown) {
                if (
                    error instanceof AppError &&
                    error.code === "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
                ) {
                    const refreshed = await this.paymentRepository.findById(
                        payment.id
                    );
                    return {
                        outcome: "requires_reconciliation",
                        message: error.message,
                        payment: AdminSubscriptionMapper.toPaymentRecordDto(
                            refreshed ?? payment
                        ),
                    };
                }
                throw error;
            }
        }

        const gatewayPayments = payment.razorpayPaymentId
            ? [await this.paymentGateway.fetchPayment(payment.razorpayPaymentId)]
            : this.paymentGateway.fetchOrderPayments
              ? await this.paymentGateway.fetchOrderPayments(
                    payment.razorpayOrderId
                )
              : [];

        const matchingPayments = gatewayPayments.filter(
            (gp) => !gp.orderId || gp.orderId === payment.razorpayOrderId
        );

        const capturedItem = matchingPayments.find(
            (gp) => gp.status === "captured" || gp.captured
        );

        if (capturedItem) {
            const amountMismatch = capturedItem.amount !== payment.amountInPaise;
            const currencyMismatch =
                capturedItem.currency.toUpperCase() !==
                payment.currency.toUpperCase();

            if (amountMismatch || currencyMismatch) {
                const reason = `Gateway captured payment ${amountMismatch ? "amount" : "currency"} mismatch (expected ${payment.amountInPaise} ${payment.currency}, got ${capturedItem.amount} ${capturedItem.currency})`;
                const updated =
                    await this.paymentRepository.markNonActivatedState({
                        paymentId: payment.id,
                        targetStatus: "requires_reconciliation",
                        razorpayPaymentId: capturedItem.paymentId,
                        paidAt: now,
                        failureReason: reason,
                    });
                return {
                    outcome: "requires_reconciliation",
                    message: reason,
                    payment: AdminSubscriptionMapper.toPaymentRecordDto(
                        updated ?? payment
                    ),
                };
            }

            try {
                const settlement =
                    await this.settlementHelper.settleCapturedPayment({
                        payment,
                        razorpayPaymentId: capturedItem.paymentId,
                    });
                return {
                    outcome: "settled",
                    message:
                        payment.purchaseType === "renewal"
                            ? "Captured renewal payment recovered and subscription extended."
                            : "Captured payment recovered and Admin subscription activated.",
                    payment: settlement.payment,
                    settlement,
                };
            } catch (error: unknown) {
                if (
                    error instanceof AppError &&
                    error.code === "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
                ) {
                    const refreshed = await this.paymentRepository.findById(
                        payment.id
                    );
                    return {
                        outcome: "requires_reconciliation",
                        message: error.message,
                        payment: AdminSubscriptionMapper.toPaymentRecordDto(
                            refreshed ?? payment
                        ),
                    };
                }
                throw error;
            }
        }

        const authorizedItem = matchingPayments.find(
            (gp) => gp.status === "authorized" && !gp.captured
        );
        if (authorizedItem) {
            return {
                outcome: "pending_gateway",
                message:
                    "Payment is authorized at Razorpay but not yet captured. Please check again shortly.",
                payment: AdminSubscriptionMapper.toPaymentRecordDto(payment),
            };
        }

        const failedItem = matchingPayments.find((gp) => gp.status === "failed");
        if (failedItem) {
            const updated =
                payment.status !== "failed"
                    ? await this.paymentRepository.markNonActivatedState({
                          paymentId: payment.id,
                          targetStatus: "failed",
                          razorpayPaymentId: failedItem.paymentId,
                          failureReason:
                              "Gateway reported subscription payment as failed",
                      })
                    : payment;
            return {
                outcome: "failed",
                message:
                    "Razorpay reported that this payment failed. You may retry checkout.",
                payment: AdminSubscriptionMapper.toPaymentRecordDto(
                    updated ?? payment
                ),
            };
        }

        if (payment.isCheckoutExpired(now)) {
            if (payment.status === "created") {
                await this.paymentRepository.markNonActivatedState({
                    paymentId: payment.id,
                    targetStatus: "expired",
                    failureReason:
                        "Checkout session expired before payment was captured",
                });
            }
            const refreshed = await this.paymentRepository.findById(payment.id);
            return {
                outcome: "expired",
                message:
                    "Checkout window expired without capture. You can initiate a fresh checkout.",
                payment: AdminSubscriptionMapper.toPaymentRecordDto(
                    refreshed ?? payment
                ),
            };
        }

        return {
            outcome: "pending_gateway",
            message:
                "No captured payment is available from Razorpay for this order yet.",
            payment: AdminSubscriptionMapper.toPaymentRecordDto(payment),
        };
    }
}

