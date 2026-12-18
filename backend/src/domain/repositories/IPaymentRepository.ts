import { Payment, PaymentProps } from "../User/entities/Payment.js";
import { PaymentAllocation } from "../User/entities/PaymentAllocation.js";
import {
    AllocationSettlementStatus,
    PaymentStatus,
} from "../User/Types/BookingTypes.js";
import { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";

export interface CustomerMonthlyExpenseBucket {
    monthKey: string;
    totalPaise: number;
}

export interface CustomerScheduledExpenseSummary {
    settledTotalPaise: number;
    monthlyTotals: CustomerMonthlyExpenseBucket[];
    pendingRefundCount: number;
    pendingRefundPaise: number;
}

export interface IPaymentRepository {
    create(payment: Payment, transaction?: ITransactionContext): Promise<Payment>;

    findById(paymentId: string, transaction?: ITransactionContext): Promise<Payment | null>;

    findByBookingId(bookingId: string, transaction?: ITransactionContext): Promise<Payment | null>;

    findLatestByBookingId(bookingId: string, transaction?: ITransactionContext): Promise<Payment | null>;

    findLatestByBookingIds(bookingIds: string[]): Promise<Map<string, Payment>>;

    findByRazorpayOrderId(orderId: string, transaction?: ITransactionContext): Promise<Payment | null>;

    findByRazorpayPaymentId(razorpayPaymentId: string, transaction?: ITransactionContext): Promise<Payment | null>;

    findByIdempotencyKey(idempotencyKey: string, transaction?: ITransactionContext): Promise<Payment | null>;

    updateStatus(
        paymentId: string,
        status: PaymentStatus,
        fields?: Partial<PaymentProps>,
        expectedCurrentStatuses?: PaymentStatus[],
        transaction?: ITransactionContext
    ): Promise<Payment | null>;

    createAllocation(
        allocation: PaymentAllocation,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation>;

    findAllocationByBookingId(
        bookingId: string,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null>;

    findAllocationByPaymentId(
        paymentId: string,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null>;
}

export interface IUserPaymentDashboardRepository {
    getCustomerExpenseSummary(
        userId: string,
        startDate: Date,
        endExclusiveDate: Date,
        timezone?: string
    ): Promise<CustomerScheduledExpenseSummary>;

    findRecentCustomerActivity(userId: string, limit: number): Promise<Payment[]>;
}

/**
 * Segregated repository contract for updating PaymentAllocation settlement
 * lifecycle independently of existing payment order/capture operations (ISP).
 */
export interface IPaymentAllocationSettlementRepository {
    updateAllocationSettlementStatus(
        allocationId: string,
        settlementStatus: AllocationSettlementStatus,
        fields?: {
            settledAt?: Date;
        },
        expectedCurrentSettlementStatuses?: AllocationSettlementStatus[],
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null>;
}

