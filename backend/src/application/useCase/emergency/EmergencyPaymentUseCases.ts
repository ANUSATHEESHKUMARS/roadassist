import type { IEmergencyPaymentAllocationRepository } from "../../../domain/repositories/IEmergencyPaymentAllocationRepository.js";
import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyPaymentRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../../domain/repositories/IWalletTransactionRepository.js";
import { EmergencyPaymentAllocation } from "../../../domain/User/entities/EmergencyPaymentAllocation.js";
import {
    EmergencyPayment,
    type EmergencyEstimate,
} from "../../../domain/User/entities/EmergencyWorkflow.js";
import { buildUserWalletOwnerKey } from "../../../domain/User/entities/Wallet.js";
import { WalletTransaction } from "../../../domain/User/entities/WalletTransaction.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
} from "../../../domain/User/Types/WalletTypes.js";
import type { ITransactionContext } from "../../../infrastructure/databases/interface/ITransactionContext.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { AppError } from "../../../shared/errors/AppError.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { getBookingCurrency } from "../../constants/bookingConfig.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../../constants/walletConfig.js";
import type { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import type {
    CreateEmergencyPaymentOrderResponseDto,
    VerifyEmergencyPaymentDto,
    VerifyEmergencyPaymentResponseDto,
} from "../../dtos/emergency/EmergencyWorkflowDtos.js";
import type {
    ICreateEmergencyPaymentOrderUseCase,
    IVerifyEmergencyPaymentUseCase,
} from "../../interfaces/emergency/IEmergencyWorkflowUseCases.js";
import type { IMechanicNotificationService } from "../../interfaces/mechanic/IMechanicNotificationService.js";
import { calculateEmergencyPaymentAllocation } from "../../services/EmergencyPaymentAllocationCalculator.js";

export class EmergencyPaymentSettlementHelper {
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly estimateRepository: IEmergencyEstimateRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly transactionManager: ITransactionManager,
        private readonly notificationService?: IMechanicNotificationService,
        private readonly emergencyAllocationRepository?: IEmergencyPaymentAllocationRepository,
        private readonly walletRepository?: IWalletRepository,
        private readonly walletTransactionRepository?: IWalletTransactionRepository
    ) {
        const providedWalletDepsCount = [
            emergencyAllocationRepository,
            walletRepository,
            walletTransactionRepository,
        ].filter((dep) => dep !== undefined).length;
        if (providedWalletDepsCount > 0 && providedWalletDepsCount < 3) {
            throw new ConflictError(
                "Emergency payment settlement wallet dependencies are partially configured",
                "INCOMPLETE_EMERGENCY_WALLET_CONFIG"
            );
        }
    }

    private hasWalletAllocationDependencies(): boolean {
        return (
            this.emergencyAllocationRepository !== undefined &&
            this.walletRepository !== undefined &&
            this.walletTransactionRepository !== undefined
        );
    }

    async settlePaidPayment(input: {
        payment: EmergencyPayment;
        razorpayPaymentId: string;
        razorpaySignature?: string;
    }): Promise<VerifyEmergencyPaymentResponseDto> {
        const { payment, razorpayPaymentId, razorpaySignature } = input;
        const now = new Date();

        const settled = await this.transactionManager.execute(async (tx) => {
            const freshPayment = await this.emergencyPaymentRepository.findById(
                payment.id!,
                tx
            );
            const freshEstimate = await this.estimateRepository.findById(
                payment.estimateId,
                tx
            );

            if (!freshPayment || !freshEstimate) {
                throw new ConflictError(
                    "Emergency payment or estimate record missing during settlement",
                    "EMERGENCY_SETTLEMENT_MISSING"
                );
            }

            if (freshPayment.status === "refunded") {
                throw new BadRequest(
                    "Emergency payment has already been refunded",
                    "PAYMENT_ALREADY_REFUNDED"
                );
            }

            if (freshPayment.status === "requires_reconciliation") {
                throw new ConflictError(
                    freshPayment.failureReason ??
                        "Captured emergency payment requires manual reconciliation before activation.",
                    "EMERGENCY_PAYMENT_RECONCILIATION_REQUIRED"
                );
            }

            if (freshPayment.status === "paid" && freshEstimate.status === "paid") {
                if (this.hasWalletAllocationDependencies()) {
                    await this.ensurePendingAllocationAndWalletCredits(
                        freshPayment,
                        freshEstimate,
                        now,
                        tx
                    );
                }
                return { payment: freshPayment, estimate: freshEstimate, newlyPaid: false };
            }

            if (
                freshEstimate.status !== "approved" &&
                freshEstimate.status !== "paid"
            ) {
                throw new ConflictError(
                    `Cannot settle payment for estimate in status '${freshEstimate.status}'`,
                    "INVALID_ESTIMATE_PAYMENT_STATE"
                );
            }

            const paidPayment =
                freshPayment.status === "paid"
                    ? freshPayment
                    : await this.emergencyPaymentRepository.updateStatusWithGuard(
                          freshPayment.id!,
                          ["pending", "processing", "failed"],
                          "paid",
                          {
                              razorpayPaymentId,
                              ...(razorpaySignature !== undefined
                                  ? { razorpaySignature }
                                  : {}),
                              paidAt: now,
                          },
                          tx
                      );

            if (!paidPayment) {
                throw new ConflictError(
                    "Concurrent emergency payment update detected",
                    "PAYMENT_STATE_CONFLICT"
                );
            }

            const paidEstimate =
                freshEstimate.status === "paid"
                    ? freshEstimate
                    : await this.estimateRepository.updateStatusWithGuard(
                          freshEstimate.id!,
                          ["approved"],
                          "paid",
                          { paidAt: now },
                          tx
                      );

            if (!paidEstimate) {
                throw new ConflictError(
                    "Concurrent estimate update detected during payment settlement",
                    "ESTIMATE_STATE_CONFLICT"
                );
            }

            if (this.hasWalletAllocationDependencies()) {
                await this.ensurePendingAllocationAndWalletCredits(
                    paidPayment,
                    paidEstimate,
                    now,
                    tx
                );
            }

            return { payment: paidPayment, estimate: paidEstimate, newlyPaid: true };
        });

        if (settled.newlyPaid && this.notificationService) {
            const request = await this.emergencyRequestRepository.findById(
                settled.payment.emergencyRequestId
            );
            if (request) {
                await Promise.allSettled([
                    this.notificationService.notifyCustomerRequestUpdated(
                        request,
                        {
                            eventName: "emergency_payment_updated",
                            extraPayload: {
                                estimate: settled.estimate.toObject(),
                                payment: {
                                    paymentId: settled.payment.id,
                                    status: settled.payment.status,
                                    amount: settled.payment.amount,
                                    currency: settled.payment.currency,
                                    razorpayOrderId: settled.payment.razorpayOrderId,
                                    razorpayPaymentId: settled.payment.razorpayPaymentId,
                                    paidAt: settled.payment.paidAt,
                                },
                            },
                        }
                    ),
                    request.assignedMechanicId
                        ? this.notificationService.notifyMechanicRequestUpdated(
                              request.assignedMechanicId,
                              request.id!,
                              "emergency_payment_updated",
                              {
                                  estimate: settled.estimate.toObject(),
                                  payment: {
                                      paymentId: settled.payment.id,
                                      status: settled.payment.status,
                                      amount: settled.payment.amount,
                                      currency: settled.payment.currency,
                                      paidAt: settled.payment.paidAt,
                                  },
                              }
                          )
                        : Promise.resolve(),
                ]);
            }
        }

        return {
            emergencyRequestId: settled.payment.emergencyRequestId,
            estimateId: settled.estimate.id!,
            estimateStatus: settled.estimate.status,
            paymentId: settled.payment.id!,
            paymentStatus: settled.payment.status,
            razorpayOrderId: settled.payment.razorpayOrderId,
            razorpayPaymentId:
                settled.payment.razorpayPaymentId ?? razorpayPaymentId,
            amount: settled.payment.amount,
            currency: settled.payment.currency,
            ...(settled.payment.paidAt !== undefined
                ? { paidAt: settled.payment.paidAt }
                : {}),
        };
    }

    private async ensurePendingAllocationAndWalletCredits(
        paidPayment: EmergencyPayment,
        paidEstimate: EmergencyEstimate,
        now: Date,
        tx: ITransactionContext
    ): Promise<EmergencyPaymentAllocation> {
        const allocationRepo = this.emergencyAllocationRepository!;
        const walletRepo = this.walletRepository!;
        const walletTxRepo = this.walletTransactionRepository!;

        if (!paidPayment.id || !paidEstimate.id) {
            throw new ConflictError(
                "Emergency payment or estimate ID missing during allocation",
                "MISSING_EMERGENCY_SETTLEMENT_ID"
            );
        }

        if (paidEstimate.emergencyRequestId !== paidPayment.emergencyRequestId) {
            throw new ConflictError(
                "Emergency estimate does not belong to the payment request",
                "EMERGENCY_ESTIMATE_MISMATCH"
            );
        }

        const expectedEstimatePaise = Math.round(paidEstimate.totalAmount * 100);
        if (expectedEstimatePaise !== paidPayment.amountPaise) {
            throw new ConflictError(
                "Emergency payment amount does not match approved estimate amount",
                "EMERGENCY_AMOUNT_MISMATCH"
            );
        }

        const emergencyRequest =
            await this.emergencyRequestRepository.findById(
                paidPayment.emergencyRequestId
            );
        if (!emergencyRequest) {
            throw new ConflictError(
                "Emergency request not found during payment allocation",
                "EMERGENCY_REQUEST_NOT_FOUND"
            );
        }

        const mechanicId = paidPayment.mechanicId.trim();
        if (!mechanicId) {
            throw new ConflictError(
                "Emergency payment mechanic owner is missing for wallet allocation",
                "MISSING_MECHANIC_WALLET_OWNER"
            );
        }

        if (
            emergencyRequest.assignedMechanicId &&
            emergencyRequest.assignedMechanicId !== mechanicId
        ) {
            throw new ConflictError(
                "Emergency payment mechanic does not match assigned mechanic",
                "EMERGENCY_MECHANIC_MISMATCH"
            );
        }

        let allocation = await allocationRepo.findByEmergencyPaymentId(
            paidPayment.id,
            tx
        );

        if (!allocation) {
            const breakdown = calculateEmergencyPaymentAllocation({
                totalAmountPaise: paidPayment.amountPaise,
                currency: paidPayment.currency,
            });
            allocation = await allocationRepo.create(
                EmergencyPaymentAllocation.create({
                    emergencyPaymentId: paidPayment.id,
                    emergencyRequestId: paidPayment.emergencyRequestId,
                    estimateId: paidEstimate.id,
                    mechanicId,
                    totalAmountPaise: breakdown.totalAmountPaise,
                    mechanicSharePaise: breakdown.mechanicSharePaise,
                    platformSharePaise: breakdown.platformSharePaise,
                    adminSharePaise: breakdown.adminSharePaise,
                    currency: breakdown.currency,
                    status: "allocated",
                    settlementStatus: "pending",
                    allocatedAt: now,
                }),
                tx
            );
        } else {
            if (allocation.mechanicId !== mechanicId) {
                throw new ConflictError(
                    "Existing emergency allocation mechanic does not match payment",
                    "EMERGENCY_ALLOCATION_MISMATCH"
                );
            }
            if (allocation.totalAmountPaise !== paidPayment.amountPaise) {
                throw new ConflictError(
                    "Existing emergency allocation amount does not match payment",
                    "EMERGENCY_ALLOCATION_MISMATCH"
                );
            }
        }

        if (
            allocation.settlementStatus !== "pending" &&
            allocation.settlementStatus !== "failed"
        ) {
            return allocation;
        }

        if (!allocation.id) {
            throw new ConflictError(
                "Emergency payment allocation ID missing during pending wallet credit",
                "MISSING_EMERGENCY_ALLOCATION_ID"
            );
        }

        const mechanicOwnerKey = buildUserWalletOwnerKey(mechanicId);
        // Emergency commission policy: 90% Mechanic (withdrawable on release), 10% Super Admin Platform Revenue (non-withdrawable), 0% Admin Pool.
        const creditTargets: Array<{
            ownerType: WalletOwnerType;
            ownerId?: string;
            ownerRole: WalletOwnerRole;
            ownerKey: string;
            isWithdrawable: boolean;
            amountPaise: number;
            description: string;
        }> = [
            {
                ownerType: "user",
                ownerId: mechanicId,
                ownerRole: "mechanic",
                ownerKey: mechanicOwnerKey,
                isWithdrawable: true,
                amountPaise: allocation.mechanicSharePaise,
                description:
                    "Emergency repair mechanic earning (90%) credited to pending balance",
            },
            {
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                isWithdrawable: false,
                amountPaise: allocation.platformSharePaise,
                description:
                    "Emergency repair platform revenue (10%) credited to pending balance",
            },
        ];

        for (const target of creditTargets) {
            if (target.amountPaise <= 0) {
                continue;
            }

            const idempotencyKey = `emergency_pending:${allocation.id}:${target.ownerKey}:pending`;
            const existingEntry = await walletTxRepo.findByIdempotencyKey(
                idempotencyKey,
                tx
            );
            if (existingEntry) {
                continue;
            }

            const wallet = await walletRepo.findOrCreateWallet(
                {
                    ownerType: target.ownerType,
                    ownerRole: target.ownerRole,
                    ownerKey: target.ownerKey,
                    isWithdrawable: target.isWithdrawable,
                    ...(target.ownerId !== undefined
                        ? { ownerId: target.ownerId }
                        : {}),
                },
                tx
            );

            if (!wallet.id) {
                throw new ConflictError(
                    `Wallet ID missing for ${target.ownerKey}`,
                    "WALLET_CREATION_FAILED"
                );
            }

            const mutation = await walletRepo.creditPendingBalance(
                wallet.id,
                target.amountPaise,
                tx
            );

            await walletTxRepo.createEntry(
                WalletTransaction.create({
                    walletId: wallet.id,
                    ownerType: wallet.ownerType,
                    ownerRole: wallet.ownerRole,
                    ownerKey: wallet.ownerKey,
                    type: "EMERGENCY_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: target.amountPaise,
                    currency: allocation.currency,
                    previousBalancePaise: mutation.previousBalancePaise,
                    newBalancePaise: mutation.newBalancePaise,
                    status: "posted",
                    referenceType: "emergency_payment_allocation",
                    referenceId: allocation.id,
                    emergencyRequestId: paidPayment.emergencyRequestId,
                    emergencyPaymentId: paidPayment.id,
                    emergencyAllocationId: allocation.id,
                    idempotencyKey,
                    description: target.description,
                    metadata: {
                        domain: "emergency",
                        recipientRole: target.ownerRole,
                        stage: "payment_verification",
                        emergencyRequestId: paidPayment.emergencyRequestId,
                        emergencyPaymentId: paidPayment.id,
                    },
                    ...(wallet.ownerId !== undefined
                        ? { ownerId: wallet.ownerId }
                        : {}),
                }),
                tx
            );
        }

        const updatedAllocation =
            await allocationRepo.updateSettlementStatus(
                {
                    allocationId: allocation.id,
                    expectedStatuses: ["pending", "failed"],
                    settlementStatus: "pending_wallet_credited",
                },
                tx
            );

        if (!updatedAllocation) {
            const latestAllocation =
                await allocationRepo.findByEmergencyPaymentId(
                    paidPayment.id,
                    tx
                );
            if (
                latestAllocation &&
                (latestAllocation.settlementStatus === "pending_wallet_credited" ||
                    latestAllocation.settlementStatus === "settled")
            ) {
                return latestAllocation;
            }
            throw new ConflictError(
                "Concurrent emergency allocation settlement status update detected",
                "ALLOCATION_STATE_CONFLICT"
            );
        }

        return updatedAllocation;
    }
}

