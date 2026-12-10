import {
    getScheduledAllocationPaiseBreakdown,
    getWalletOwnerKeysForScheduledAllocation,
} from "../../constants/walletConfig.js";
import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type {
    IPaymentAllocationSettlementRepository,
    IPaymentRepository,
} from "../../../domain/repositories/IPaymentRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../../domain/repositories/IWalletTransactionRepository.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import type { Payment } from "../../../domain/User/entities/Payment.js";
import type { PaymentAllocation } from "../../../domain/User/entities/PaymentAllocation.js";
import type { Wallet } from "../../../domain/User/entities/Wallet.js";
import { WalletTransaction } from "../../../domain/User/entities/WalletTransaction.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
    WalletTransactionType,
} from "../../../domain/User/Types/WalletTypes.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../../../infrastructure/databases/interface/ITransactionContext.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { MechanicBookingActionResponseDto } from "../../dtos/booking/ScheduledBookingDtos.js";
import type { ICompleteMechanicBookingUseCase } from "../../interfaces/booking/IScheduledBookingUseCases.js";
import { BookingValidator } from "../../validators/BookingValidator.js";

interface ReleaseTargetSpec {
    ownerType: WalletOwnerType;
    ownerId?: string;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    isWithdrawable: boolean;
    amountPaise: number;
    pendingDebitDescription: string;
    availableCreditDescription: string;
    availableCreditType: WalletTransactionType;
}

interface VerifiedTargetWallet {
    target: ReleaseTargetSpec;
    wallet: Wallet;
}

