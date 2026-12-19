import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserSubscriptionPaymentRepository } from "../../../domain/repositories/IUserSubscriptionPaymentRepository.js";
import { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import { IEmergencyPaymentRepository } from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import { IPaymentRepository } from "../../../domain/repositories/IPaymentRepository.js";
import { AppError } from "../../../shared/errors/AppError.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import { WebhookProcessResultDto } from "../../dtos/booking/ScheduledBookingDtos.js";
import { IHandlePaymentWebhookUseCase } from "../../interfaces/booking/IScheduledBookingUseCases.js";
import { AdminSubscriptionSettlementHelper } from "../../services/AdminSubscriptionSettlementHelper.ts";
import { UserSubscriptionSettlementHelper } from "../../services/UserSubscriptionSettlementHelper.js";
import { EmergencyPaymentSettlementHelper } from "../emergency/EmergencyPaymentUseCases.js";
import { PaymentSettlementHelper } from "./PaymentSettlementHelper.js";

interface RazorpayWebhookPayload {
    event?: string;
    payload?: {
        payment?: {
            entity?: {
                id?: string;
                order_id?: string;
                amount?: number;
                currency?: string;
                status?: string;
                error_description?: string;
            };
        };
        order?: {
            entity?: {
                id?: string;
            };
        };
        refund?: {
            entity?: {
                id?: string;
                payment_id?: string;
                status?: string;
            };
        };
    };
}

export class HandlePaymentWebhookUseCase
    implements IHandlePaymentWebhookUseCase
{
    constructor(
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: PaymentSettlementHelper,
        private readonly emergencyPaymentRepository?: IEmergencyPaymentRepository,
        private readonly emergencySettlementHelper?: EmergencyPaymentSettlementHelper,
        private readonly adminSubscriptionPaymentRepository?: IAdminSubscriptionPaymentRepository,
        private readonly adminSubscriptionSettlementHelper?: AdminSubscriptionSettlementHelper,
        private readonly userSubscriptionPaymentRepository?: IUserSubscriptionPaymentRepository,
        private readonly userSubscriptionSettlementHelper?: UserSubscriptionSettlementHelper
    ) {}

    async execute(
        rawBody: Buffer | string,
        signature: string,
        payload: unknown
    ): Promise<WebhookProcessResultDto> {
        const isValid = this.paymentGateway.verifyWebhookSignature(
            rawBody,
            signature
        );
        if (!isValid) {
            throw new BadRequest(
                "Invalid Razorpay webhook signature",
                "INVALID_WEBHOOK_SIGNATURE"
            );
        }

        const body = (payload ?? {}) as RazorpayWebhookPayload;
        const event = body.event ?? "unknown";
        const paymentEntity = body.payload?.payment?.entity;
        const orderEntity = body.payload?.order?.entity;
        const refundEntity = body.payload?.refund?.entity;

        if (event === "refund.processed" || event === "refund.failed") {
            const refundPaymentId = refundEntity?.payment_id;
            if (!refundPaymentId) {
                return {
                    received: true,
                    event,
                    processed: false,
                    message: "Missing payment_id in refund webhook",
                };
            }

            const refundPayment =
                await this.paymentRepository.findByRazorpayPaymentId(refundPaymentId);
            if (!refundPayment) {
                if (this.adminSubscriptionPaymentRepository) {
                    const subRefundPayment =
                        await this.adminSubscriptionPaymentRepository.findByRazorpayPaymentId(
                            refundPaymentId
                        );
                    if (subRefundPayment && subRefundPayment.id) {
                        if (event === "refund.processed") {
                            if (subRefundPayment.status === "refunded") {
                                return {
                                    received: true,
                                    event,
                                    processed: true,
                                    message:
                                        "Admin subscription refund already recorded idempotently",
                                };
                            }
                            const refundNote = `Refund processed at Razorpay (${refundEntity?.id ?? "refund"}) — subscription dates and platform revenue ledger preserved pending explicit refund policy.`;
                            await this.adminSubscriptionPaymentRepository.markRefundedState?.(
                                {
                                    paymentId: subRefundPayment.id,
                                    note: refundNote,
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: true,
                                message:
                                    "Admin subscription refund status recorded without altering subscription or ledger",
                            };
                        }

                        return {
                            received: true,
                            event,
                            processed: true,
                            message:
                                "Admin subscription refund.failed acknowledged; payment history preserved",
                        };
                    }
                }

                if (this.userSubscriptionPaymentRepository) {
                    const userSubRefundPayment =
                        await this.userSubscriptionPaymentRepository.findByRazorpayPaymentId(
                            refundPaymentId
                        );
                    if (userSubRefundPayment && userSubRefundPayment.id) {
                        if (event === "refund.processed") {
                            if (userSubRefundPayment.status === "refunded") {
                                return {
                                    received: true,
                                    event,
                                    processed: true,
                                    message:
                                        "User subscription refund already recorded idempotently",
                                };
                            }
                            const refundNote = `Refund processed at Razorpay (${refundEntity?.id ?? "refund"}) — subscription dates and platform revenue ledger preserved pending explicit refund policy.`;
                            await this.userSubscriptionPaymentRepository.markRefundedState?.(
                                {
                                    paymentId: userSubRefundPayment.id,
                                    failureReason: refundNote,
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: true,
                                message:
                                    "User subscription refund status recorded without altering subscription or ledger",
                            };
                        }

                        return {
                            received: true,
                            event,
                            processed: true,
                            message:
                                "User subscription refund.failed acknowledged; payment history preserved",
                        };
                    }
                }
                return {
                    received: true,
                    event,
                    processed: false,
                    message: "Payment record not found for refund",
                };
            }

            if (event === "refund.processed") {
                if (refundPayment.status === "refunded") {
                    return {
                        received: true,
                        event,
                        processed: true,
                        message: "Refund already marked processed idempotently",
                    };
                }
                await this.paymentRepository.updateStatus(
                    refundPayment.id!,
                    "refunded",
                    {
                        ...(refundEntity?.id !== undefined
                            ? { refundId: refundEntity.id }
                            : {}),
                        refundedAt: new Date(),
                    },
                    ["refund_requested", "refund_pending"]
                );
                return {
                    received: true,
                    event,
                    processed: true,
                    message: "Refund marked as completed",
                };
            }

            await this.paymentRepository.updateStatus(
                refundPayment.id!,
                "refund_pending",
                {
                    failureReason: "Razorpay refund failed; manual/retry required",
                },
                ["refund_requested"]
            );
            return {
                received: true,
                event,
                processed: true,
                message: "Refund failure recorded as refund_pending",
            };
        }

        const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
        const razorpayPaymentId = paymentEntity?.id;

        if (!razorpayOrderId) {
            return {
                received: true,
                event,
                processed: false,
                message: "No order ID found in webhook payload",
            };
        }

        const payment =
            await this.paymentRepository.findByRazorpayOrderId(razorpayOrderId);
        if (!payment) {
            if (
                this.emergencyPaymentRepository &&
                this.emergencySettlementHelper
            ) {
                const emergencyPayment =
                    await this.emergencyPaymentRepository.findByRazorpayOrderId(
                        razorpayOrderId
                    );
                if (emergencyPayment) {
                    if (event === "payment.failed") {
                        if (
                            emergencyPayment.status !== "paid" &&
                            emergencyPayment.status !== "refunded" &&
                            emergencyPayment.status !== "requires_reconciliation"
                        ) {
                            await this.emergencyPaymentRepository.updateStatusWithGuard(
                                emergencyPayment.id!,
                                ["pending", "processing"],
                                "failed",
                                {
                                    ...(razorpayPaymentId !== undefined
                                        ? { razorpayPaymentId }
                                        : {}),
                                    failureReason:
                                        paymentEntity?.error_description ??
                                        "Emergency payment failed at Razorpay",
                                }
                            );
                        }
                        return {
                            received: true,
                            event,
                            processed: true,
                            message: "Emergency payment failure recorded",
                        };
                    }

                    if (event === "payment.captured" || event === "order.paid") {
                        if (!razorpayPaymentId) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Missing payment ID in emergency capture webhook",
                            };
                        }

                        if (emergencyPayment.status === "requires_reconciliation") {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    emergencyPayment.failureReason ??
                                    "Emergency payment already flagged for reconciliation",
                            };
                        }

                        if (emergencyPayment.status === "refunded") {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Emergency payment has already been refunded",
                            };
                        }

                        if (
                            paymentEntity?.status &&
                            paymentEntity.status !== "captured"
                        ) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message: `Emergency payment webhook status '${paymentEntity.status}' is not captured`,
                            };
                        }

                        const amountMismatch =
                            paymentEntity?.amount !== undefined &&
                            paymentEntity.amount !== emergencyPayment.amountPaise;
                        const currencyMismatch =
                            Boolean(paymentEntity?.currency) &&
                            paymentEntity!.currency!.toUpperCase() !==
                                emergencyPayment.currency.toUpperCase();

                        if (amountMismatch || currencyMismatch) {
                            await this.emergencyPaymentRepository.updateStatusWithGuard(
                                emergencyPayment.id!,
                                ["pending", "processing", "failed"],
                                "requires_reconciliation",
                                {
                                    razorpayPaymentId,
                                    failureReason: `Webhook captured emergency payment ${amountMismatch ? "amount" : "currency"} mismatch (expected ${emergencyPayment.amountPaise} ${emergencyPayment.currency}, got ${paymentEntity?.amount ?? "?"} ${paymentEntity?.currency ?? "?"})`.slice(
                                        0,
                                        500
                                    ),
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Captured emergency payment mismatch preserved for reconciliation",
                            };
                        }

                        try {
                            await this.emergencySettlementHelper.settlePaidPayment({
                                payment: emergencyPayment,
                                razorpayPaymentId,
                            });
                            return {
                                received: true,
                                event,
                                processed: true,
                                message: "Emergency payment captured and settled",
                            };
                        } catch (error: unknown) {
                            if (
                                error instanceof AppError &&
                                error.code === "INVALID_ESTIMATE_PAYMENT_STATE"
                            ) {
                                await this.emergencyPaymentRepository.updateStatusWithGuard(
                                    emergencyPayment.id!,
                                    ["pending", "processing", "failed"],
                                    "requires_reconciliation",
                                    {
                                        razorpayPaymentId,
                                        failureReason: error.message.slice(0, 500),
                                    }
                                );
                                return {
                                    received: true,
                                    event,
                                    processed: false,
                                    message: error.message,
                                };
                            }
                            throw error;
                        }
                    }
                }
            }

            if (
                this.adminSubscriptionPaymentRepository &&
                this.adminSubscriptionSettlementHelper
            ) {
                const subPayment =
                    await this.adminSubscriptionPaymentRepository.findByRazorpayOrderId(
                        razorpayOrderId
                    );
                if (subPayment && subPayment.id) {
                    if (event === "payment.failed") {
                        if (
                            subPayment.status !== "captured" &&
                            subPayment.status !== "refunded" &&
                            subPayment.status !== "requires_reconciliation"
                        ) {
                            await this.adminSubscriptionPaymentRepository.markNonActivatedState(
                                {
                                    paymentId: subPayment.id,
                                    targetStatus: "failed",
                                    ...(razorpayPaymentId !== undefined
                                        ? { razorpayPaymentId }
                                        : {}),
                                    failureReason:
                                        paymentEntity?.error_description ??
                                        "Admin subscription payment failed at Razorpay",
                                }
                            );
                        }
                        return {
                            received: true,
                            event,
                            processed: true,
                            message:
                                "Admin subscription payment failure recorded",
                        };
                    }

                    if (
                        event === "payment.captured" ||
                        event === "order.paid"
                    ) {
                        if (!razorpayPaymentId) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Missing payment ID in Admin subscription capture webhook",
                            };
                        }

                        if (
                            paymentEntity?.status &&
                            paymentEntity.status !== "captured"
                        ) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message: `Admin subscription webhook payment status '${paymentEntity.status}' is not captured`,
                            };
                        }

                        const amountMismatch =
                            paymentEntity?.amount !== undefined &&
                            paymentEntity.amount !== subPayment.amountInPaise;
                        const currencyMismatch =
                            Boolean(paymentEntity?.currency) &&
                            paymentEntity!.currency!.toUpperCase() !==
                                subPayment.currency.toUpperCase();

                        if (amountMismatch || currencyMismatch) {
                            await this.adminSubscriptionPaymentRepository.markNonActivatedState(
                                {
                                    paymentId: subPayment.id,
                                    targetStatus: "requires_reconciliation",
                                    razorpayPaymentId,
                                    failureReason: `Webhook captured Admin subscription payment ${amountMismatch ? "amount" : "currency"} mismatch (expected ${subPayment.amountInPaise} ${subPayment.currency}, got ${paymentEntity?.amount ?? "?"} ${paymentEntity?.currency ?? "?"})`.slice(
                                        0,
                                        500
                                    ),
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Captured Admin subscription payment mismatch preserved for reconciliation",
                            };
                        }

                        try {
                            await this.adminSubscriptionSettlementHelper.settleCapturedPayment(
                                {
                                    payment: subPayment,
                                    razorpayPaymentId,
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: true,
                                message:
                                    "Admin subscription payment captured and activated",
                            };
                        } catch (error: unknown) {
                            if (
                                error instanceof AppError &&
                                error.code ===
                                    "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
                            ) {
                                return {
                                    received: true,
                                    event,
                                    processed: false,
                                    message: error.message,
                                };
                            }
                            throw error;
                        }
                    }
                }
            }

            if (
                this.userSubscriptionPaymentRepository &&
                this.userSubscriptionSettlementHelper
            ) {
                const userSubPayment =
                    await this.userSubscriptionPaymentRepository.findByRazorpayOrderId(
                        razorpayOrderId
                    );
                if (userSubPayment && userSubPayment.id) {
                    if (event === "payment.failed") {
                        await this.userSubscriptionPaymentRepository.markNonActivatedState(
                            {
                                paymentId: userSubPayment.id,
                                targetStatus: "failed",
                                failureReason:
                                    paymentEntity?.error_description ??
                                    "Payment failed at Razorpay",
                                ...(razorpayPaymentId !== undefined
                                    ? { razorpayPaymentId }
                                    : {}),
                            }
                        );
                        return {
                            received: true,
                            event,
                            processed: true,
                            message:
                                "User subscription payment failure recorded",
                        };
                    }

                    if (
                        event === "payment.captured" ||
                        event === "order.paid"
                    ) {
                        if (!razorpayPaymentId) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Missing payment ID in User subscription capture webhook",
                            };
                        }

                        if (
                            paymentEntity?.status &&
                            paymentEntity.status !== "captured"
                        ) {
                            return {
                                received: true,
                                event,
                                processed: false,
                                message: `User subscription webhook payment status '${paymentEntity.status}' is not captured`,
                            };
                        }

                        const amountMismatch =
                            paymentEntity?.amount !== undefined &&
                            paymentEntity.amount !==
                                userSubPayment.amountInPaise;
                        const currencyMismatch =
                            Boolean(paymentEntity?.currency) &&
                            paymentEntity!.currency!.toUpperCase() !==
                                userSubPayment.currency.toUpperCase();

                        if (amountMismatch || currencyMismatch) {
                            await this.userSubscriptionPaymentRepository.markNonActivatedState(
                                {
                                    paymentId: userSubPayment.id,
                                    targetStatus: "requires_reconciliation",
                                    razorpayPaymentId,
                                    failureReason: `Webhook captured User subscription payment ${amountMismatch ? "amount" : "currency"} mismatch (expected ${userSubPayment.amountInPaise} ${userSubPayment.currency}, got ${paymentEntity?.amount ?? "?"} ${paymentEntity?.currency ?? "?"})`.slice(
                                        0,
                                        500
                                    ),
                                }
                            );
                            return {
                                received: true,
                                event,
                                processed: false,
                                message:
                                    "Captured User subscription payment mismatch preserved for reconciliation",
                            };
                        }

                        const settled =
                            await this.userSubscriptionSettlementHelper.settleCapturedPayment(
                                {
                                    paymentId: userSubPayment.id,
                                    razorpayPaymentId,
                                    paidAt: new Date(),
                                }
                            );

                        return {
                            received: true,
                            event,
                            processed: settled.activated,
                            message: settled.activated
                                ? "User subscription payment captured and activated"
                                : settled.payment.failureReason ||
                                  "User subscription payment requires reconciliation",
                        };
                    }
                }
            }

            return {
                received: true,
                event,
                processed: false,
                message: "Payment record not found for order",
            };
        }

        if (event === "payment.failed") {
            if (
                payment.status !== "paid" &&
                payment.status !== "refunded" &&
                payment.status !== "refund_requested" &&
                payment.status !== "refund_pending"
            ) {
                await this.paymentRepository.updateStatus(
                    payment.id!,
                    "failed",
                    {
                        ...(razorpayPaymentId !== undefined
                            ? { razorpayPaymentId }
                            : {}),
                        failureReason:
                            paymentEntity?.error_description ??
                            "Payment failed at Razorpay",
                    },
                    ["created", "pending"]
                );
            }

            return {
                received: true,
                event,
                processed: true,
                message: "Payment failure recorded",
            };
        }

        if (event === "payment.captured" || event === "order.paid") {
            if (!razorpayPaymentId) {
                return {
                    received: true,
                    event,
                    processed: false,
                    message: "Missing payment ID in capture webhook",
                };
            }

            if (
                paymentEntity?.amount !== undefined &&
                paymentEntity.amount !== payment.amountPaise
            ) {
                await this.paymentRepository.updateStatus(
                    payment.id!,
                    "failed",
                    {
                        razorpayPaymentId,
                        failureReason: "Webhook payment amount mismatch",
                    },
                    ["created", "pending"]
                );
                return {
                    received: true,
                    event,
                    processed: true,
                    message: "Amount mismatch recorded as failed",
                };
            }

            const booking = await this.bookingRepository.findById(
                payment.bookingId
            );
            if (!booking) {
                return {
                    received: true,
                    event,
                    processed: false,
                    message: "Booking record not found",
                };
            }

            if (payment.status === "paid" && booking.status === "confirmed") {
                const existingAllocation =
                    await this.paymentRepository.findAllocationByBookingId(
                        booking.id!
                    );
                if (existingAllocation) {
                    return {
                        received: true,
                        event,
                        processed: true,
                        message: "Payment already processed idempotently",
                    };
                }
            }

            try {
                await this.settlementHelper.settleOrRefund({
                    booking,
                    payment,
                    razorpayPaymentId,
                });

                return {
                    received: true,
                    event,
                    processed: true,
                    message: "Payment captured and booking settled",
                };
            } catch (error: unknown) {
                if (
                    error instanceof AppError &&
                    error.code === "RESERVATION_EXPIRED_REFUND_INITIATED"
                ) {
                    return {
                        received: true,
                        event,
                        processed: true,
                        message: error.message,
                    };
                }
                throw error;
            }
        }

        return {
            received: true,
            event,
            processed: false,
            message: `Event ${event} acknowledged without action`,
        };
    }
}