export class CreateEmergencyPaymentOrderUseCase
    implements ICreateEmergencyPaymentOrderUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly estimateRepository: IEmergencyEstimateRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly paymentGateway: IPaymentGateway
    ) {}

    async execute(
        requestId: string,
        userId: string
    ): Promise<CreateEmergencyPaymentOrderResponseDto> {
        if (!requestId || !requestId.trim()) {
            throw new BadRequest("Request ID is required");
        }

        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }
        if (request.userId !== userId) {
            throw new ForbiddenError(
                "Only the emergency request customer can initiate payment"
            );
        }
        if (request.status === "cancelled" || request.status === "completed") {
            throw new ConflictError(
                "Payment cannot be initiated for a closed emergency request"
            );
        }
        if (!request.assignedMechanicId) {
            throw new ConflictError("No mechanic is assigned to this request");
        }

        const latestEstimate =
            await this.estimateRepository.findLatestByEmergencyRequestId(
                requestId
            );
        if (!latestEstimate || !latestEstimate.id) {
            throw new NotfoundError(
                "No submitted estimate found for this emergency request",
                "ESTIMATE_NOT_FOUND"
            );
        }

        if (latestEstimate.status === "paid") {
            throw new ConflictError(
                "Approved estimate has already been paid",
                "ESTIMATE_ALREADY_PAID"
            );
        }

        if (latestEstimate.status !== "approved") {
            throw new ConflictError(
                "Approve the latest estimate revision before paying",
                "ESTIMATE_NOT_APPROVED"
            );
        }

        const amountInr = latestEstimate.totalAmount;
        const amountPaise = Math.round(amountInr * 100);
        const currency = getBookingCurrency();

        const existingPayment =
            await this.emergencyPaymentRepository.findLatestByEstimateId(
                latestEstimate.id
            );

        if (
            existingPayment &&
            existingPayment.status === "pending" &&
            existingPayment.amountPaise === amountPaise
        ) {
            return {
                emergencyRequestId: requestId,
                estimateId: latestEstimate.id,
                estimateRevision: latestEstimate.revision,
                paymentId: existingPayment.id!,
                razorpayOrderId: existingPayment.razorpayOrderId,
                amount: existingPayment.amount,
                amountPaise: existingPayment.amountPaise,
                currency: existingPayment.currency,
                keyId: this.paymentGateway.getKeyId(),
            };
        }

        if (existingPayment && existingPayment.status === "paid") {
            throw new ConflictError("Payment already completed for this estimate");
        }

        if (
            existingPayment &&
            existingPayment.status === "requires_reconciliation"
        ) {
            throw new ConflictError(
                existingPayment.failureReason ??
                    "A captured payment for this estimate requires manual reconciliation before creating a new order.",
                "EMERGENCY_PAYMENT_RECONCILIATION_REQUIRED"
            );
        }

        const receipt = `em_${requestId.slice(-10)}_r${latestEstimate.revision}`;
        const order = await this.paymentGateway.createOrder({
            amountPaise,
            currency,
            receipt,
            notes: {
                paymentDomain: "emergency",
                emergencyRequestId: requestId,
                estimateId: latestEstimate.id,
                revision: String(latestEstimate.revision),
                customerId: request.userId,
                mechanicId: request.assignedMechanicId,
            },
        });

        const idempotencyKey = `em_pay_${latestEstimate.id}_${Date.now()}`;
        const created = await this.emergencyPaymentRepository.create(
            new EmergencyPayment({
                emergencyRequestId: requestId,
                estimateId: latestEstimate.id,
                estimateRevision: latestEstimate.revision,
                customerId: request.userId,
                mechanicId: request.assignedMechanicId,
                amount: amountInr,
                amountPaise,
                currency,
                razorpayOrderId: order.orderId,
                status: "pending",
                idempotencyKey,
            })
        );

        return {
            emergencyRequestId: requestId,
            estimateId: latestEstimate.id,
            estimateRevision: latestEstimate.revision,
            paymentId: created.id!,
            razorpayOrderId: created.razorpayOrderId,
            amount: created.amount,
            amountPaise: created.amountPaise,
            currency: created.currency,
            keyId: this.paymentGateway.getKeyId(),
        };
    }
}

