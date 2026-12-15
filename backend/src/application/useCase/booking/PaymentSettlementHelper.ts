import { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import {
    IPaymentAllocationSettlementRepository,
    IPaymentRepository,
} from "../../../domain/repositories/IPaymentRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../../domain/repositories/IWalletTransactionRepository.js";
import { Booking } from "../../../domain/User/entities/Booking.js";
import { Payment } from "../../../domain/User/entities/Payment.js";
import { PaymentAllocation } from "../../../domain/User/entities/PaymentAllocation.js";
import { WalletTransaction } from "../../../domain/User/entities/WalletTransaction.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
} from "../../../domain/User/Types/WalletTypes.js";
import { ITransactionContext } from "../../../infrastructure/databases/interface/ITransactionContext.js";
import { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import { getPaymentAllocationBreakdown } from "../../constants/bookingConfig.js";
import {
    getScheduledAllocationPaiseBreakdown,
    getWalletOwnerKeysForScheduledAllocation,
} from "../../constants/walletConfig.js";
import { VerifyPaymentResponseDto } from "../../dtos/booking/ScheduledBookingDtos.js";

export interface SettlePaidPaymentInput {
    booking: Booking;
    payment: Payment;
    razorpayPaymentId: string;
    razorpaySignature?: string;
}

export class PaymentSettlementHelper {
    constructor(
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly paymentGateway: IPaymentGateway,
        private readonly transactionManager: ITransactionManager,
        private readonly walletRepository?: IWalletRepository,
        private readonly walletTransactionRepository?: IWalletTransactionRepository,
        private readonly allocationSettlementRepository?: IPaymentAllocationSettlementRepository
    ) {}

    private hasWalletIntegration(): boolean {
        return Boolean(
            this.walletRepository &&
                this.walletTransactionRepository &&
                this.allocationSettlementRepository
        );
    }

    private isPendingWalletStepNeeded(
        allocation: PaymentAllocation
    ): boolean {
        if (!this.hasWalletIntegration()) {
            return false;
        }
        return (
            allocation.settlementStatus === undefined ||
            allocation.settlementStatus === "pending" ||
            allocation.settlementStatus === "failed"
        );
    }

    async settleOrRefund(
        input: SettlePaidPaymentInput
    ): Promise<VerifyPaymentResponseDto> {
        const { booking, payment, razorpayPaymentId, razorpaySignature } = input;
        const now = new Date();

        if (payment.status === "paid" && booking.status === "confirmed") {
            const existingAllocation =
                await this.paymentRepository.findAllocationByBookingId(booking.id!);
            if (
                existingAllocation &&
                !this.isPendingWalletStepNeeded(existingAllocation)
            ) {
                return this.buildResponse(booking, payment, existingAllocation);
            }
        }

        const isReservationExpired =
            booking.status === "expired" ||
            (booking.status === "pending_payment" &&
                booking.reservationExpiresAt !== undefined &&
                booking.reservationExpiresAt <= now);

        if (isReservationExpired) {
            const refundOutcome = await this.handleExpiredReservationRefund(
                booking,
                payment,
                razorpayPaymentId,
                now
            );
            if (refundOutcome === "refund_pending") {
                throw new ConflictError(
                    "Booking reservation expired before payment completion and automatic refund failed; marked refund_pending for retry.",
                    "RESERVATION_EXPIRED_REFUND_FAILED"
                );
            }
            throw new ConflictError(
                "Booking reservation expired before payment completion. Automatic refund has been initiated.",
                "RESERVATION_EXPIRED_REFUND_INITIATED"
            );
        }

        return this.transactionManager.execute(async (transaction) => {
            const freshBooking = await this.bookingRepository.findById(
                booking.id!,
                transaction
            );
            const freshPayment = await this.paymentRepository.findById(
                payment.id!,
                transaction
            );

            if (!freshBooking || !freshPayment) {
                throw new ConflictError(
                    "Booking or payment record not found during settlement",
                    "SETTLEMENT_RECORD_MISSING"
                );
            }

            if (
                freshPayment.status === "paid" &&
                freshBooking.status === "confirmed"
            ) {
                const existingAllocation =
                    await this.paymentRepository.findAllocationByBookingId(
                        freshBooking.id!,
                        transaction
                    );
                if (existingAllocation) {
                    const syncedAllocation =
                        await this.creditPendingAllocationWallets(
                            existingAllocation,
                            freshPayment,
                            freshBooking,
                            transaction
                        );
                    return this.buildResponse(
                        freshBooking,
                        freshPayment,
                        syncedAllocation
                    );
                }
            }

            if (freshBooking.status !== "pending_payment") {
                throw new ConflictError(
                    `Booking cannot be confirmed from status: ${freshBooking.status}`,
                    "INVALID_BOOKING_STATUS_FOR_PAYMENT"
                );
            }

            const updatedPayment = await this.paymentRepository.updateStatus(
                freshPayment.id!,
                "paid",
                {
                    razorpayPaymentId,
                    ...(razorpaySignature !== undefined
                        ? { razorpaySignature }
                        : {}),
                    paidAt: now,
                },
                ["created", "pending", "failed"],
                transaction
            );

            if (!updatedPayment) {
                const latestPayment = await this.paymentRepository.findById(
                    freshPayment.id!,
                    transaction
                );
                const latestBooking = await this.bookingRepository.findById(
                    freshBooking.id!,
                    transaction
                );
                const existingAllocation =
                    await this.paymentRepository.findAllocationByBookingId(
                        freshBooking.id!,
                        transaction
                    );
                if (
                    latestPayment?.status === "paid" &&
                    latestBooking?.status === "confirmed" &&
                    existingAllocation
                ) {
                    const syncedAllocation =
                        await this.creditPendingAllocationWallets(
                            existingAllocation,
                            latestPayment,
                            latestBooking,
                            transaction
                        );
                    return this.buildResponse(
                        latestBooking,
                        latestPayment,
                        syncedAllocation
                    );
                }
                throw new ConflictError(
                    "Payment state changed concurrently",
                    "PAYMENT_CONCURRENT_MODIFICATION"
                );
            }

            const updatedBooking = await this.bookingRepository.updateStatus(
                freshBooking.id!,
                "confirmed",
                {
                    paymentId: updatedPayment.id!,
                    confirmedAt: now,
                },
                ["pending_payment"],
                transaction
            );

            if (!updatedBooking) {
                throw new ConflictError(
                    "Booking reservation could not be confirmed",
                    "BOOKING_CONFIRMATION_FAILED"
                );
            }

            let allocation =
                await this.paymentRepository.findAllocationByBookingId(
                    updatedBooking.id!,
                    transaction
                );

            if (!allocation) {
                const breakdown = getPaymentAllocationBreakdown(
                    updatedPayment.amount
                );
                allocation = await this.paymentRepository.createAllocation(
                    PaymentAllocation.create({
                        paymentId: updatedPayment.id!,
                        bookingId: updatedBooking.id!,
                        mechanicId: updatedBooking.mechanicId,
                        totalAmount: breakdown.totalAmount,
                        superAdminShare: breakdown.superAdminShare,
                        adminShare: breakdown.adminShare,
                        mechanicShare: breakdown.mechanicShare,
                        currency: updatedPayment.currency,
                        status: "allocated",
                        settlementStatus: "pending",
                        allocatedAt: now,
                    }),
                    transaction
                );
            }

            allocation = await this.creditPendingAllocationWallets(
                allocation,
                updatedPayment,
                updatedBooking,
                transaction
            );

            return this.buildResponse(updatedBooking, updatedPayment, allocation);
        });
    }

    private async creditPendingAllocationWallets(
        allocation: PaymentAllocation,
        payment: Payment,
        booking: Booking,
        transaction: ITransactionContext
    ): Promise<PaymentAllocation> {
        if (!this.isPendingWalletStepNeeded(allocation)) {
            return allocation;
        }

        const walletRepo = this.walletRepository!;
        const walletTxRepo = this.walletTransactionRepository!;
        const settlementRepo = this.allocationSettlementRepository!;

        if (!allocation.id) {
            throw new ConflictError(
                "Payment allocation ID is missing during pending wallet credit",
                "MISSING_ALLOCATION_ID"
            );
        }

        const mechanicId = booking.mechanicId?.trim();
        if (!mechanicId) {
            throw new ConflictError(
                "Booking mechanic owner is missing for pending wallet credit",
                "MISSING_MECHANIC_WALLET_OWNER"
            );
        }

        const paise = getScheduledAllocationPaiseBreakdown(allocation);
        const ownerKeys = getWalletOwnerKeysForScheduledAllocation(mechanicId);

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
                ownerKey: ownerKeys.mechanicOwnerKey,
                isWithdrawable: true,
                amountPaise: paise.mechanicPaise,
                description:
                    "Scheduled booking mechanic earning credited to pending balance",
            },
            {
                ownerType: "system",
                ownerRole: "admin",
                ownerKey: ownerKeys.adminPoolOwnerKey,
                isWithdrawable: true,
                amountPaise: paise.adminPaise,
                description:
                    "Scheduled booking Central Admin Pool commission credited to pending balance",
            },
            {
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: ownerKeys.platformRevenueOwnerKey,
                isWithdrawable: false,
                amountPaise: paise.platformRevenuePaise,
                description:
                    "Scheduled booking platform revenue credited to pending balance",
            },
        ];

        for (const target of creditTargets) {
            if (target.amountPaise <= 0) {
                continue;
            }

            const idempotencyKey = `booking_pending:${allocation.id}:${target.ownerKey}:pending`;
            const existingEntry = await walletTxRepo.findByIdempotencyKey(
                idempotencyKey,
                transaction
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
                transaction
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
                transaction
            );

            await walletTxRepo.createEntry(
                WalletTransaction.create({
                    walletId: wallet.id,
                    ownerType: wallet.ownerType,
                    ownerRole: wallet.ownerRole,
                    ownerKey: wallet.ownerKey,
                    type: "BOOKING_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: target.amountPaise,
                    currency: "INR",
                    previousBalancePaise: mutation.previousBalancePaise,
                    newBalancePaise: mutation.newBalancePaise,
                    status: "posted",
                    referenceType: "payment_allocation",
                    referenceId: allocation.id,
                    bookingId: booking.id,
                    paymentId: payment.id,
                    allocationId: allocation.id,
                    idempotencyKey,
                    description: target.description,
                    metadata: {
                        recipientRole: target.ownerRole,
                        stage: "payment_verification",
                    },
                    ...(wallet.ownerId !== undefined
                        ? { ownerId: wallet.ownerId }
                        : {}),
                }),
                transaction
            );
        }

        const expectedStatuses =
            allocation.settlementStatus !== undefined
                ? (["pending", "failed"] as Array<
                      "pending" | "failed"
                  >)
                : undefined;

        const updatedAllocation =
            await settlementRepo.updateAllocationSettlementStatus(
                allocation.id,
                "pending_wallet_credited",
                undefined,
                expectedStatuses,
                transaction
            );

        return updatedAllocation ?? allocation;
    }

    private async handleExpiredReservationRefund(
        booking: Booking,
        payment: Payment,
        razorpayPaymentId: string,
        now: Date
    ): Promise<"refunded" | "refund_requested" | "refund_pending"> {
        if (booking.status === "pending_payment") {
            await this.bookingRepository.updateStatus(
                booking.id!,
                "expired",
                { expiredAt: now },
                ["pending_payment"]
            );
        }

        if (
            payment.status === "refunded" ||
            payment.status === "refund_requested"
        ) {
            return payment.status;
        }

        try {
            const refund = await this.paymentGateway.refundPayment({
                paymentId: razorpayPaymentId,
                amountPaise: payment.amountPaise,
                notes: {
                    bookingId: booking.id!,
                    reason: "Booking reservation expired",
                },
            });

            if (refund.status === "processed") {
                await this.paymentRepository.updateStatus(payment.id!, "refunded", {
                    razorpayPaymentId,
                    refundId: refund.refundId,
                    refundedAt: now,
                    failureReason: "Reservation expired; payment refunded",
                });
                return "refunded";
            } else {
                await this.paymentRepository.updateStatus(
                    payment.id!,
                    "refund_requested",
                    {
                        razorpayPaymentId,
                        refundId: refund.refundId,
                        failureReason: `Reservation expired; refund requested (status: ${refund.status})`,
                    }
                );
                return "refund_requested";
            }
        } catch (error: unknown) {
            const reason =
                error instanceof Error ? error.message : "Automatic refund failed";
            await this.paymentRepository.updateStatus(
                payment.id!,
                "refund_pending",
                {
                    razorpayPaymentId,
                    failureReason: `Reservation expired; refund pending: ${reason}`,
                }
            );
            return "refund_pending";
        }
    }

    private buildResponse(
        booking: Booking,
        payment: Payment,
        allocation: PaymentAllocation
    ): VerifyPaymentResponseDto {
        return {
            bookingId: booking.id!,
            bookingStatus: booking.status,
            paymentId: payment.id!,
            paymentStatus: payment.status,
            razorpayOrderId: payment.razorpayOrderId,
            razorpayPaymentId: payment.razorpayPaymentId ?? "",
            amount: payment.amount,
            currency: payment.currency,
            ...(booking.confirmedAt !== undefined
                ? { confirmedAt: booking.confirmedAt }
                : {}),
            allocation: {
                id: allocation.id!,
                totalAmount: allocation.totalAmount,
                superAdminShare: allocation.superAdminShare,
                adminShare: allocation.adminShare,
                mechanicShare: allocation.mechanicShare,
                currency: allocation.currency,
                status: allocation.status,
                ...(allocation.allocatedAt !== undefined
                    ? { allocatedAt: allocation.allocatedAt }
                    : {}),
            },
        };
    }
}