export class CompleteMechanicBookingUseCase
    implements ICompleteMechanicBookingUseCase
{
    constructor(
        private readonly _bookingRepository: IBookingRepository,
        private readonly _paymentRepository: IPaymentRepository,
        private readonly _allocationSettlementRepository: IPaymentAllocationSettlementRepository,
        private readonly _walletRepository: IWalletRepository,
        private readonly _walletTransactionRepository: IWalletTransactionRepository,
        private readonly _transactionManager: ITransactionManager
    ) {}

    async execute(
        mechanicId: string,
        bookingId: string
    ): Promise<MechanicBookingActionResponseDto> {
        const validBookingId = BookingValidator.validateNonEmptyString(
            bookingId,
            "Booking ID"
        );

        return this._transactionManager.execute(async (transaction) => {
            const freshBooking = await this._bookingRepository.findById(
                validBookingId,
                transaction
            );
            this.assertBookingCompletable(freshBooking, mechanicId);

            const freshPayment =
                await this._paymentRepository.findLatestByBookingId(
                    freshBooking.id!,
                    transaction
                );
            this.assertPaidInrPayment(freshPayment, freshBooking.id!);

            const freshAllocation =
                await this._paymentRepository.findAllocationByBookingId(
                    freshBooking.id!,
                    transaction
                );
            this.assertReconciledAllocation(
                freshAllocation,
                freshBooking,
                freshPayment
            );

            const paise = getScheduledAllocationPaiseBreakdown(freshAllocation);
            if (paise.totalPaise !== freshPayment.amountPaise) {
                throw new ConflictError(
                    "Payment allocation total does not match payment amount",
                    "ALLOCATION_PAYMENT_AMOUNT_MISMATCH"
                );
            }

            const ownerKeys = getWalletOwnerKeysForScheduledAllocation(
                freshBooking.mechanicId
            );

            const allTargets: ReleaseTargetSpec[] = [
                {
                    ownerType: "user",
                    ownerId: freshBooking.mechanicId,
                    ownerRole: "mechanic",
                    ownerKey: ownerKeys.mechanicOwnerKey,
                    isWithdrawable: true,
                    amountPaise: paise.mechanicPaise,
                    pendingDebitDescription:
                        "Release mechanic scheduled booking earning from pending balance",
                    availableCreditDescription:
                        "Mechanic scheduled booking earning available for withdrawal",
                    availableCreditType: "BOOKING_EARNING_RELEASED",
                },
                {
                    ownerType: "system",
                    ownerRole: "admin",
                    ownerKey: ownerKeys.adminPoolOwnerKey,
                    isWithdrawable: true,
                    amountPaise: paise.adminPaise,
                    pendingDebitDescription:
                        "Release Central Admin Pool commission from pending balance",
                    availableCreditDescription:
                        "Central Admin Pool commission available",
                    availableCreditType: "BOOKING_EARNING_RELEASED",
                },
                {
                    ownerType: "system",
                    ownerRole: "platform_revenue",
                    ownerKey: ownerKeys.platformRevenueOwnerKey,
                    isWithdrawable: false,
                    amountPaise: paise.platformRevenuePaise,
                    pendingDebitDescription:
                        "Release platform revenue share from pending balance",
                    availableCreditDescription:
                        "Platform revenue credited as non-withdrawable available revenue",
                    availableCreditType: "PLATFORM_REVENUE_CREDITED",
                },
            ];

            const positiveTargets = allTargets.filter(
                (target) => target.amountPaise > 0
            );

            const verifiedTargets = await this.loadAndVerifyWalletsAndPendingLedger(
                positiveTargets,
                freshBooking,
                freshPayment,
                freshAllocation,
                transaction
            );

            const now = new Date();
            const updatedBooking = await this._bookingRepository.updateStatus(
                freshBooking.id!,
                "completed",
                { completedAt: now },
                ["in_progress"],
                transaction
            );

            if (!updatedBooking) {
                throw new ConflictError(
                    "Booking status changed and can no longer be completed",
                    "BOOKING_STATE_CONFLICT"
                );
            }

            const claimedAllocation =
                await this._allocationSettlementRepository.updateAllocationSettlementStatus(
                    freshAllocation.id!,
                    "processing",
                    undefined,
                    ["pending_wallet_credited"],
                    transaction
                );

            if (!claimedAllocation) {
                throw new ConflictError(
                    "Payment allocation could not be claimed for settlement",
                    "ALLOCATION_SETTLEMENT_CONFLICT"
                );
            }

            for (const { target, wallet } of verifiedTargets) {
                await this.releaseTargetWalletAndRecordLedger(
                    target,
                    wallet,
                    freshBooking,
                    freshPayment,
                    freshAllocation,
                    transaction
                );
            }

            const settledAllocation =
                await this._allocationSettlementRepository.updateAllocationSettlementStatus(
                    freshAllocation.id!,
                    "settled",
                    { settledAt: now },
                    ["processing"],
                    transaction
                );

            if (!settledAllocation) {
                throw new ConflictError(
                    "Failed to finalize payment allocation settlement",
                    "ALLOCATION_SETTLEMENT_FINALIZE_FAILED"
                );
            }

            return {
                bookingId: updatedBooking.id!,
                status: updatedBooking.status,
                ...(updatedBooking.startedAt !== undefined
                    ? { startedAt: updatedBooking.startedAt }
                    : {}),
                ...(updatedBooking.completedAt !== undefined
                    ? { completedAt: updatedBooking.completedAt }
                    : {}),
                ...(updatedBooking.updatedAt !== undefined
                    ? { updatedAt: updatedBooking.updatedAt }
                    : {}),
            };
        });
    }

    private assertBookingCompletable(
        booking: Booking | null,
        mechanicId: string
    ): asserts booking is Booking {
        if (!booking || !booking.id) {
            throw new NotfoundError("Booking not found", "BOOKING_NOT_FOUND");
        }
        if (booking.mechanicId !== mechanicId) {
            throw new ForbiddenError(
                "You are not authorized to manage this booking",
                "BOOKING_FORBIDDEN"
            );
        }
        if (booking.bookingType !== "scheduled") {
            throw new BadRequest(
                "Only scheduled bookings can be completed here",
                "INVALID_BOOKING_TYPE"
            );
        }
        if (booking.status !== "in_progress") {
            if (booking.status === "completed") {
                throw new ConflictError(
                    "Service has already been completed",
                    "BOOKING_ALREADY_COMPLETED"
                );
            }
            throw new ConflictError(
                `Cannot complete service before starting (current status: '${booking.status}')`,
                "INVALID_BOOKING_STATUS_TRANSITION"
            );
        }
    }

    private assertPaidInrPayment(
        payment: Payment | null,
        expectedBookingId: string
    ): asserts payment is Payment {
        if (!payment || !payment.id) {
            throw new ConflictError(
                "No customer payment record found for this booking",
                "PAYMENT_NOT_FOUND"
            );
        }
        if (payment.bookingId !== expectedBookingId) {
            throw new ConflictError(
                "Payment record does not belong to the requested booking",
                "PAYMENT_BOOKING_MISMATCH"
            );
        }
        if (payment.status !== "paid") {
            throw new ConflictError(
                `Cannot complete booking settlement while payment status is '${payment.status}'`,
                "PAYMENT_NOT_PAID"
            );
        }
        if (payment.currency.toUpperCase() !== "INR") {
            throw new BadRequest(
                "Scheduled booking wallet settlement supports INR currency only",
                "UNSUPPORTED_SETTLEMENT_CURRENCY"
            );
        }
    }

    private assertReconciledAllocation(
        allocation: PaymentAllocation | null,
        booking: Booking,
        payment: Payment
    ): asserts allocation is PaymentAllocation {
        if (!allocation || !allocation.id) {
            throw new ConflictError(
                "Payment allocation not found for this booking",
                "PAYMENT_ALLOCATION_MISSING"
            );
        }
        if (allocation.bookingId !== booking.id) {
            throw new ConflictError(
                "Payment allocation does not belong to this booking",
                "ALLOCATION_BOOKING_MISMATCH"
            );
        }
        if (allocation.paymentId !== payment.id) {
            throw new ConflictError(
                "Payment allocation does not match booking payment",
                "ALLOCATION_PAYMENT_MISMATCH"
            );
        }
        if (allocation.mechanicId !== booking.mechanicId) {
            throw new ConflictError(
                "Payment allocation mechanic does not match booking mechanic",
                "ALLOCATION_MECHANIC_MISMATCH"
            );
        }

        const paymentCurrency = payment.currency.toUpperCase();
        const allocationCurrency = allocation.currency.toUpperCase();
        if (
            paymentCurrency !== "INR" ||
            allocationCurrency !== "INR" ||
            allocationCurrency !== paymentCurrency
        ) {
            throw new BadRequest(
                "Scheduled booking wallet settlement supports INR currency only",
                "UNSUPPORTED_SETTLEMENT_CURRENCY"
            );
        }

        if (allocation.status !== "allocated") {
            throw new ConflictError(
                `Invalid payment allocation status '${allocation.status}' for completion settlement`,
                "INVALID_ALLOCATION_STATUS"
            );
        }

        if (
            allocation.settlementStatus === "settled" ||
            allocation.settlementStatus === "processing"
        ) {
            throw new ConflictError(
                "Payment allocation settlement is already processed or settled",
                "ALLOCATION_ALREADY_SETTLED"
            );
        }

        if (allocation.settlementStatus === "reversed") {
            throw new ConflictError(
                "Cannot settle a reversed payment allocation",
                "ALLOCATION_REVERSED"
            );
        }

        if (allocation.settlementStatus !== "pending_wallet_credited") {
            throw new ConflictError(
                "Stage 3 pending wallet credits must exist before booking completion",
                "PENDING_WALLET_CREDITS_MISSING"
            );
        }
    }

    private async loadAndVerifyWalletsAndPendingLedger(
        positiveTargets: ReleaseTargetSpec[],
        booking: Booking,
        payment: Payment,
        allocation: PaymentAllocation,
        transaction: ITransactionContext
    ): Promise<VerifiedTargetWallet[]> {
        const verified: VerifiedTargetWallet[] = [];

        for (const target of positiveTargets) {
            const wallet = await this._walletRepository.findByOwner(
                target.ownerRole,
                target.ownerKey,
                transaction
            );

            if (!wallet || !wallet.id) {
                throw new ConflictError(
                    `Required wallet '${target.ownerKey}' was not found`,
                    "WALLET_NOT_FOUND"
                );
            }

            if (
                wallet.ownerType !== target.ownerType ||
                wallet.ownerRole !== target.ownerRole ||
                wallet.ownerKey !== target.ownerKey ||
                wallet.ownerId !== target.ownerId
            ) {
                throw new ConflictError(
                    `Wallet '${target.ownerKey}' ownership configuration does not match expected owner`,
                    "INVALID_WALLET_OWNER_CONFIG"
                );
            }

            if (wallet.isWithdrawable !== target.isWithdrawable) {
                throw new ConflictError(
                    `Wallet '${target.ownerKey}' withdrawability configuration is invalid`,
                    "INVALID_WALLET_WITHDRAWABLE_CONFIG"
                );
            }

            if (wallet.currency !== "INR") {
                throw new BadRequest(
                    "Wallet currency must be INR for scheduled settlement",
                    "UNSUPPORTED_SETTLEMENT_CURRENCY"
                );
            }

            if (wallet.pendingBalancePaise < target.amountPaise) {
                throw new ConflictError(
                    `Insufficient pending balance in wallet '${target.ownerKey}'`,
                    "INSUFFICIENT_PENDING_WALLET_BALANCE"
                );
            }

            const expectedPendingKey = `booking_pending:${allocation.id!}:${target.ownerKey}:pending`;
            const pendingEntry =
                await this._walletTransactionRepository.findByIdempotencyKey(
                    expectedPendingKey,
                    transaction
                );

            if (!pendingEntry) {
                throw new ConflictError(
                    `Missing Stage 3 pending ledger entry for '${target.ownerKey}'`,
                    "PENDING_LEDGER_ENTRY_MISSING"
                );
            }

            const hasValidSnapshots =
                Number.isSafeInteger(pendingEntry.previousBalancePaise) &&
                pendingEntry.previousBalancePaise >= 0 &&
                Number.isSafeInteger(pendingEntry.newBalancePaise) &&
                pendingEntry.newBalancePaise >= 0 &&
                pendingEntry.newBalancePaise -
                    pendingEntry.previousBalancePaise ===
                    target.amountPaise;

            const isEntryConsistent =
                pendingEntry.idempotencyKey === expectedPendingKey &&
                pendingEntry.walletId === wallet.id &&
                pendingEntry.ownerType === target.ownerType &&
                pendingEntry.ownerRole === target.ownerRole &&
                pendingEntry.ownerId === target.ownerId &&
                pendingEntry.ownerKey === target.ownerKey &&
                pendingEntry.referenceType === "payment_allocation" &&
                pendingEntry.referenceId === allocation.id &&
                pendingEntry.bookingId === booking.id &&
                pendingEntry.paymentId === payment.id &&
                pendingEntry.allocationId === allocation.id &&
                pendingEntry.type === "BOOKING_EARNING_PENDING" &&
                pendingEntry.direction === "credit" &&
                pendingEntry.balanceBucket === "pending" &&
                pendingEntry.status === "posted" &&
                pendingEntry.currency === "INR" &&
                pendingEntry.amountPaise === target.amountPaise &&
                hasValidSnapshots;

            if (!isEntryConsistent) {
                throw new ConflictError(
                    `Stage 3 pending ledger entry for '${target.ownerKey}' is inconsistent`,
                    "PENDING_LEDGER_ENTRY_INCONSISTENT"
                );
            }

            verified.push({ target, wallet });
        }

        return verified;
    }

    private async releaseTargetWalletAndRecordLedger(
        target: ReleaseTargetSpec,
        wallet: Wallet,
        booking: Booking,
        payment: Payment,
        allocation: PaymentAllocation,
        transaction: ITransactionContext
    ): Promise<void> {
        const release = await this._walletRepository.releasePendingToAvailable(
            wallet.id!,
            target.amountPaise,
            transaction
        );

        if (!release) {
            throw new ConflictError(
                `Insufficient pending balance while releasing wallet '${target.ownerKey}'`,
                "INSUFFICIENT_PENDING_WALLET_BALANCE"
            );
        }

        const allocationId = allocation.id!;
        const pendingDebitKey = `booking_release:${allocationId}:${target.ownerKey}:pending`;
        const availableCreditKey = `booking_release:${allocationId}:${target.ownerKey}:available`;

        const baseLedgerFields = {
            walletId: release.wallet.id!,
            ownerType: release.wallet.ownerType,
            ownerRole: release.wallet.ownerRole,
            ownerKey: release.wallet.ownerKey,
            currency: "INR" as const,
            amountPaise: target.amountPaise,
            status: "posted" as const,
            referenceType: "payment_allocation" as const,
            referenceId: allocationId,
            bookingId: booking.id,
            paymentId: payment.id,
            allocationId,
            metadata: {
                recipientRole: release.wallet.ownerRole,
                stage: "booking_completion",
            },
            ...(release.wallet.ownerId !== undefined
                ? { ownerId: release.wallet.ownerId }
                : {}),
        };

        await this._walletTransactionRepository.createEntry(
            WalletTransaction.create({
                ...baseLedgerFields,
                type: "BOOKING_EARNING_RELEASED",
                direction: "debit",
                balanceBucket: "pending",
                previousBalancePaise: release.pendingBeforePaise,
                newBalancePaise: release.pendingAfterPaise,
                idempotencyKey: pendingDebitKey,
                description: target.pendingDebitDescription,
            }),
            transaction
        );

        await this._walletTransactionRepository.createEntry(
            WalletTransaction.create({
                ...baseLedgerFields,
                type: target.availableCreditType,
                direction: "credit",
                balanceBucket: "available",
                previousBalancePaise: release.availableBeforePaise,
                newBalancePaise: release.availableAfterPaise,
                idempotencyKey: availableCreditKey,
                description: target.availableCreditDescription,
            }),
            transaction
        );
    }
}