export class VerifyEmergencyPaymentUseCase
    implements IVerifyEmergencyPaymentUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly settlementHelper: EmergencyPaymentSettlementHelper
    ) {}

    async execute(
        requestId: string,
        userId: string,
        dto: VerifyEmergencyPaymentDto
    ): Promise<VerifyEmergencyPaymentResponseDto> {
        if (
            !requestId ||
            !dto?.razorpayOrderId?.trim() ||
            !dto?.razorpayPaymentId?.trim() ||
            !dto?.razorpaySignature?.trim()
        ) {
            throw new BadRequest(
                "Missing Razorpay verification fields",
                "INVALID_VERIFICATION_PAYLOAD"
            );
        }

        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }
        if (request.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to verify payment for this request"
            );
        }

        const payment =
            await this.emergencyPaymentRepository.findByRazorpayOrderId(
                dto.razorpayOrderId.trim()
            );

        if (!payment || payment.emergencyRequestId !== requestId) {
            throw new NotfoundError(
                "Payment order not found for this emergency request",
                "EMERGENCY_PAYMENT_NOT_FOUND"
            );
        }

        const trimmedPaymentId = dto.razorpayPaymentId.trim();
        const trimmedOrderId = dto.razorpayOrderId.trim();
        const trimmedSignature = dto.razorpaySignature.trim();

        if (payment.status === "refunded") {
            throw new BadRequest(
                "Emergency payment has already been refunded",
                "PAYMENT_ALREADY_REFUNDED"
            );
        }

        if (payment.status === "requires_reconciliation") {
            throw new ConflictError(
                payment.failureReason ??
                    "This captured emergency payment requires manual reconciliation before activation.",
                "EMERGENCY_PAYMENT_RECONCILIATION_REQUIRED"
            );
        }

        if (payment.status === "paid") {
            if (
                payment.razorpayPaymentId &&
                payment.razorpayPaymentId !== trimmedPaymentId
            ) {
                throw new ConflictError(
                    "Payment ID mismatch for already paid emergency order",
                    "PAYMENT_ID_MISMATCH"
                );
            }
            return this.settlementHelper.settlePaidPayment({
                payment,
                razorpayPaymentId: payment.razorpayPaymentId ?? trimmedPaymentId,
            });
        }

        const signatureValid = this.paymentGateway.verifyPaymentSignature({
            orderId: trimmedOrderId,
            paymentId: trimmedPaymentId,
            signature: trimmedSignature,
        });

        if (!signatureValid) {
            throw new BadRequest(
                "Invalid Razorpay payment signature",
                "INVALID_PAYMENT_SIGNATURE"
            );
        }

        const gatewayPayment =
            await this.paymentGateway.fetchPayment(trimmedPaymentId);

        if (gatewayPayment.orderId !== payment.razorpayOrderId) {
            throw new BadRequest(
                "Payment order ID mismatch",
                "PAYMENT_ORDER_MISMATCH"
            );
        }

        const isCaptured =
            gatewayPayment.status === "captured" ||
            gatewayPayment.captured === true;

        if (
            gatewayPayment.amount !== payment.amountPaise ||
            gatewayPayment.currency.toUpperCase() !==
                payment.currency.toUpperCase()
        ) {
            if (isCaptured) {
                await this.emergencyPaymentRepository.updateStatusWithGuard(
                    payment.id!,
                    ["pending", "processing", "failed"],
                    "requires_reconciliation",
                    {
                        razorpayPaymentId: trimmedPaymentId,
                        failureReason: `Captured payment amount or currency mismatch (expected ${payment.amountPaise} ${payment.currency}, gateway ${gatewayPayment.amount} ${gatewayPayment.currency})`.slice(
                            0,
                            500
                        ),
                    }
                );
            }
            throw new BadRequest(
                "Payment amount or currency mismatch",
                "PAYMENT_AMOUNT_MISMATCH"
            );
        }

        if (!isCaptured) {
            // Preserve recoverable pending/processing state when payment is authorized or otherwise uncaptured.
            throw new ConflictError(
                `Payment has not been captured by Razorpay (status: ${gatewayPayment.status})`,
                "PAYMENT_NOT_CAPTURED"
            );
        }

        try {
            return await this.settlementHelper.settlePaidPayment({
                payment,
                razorpayPaymentId: trimmedPaymentId,
                razorpaySignature: trimmedSignature,
            });
        } catch (error: unknown) {
            if (
                error instanceof AppError &&
                error.code === "INVALID_ESTIMATE_PAYMENT_STATE"
            ) {
                await this.emergencyPaymentRepository.updateStatusWithGuard(
                    payment.id!,
                    ["pending", "processing", "failed"],
                    "requires_reconciliation",
                    {
                        razorpayPaymentId: trimmedPaymentId,
                        failureReason: error.message.slice(0, 500),
                    }
                );
            }
            throw error;
        }
    }
}

