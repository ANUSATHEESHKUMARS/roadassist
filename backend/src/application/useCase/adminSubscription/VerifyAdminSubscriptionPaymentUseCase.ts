import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import type {
    VerifyAdminSubscriptionPaymentInputDTO,
    VerifyAdminSubscriptionPaymentResponseDTO,
} from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { IVerifyAdminSubscriptionPaymentUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { AdminSubscriptionSettlementHelper } from "../../services/AdminSubscriptionSettlementHelper.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

function requireTrimmedString(raw: unknown, fieldName: string): string {
    if (typeof raw !== "string" || raw.trim().length === 0) {
        throw new BadRequest(`${fieldName} is required`, "VALIDATION_ERROR");
    }
    return raw.trim();
}

export class VerifyAdminSubscriptionPaymentUseCase
    implements IVerifyAdminSubscriptionPaymentUseCase
{
    constructor(
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: AdminSubscriptionSettlementHelper
    ) {}

    async execute(
        rawUserId: string,
        input: VerifyAdminSubscriptionPaymentInputDTO
    ): Promise<VerifyAdminSubscriptionPaymentResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );

        const razorpayOrderId = requireTrimmedString(
            input?.razorpayOrderId,
            "Razorpay Order ID"
        );
        const razorpayPaymentId = requireTrimmedString(
            input?.razorpayPaymentId,
            "Razorpay Payment ID"
        );
        const razorpaySignature = requireTrimmedString(
            input?.razorpaySignature,
            "Razorpay Signature"
        );

        const payment =
            await this.paymentRepository.findByRazorpayOrderId(razorpayOrderId);
        if (!payment || !payment.id) {
            throw new NotfoundError(
                "Admin subscription payment order not found",
                "PAYMENT_ORDER_NOT_FOUND"
            );
        }

        if (payment.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to verify this subscription payment",
                "SUBSCRIPTION_PAYMENT_FORBIDDEN"
            );
        }

        if (payment.status === "refunded") {
            throw new BadRequest(
                "Subscription payment has already been refunded",
                "PAYMENT_ALREADY_REFUNDED"
            );
        }

        if (payment.status === "requires_reconciliation") {
            throw new ConflictError(
                payment.failureReason ??
                    "This captured payment requires manual reconciliation before activation.",
                "ADMIN_SUBSCRIPTION_RECONCILIATION_REQUIRED"
            );
        }

        const signatureValid = this.paymentGateway.verifyPaymentSignature({
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            signature: razorpaySignature,
        });

        if (!signatureValid) {
            throw new BadRequest(
                "Invalid payment signature",
                "INVALID_PAYMENT_SIGNATURE"
            );
        }

        // Fast idempotent exit for repeat callback on already captured payment
        if (payment.status === "captured") {
            if (
                payment.razorpayPaymentId &&
                payment.razorpayPaymentId !== razorpayPaymentId
            ) {
                throw new ConflictError(
                    "Payment ID mismatch for already captured subscription order",
                    "PAYMENT_ID_MISMATCH"
                );
            }
            return this.settlementHelper.settleCapturedPayment({
                payment,
                razorpayPaymentId: payment.razorpayPaymentId ?? razorpayPaymentId,
                razorpaySignature,
            });
        }

        // Verify authoritative payment state from Razorpay gateway outside transaction
        const gatewayPayment =
            await this.paymentGateway.fetchPayment(razorpayPaymentId);

        if (gatewayPayment.orderId !== razorpayOrderId) {
            throw new BadRequest(
                "Gateway payment order ID mismatch",
                "PAYMENT_ORDER_MISMATCH"
            );
        }

        if (
            gatewayPayment.amount !== payment.amountInPaise ||
            gatewayPayment.currency.toUpperCase() !== payment.currency
        ) {
            await this.paymentRepository.markNonActivatedState({
                paymentId: payment.id,
                targetStatus: "failed",
                razorpayPaymentId,
                failureReason: "Gateway payment amount or currency mismatch",
            });
            throw new BadRequest(
                "Payment amount or currency mismatch",
                "PAYMENT_AMOUNT_MISMATCH"
            );
        }

        if (gatewayPayment.status !== "captured" && !gatewayPayment.captured) {
            await this.paymentRepository.markNonActivatedState({
                paymentId: payment.id,
                targetStatus: "failed",
                razorpayPaymentId,
                failureReason: `Payment not captured (gateway status: ${gatewayPayment.status})`,
            });
            throw new BadRequest(
                "Payment has not been captured by Razorpay",
                "PAYMENT_NOT_CAPTURED"
            );
        }

        return this.settlementHelper.settleCapturedPayment({
            payment,
            razorpayPaymentId,
            razorpaySignature,
        });
    }
}

