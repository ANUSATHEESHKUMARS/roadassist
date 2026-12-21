import { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import { IPaymentRepository } from "../../../domain/repositories/IPaymentRepository.js";
import { Payment } from "../../../domain/User/entities/Payment.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IPaymentGateway } from "../../contracts/IPaymentGateway.js";
import {
    getBookingAmountInr,
    getBookingCurrency,
} from "../../constants/bookingConfig.js";
import {
    CreatePaymentOrderDto,
    CreatePaymentOrderResponseDto,
} from "../../dtos/booking/ScheduledBookingDtos.js";
import { ICreatePaymentOrderUseCase } from "../../interfaces/booking/IScheduledBookingUseCases.js";
import { ScheduledBookingEligibilityService } from "../../services/ScheduledBookingEligibilityService.js";
import { MechanicOperationalEligibilityService } from "../../services/MechanicOperationalEligibilityService.js";
import { BookingValidator } from "../../validators/BookingValidator.js";

export class CreatePaymentOrderUseCase implements ICreatePaymentOrderUseCase {
    constructor(
        private readonly _bookingRepository: IBookingRepository,
        private readonly _paymentRepository: IPaymentRepository,
        private readonly _paymentGateway: IPaymentGateway,
        private readonly _eligibilityService: ScheduledBookingEligibilityService,
        private readonly _mechanicApplicationRepository?: IMechanicApplicationRepository
    ) {}

    async execute(
        userId: string,
        dto: CreatePaymentOrderDto
    ): Promise<CreatePaymentOrderResponseDto> {
        const bookingId = BookingValidator.validateNonEmptyString(
            dto.bookingId,
            "Booking ID"
        );

        const booking = await this._bookingRepository.findById(bookingId);
        if (!booking) {
            throw new NotfoundError("Booking not found", "BOOKING_NOT_FOUND");
        }

        if (booking.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to pay for this booking",
                "BOOKING_FORBIDDEN"
            );
        }

        if (booking.status === "confirmed") {
            throw new ConflictError(
                "Booking is already confirmed",
                "BOOKING_ALREADY_CONFIRMED"
            );
        }

        if (booking.status !== "pending_payment") {
            throw new ConflictError(
                `Payment cannot be initiated for booking in status: ${booking.status}`,
                "INVALID_BOOKING_STATUS"
            );
        }

        const now = new Date();
        if (booking.reservationExpiresAt && booking.reservationExpiresAt <= now) {
            await this._bookingRepository.updateStatus(
                bookingId,
                "expired",
                { expiredAt: now },
                ["pending_payment"]
            );
            throw new ConflictError(
                "Booking reservation has expired. Please create a new reservation.",
                "RESERVATION_EXPIRED"
            );
        }

        // Idempotency: return existing active order if already created for this booking
        const existingPayment =
            await this._paymentRepository.findLatestByBookingId(bookingId);
        if (
            existingPayment &&
            (existingPayment.status === "created" ||
                existingPayment.status === "pending")
        ) {
            return {
                bookingId,
                paymentId: existingPayment.id!,
                razorpayOrderId: existingPayment.razorpayOrderId,
                amount: existingPayment.amount,
                amountPaise: existingPayment.amountPaise,
                currency: existingPayment.currency,
                keyId: this._paymentGateway.getKeyId(),
                ...(booking.reservationExpiresAt !== undefined
                    ? { reservationExpiresAt: booking.reservationExpiresAt }
                    : {}),
            };
        }

        if (existingPayment && existingPayment.status === "paid") {
            throw new ConflictError(
                "Payment has already been completed for this booking",
                "PAYMENT_ALREADY_COMPLETED"
            );
        }

        const eligibility = await this._eligibilityService.assertEligible(
            userId,
            {
                excludeBookingId: bookingId,
                now,
            }
        );

        if (this._mechanicApplicationRepository) {
            const mechanicApp =
                await this._mechanicApplicationRepository.findByUserId(
                    booking.mechanicId
                );
            const opState =
                MechanicOperationalEligibilityService.evaluate(mechanicApp, now);
            if (!opState.eligibleForNewWork) {
                throw new ConflictError(
                    "The selected mechanic is no longer operationally eligible for new bookings. Please create a new booking with another mechanic.",
                    opState.reasonCode ?? "MECHANIC_OPERATIONALLY_RESTRICTED"
                );
            }
        }

        const amountInr = getBookingAmountInr();
        const amountPaise = Math.round(amountInr * 100);
        const currency = getBookingCurrency();

        const order = await this._paymentGateway.createOrder({
            amountPaise,
            currency,
            receipt: `bk_${bookingId.slice(-16)}`,
            notes: {
                bookingId,
                userId,
                mechanicId: booking.mechanicId,
            },
        });

        const idempotencyKey = `${bookingId}:${order.orderId}`;

        const payment = Payment.create({
            bookingId,
            userId,
            mechanicId: booking.mechanicId,
            amount: amountInr,
            amountPaise,
            currency,
            razorpayOrderId: order.orderId,
            status: "created",
            idempotencyKey,
            metadata: {
                receipt: order.receipt,
                eligibilityReason: eligibility.reason,
                isPremiumActive: String(eligibility.isPremiumActive),
                authorizedAt: now.toISOString(),
            },
        });

        const savedPayment = await this._paymentRepository.create(payment);
        await this._bookingRepository.attachPaymentId(bookingId, savedPayment.id!);

        return {
            bookingId,
            paymentId: savedPayment.id!,
            razorpayOrderId: savedPayment.razorpayOrderId,
            amount: savedPayment.amount,
            amountPaise: savedPayment.amountPaise,
            currency: savedPayment.currency,
            keyId: this._paymentGateway.getKeyId(),
            ...(booking.reservationExpiresAt !== undefined
                ? { reservationExpiresAt: booking.reservationExpiresAt }
                : {}),
        };
    }
}

