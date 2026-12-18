import { Types } from "mongoose";
import { PaymentMapper } from "../../application/mappers/PaymentMapper.js";
import {
    CustomerScheduledExpenseSummary,
    IPaymentAllocationSettlementRepository,
    IPaymentRepository,
    IUserPaymentDashboardRepository,
} from "../../domain/repositories/IPaymentRepository.js";
import { Payment, PaymentProps } from "../../domain/User/entities/Payment.js";
import { PaymentAllocation } from "../../domain/User/entities/PaymentAllocation.js";
import {
    AllocationSettlementStatus,
    PaymentStatus,
} from "../../domain/User/Types/BookingTypes.js";
import { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { PaymentAllocationModel } from "../databases/models/PaymentAllocationModel.js";
import { PaymentModel } from "../databases/models/PaymentModel.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";

export class PaymentRepository
    implements
        IPaymentRepository,
        IPaymentAllocationSettlementRepository,
        IUserPaymentDashboardRepository
{
    private getSession(transaction?: ITransactionContext) {
        return transaction instanceof MongoTransactionContext
            ? transaction.session
            : undefined;
    }

    async create(
        payment: Payment,
        transaction?: ITransactionContext
    ): Promise<Payment> {
        const data = PaymentMapper.toPersistence(payment);
        const session = this.getSession(transaction);

        if (session) {
            const [created] = await PaymentModel.create([data], { session });
            if (!created) {
                throw new Error("Failed to create payment");
            }
            return PaymentMapper.toDomain(created);
        }

        const created = await PaymentModel.create(data);
        return PaymentMapper.toDomain(created);
    }

    async findById(
        paymentId: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        if (!Types.ObjectId.isValid(paymentId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = PaymentModel.findById(paymentId);
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async findByBookingId(
        bookingId: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        if (!Types.ObjectId.isValid(bookingId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = PaymentModel.findOne({ bookingId: new Types.ObjectId(bookingId) });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async findLatestByBookingId(
        bookingId: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        if (!Types.ObjectId.isValid(bookingId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = PaymentModel.findOne({ bookingId: new Types.ObjectId(bookingId) })
            .sort({ createdAt: -1 });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async findLatestByBookingIds(
        bookingIds: string[]
    ): Promise<Map<string, Payment>> {
        const result = new Map<string, Payment>();
        const validIds = bookingIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        if (validIds.length === 0) {
            return result;
        }

        const docs = await PaymentModel.find({
            bookingId: { $in: validIds },
        })
            .sort({ createdAt: -1 })
            .exec();

        for (const doc of docs) {
            const key = doc.bookingId.toString();
            if (!result.has(key)) {
                result.set(key, PaymentMapper.toDomain(doc));
            }
        }

        return result;
    }

    async findByRazorpayOrderId(
        orderId: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        const session = this.getSession(transaction);
        const query = PaymentModel.findOne({ razorpayOrderId: orderId });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async findByRazorpayPaymentId(
        razorpayPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        const session = this.getSession(transaction);
        const query = PaymentModel.findOne({ razorpayPaymentId });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async findByIdempotencyKey(
        idempotencyKey: string,
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        const session = this.getSession(transaction);
        const query = PaymentModel.findOne({ idempotencyKey });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.toDomain(doc) : null;
    }

    async updateStatus(
        paymentId: string,
        status: PaymentStatus,
        fields?: Partial<PaymentProps>,
        expectedCurrentStatuses?: PaymentStatus[],
        transaction?: ITransactionContext
    ): Promise<Payment | null> {
        if (!Types.ObjectId.isValid(paymentId)) {
            return null;
        }

        const filter: Record<string, unknown> = {
            _id: new Types.ObjectId(paymentId),
        };
        if (expectedCurrentStatuses && expectedCurrentStatuses.length > 0) {
            filter.status = { $in: expectedCurrentStatuses };
        }

        const updateFields: Record<string, unknown> = {
            status,
            ...(fields?.razorpayPaymentId !== undefined
                ? { razorpayPaymentId: fields.razorpayPaymentId }
                : {}),
            ...(fields?.razorpaySignature !== undefined
                ? { razorpaySignature: fields.razorpaySignature }
                : {}),
            ...(fields?.failureReason !== undefined
                ? { failureReason: fields.failureReason }
                : {}),
            ...(fields?.refundId !== undefined ? { refundId: fields.refundId } : {}),
            ...(fields?.paidAt !== undefined ? { paidAt: fields.paidAt } : {}),
            ...(fields?.refundedAt !== undefined
                ? { refundedAt: fields.refundedAt }
                : {}),
        };

        const session = this.getSession(transaction);
        const updated = await PaymentModel.findOneAndUpdate(
            filter,
            { $set: updateFields },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return updated ? PaymentMapper.toDomain(updated) : null;
    }

    async createAllocation(
        allocation: PaymentAllocation,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation> {
        const data = PaymentMapper.allocationToPersistence(allocation);
        const session = this.getSession(transaction);

        if (session) {
            const [created] = await PaymentAllocationModel.create([data], {
                session,
            });
            if (!created) {
                throw new Error("Failed to create payment allocation");
            }
            return PaymentMapper.allocationToDomain(created);
        }

        const created = await PaymentAllocationModel.create(data);
        return PaymentMapper.allocationToDomain(created);
    }

    async findAllocationByBookingId(
        bookingId: string,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null> {
        if (!Types.ObjectId.isValid(bookingId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = PaymentAllocationModel.findOne({
            bookingId: new Types.ObjectId(bookingId),
        });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.allocationToDomain(doc) : null;
    }

    async findAllocationByPaymentId(
        paymentId: string,
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null> {
        if (!Types.ObjectId.isValid(paymentId)) {
            return null;
        }
        const session = this.getSession(transaction);
        const query = PaymentAllocationModel.findOne({
            paymentId: new Types.ObjectId(paymentId),
        });
        if (session) query.session(session);
        const doc = await query.exec();
        return doc ? PaymentMapper.allocationToDomain(doc) : null;
    }

    async updateAllocationSettlementStatus(
        allocationId: string,
        settlementStatus: AllocationSettlementStatus,
        fields?: {
            settledAt?: Date;
        },
        expectedCurrentSettlementStatuses?: AllocationSettlementStatus[],
        transaction?: ITransactionContext
    ): Promise<PaymentAllocation | null> {
        if (!Types.ObjectId.isValid(allocationId)) {
            return null;
        }

        const filter: Record<string, unknown> = {
            _id: new Types.ObjectId(allocationId),
        };
        if (
            expectedCurrentSettlementStatuses &&
            expectedCurrentSettlementStatuses.length > 0
        ) {
            filter.settlementStatus = {
                $in: expectedCurrentSettlementStatuses,
            };
        }

        const updateFields: Record<string, unknown> = {
            settlementStatus,
            ...(fields?.settledAt !== undefined
                ? { settledAt: fields.settledAt }
                : {}),
        };

        const session = this.getSession(transaction);
        const updated = await PaymentAllocationModel.findOneAndUpdate(
            filter,
            { $set: updateFields },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return updated ? PaymentMapper.allocationToDomain(updated) : null;
    }

    async getCustomerExpenseSummary(
        userId: string,
        startDate: Date,
        endExclusiveDate: Date,
        timezone: string = "Asia/Kolkata"
    ): Promise<CustomerScheduledExpenseSummary> {
        if (!Types.ObjectId.isValid(userId)) {
            return {
                settledTotalPaise: 0,
                monthlyTotals: [],
                pendingRefundCount: 0,
                pendingRefundPaise: 0,
            };
        }

        const userObjectId = new Types.ObjectId(userId);
        const [totalAgg, monthlyAgg, pendingRefundAgg] = await Promise.all([
            PaymentModel.aggregate<{ totalPaise: number }>([
                {
                    $match: {
                        userId: userObjectId,
                        status: "paid",
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalPaise: { $sum: "$amountPaise" },
                    },
                },
            ]).exec(),
            PaymentModel.aggregate<{ _id: string; totalPaise: number }>([
                {
                    $match: {
                        userId: userObjectId,
                        status: "paid",
                        paidAt: { $gte: startDate, $lt: endExclusiveDate },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m",
                                date: "$paidAt",
                                timezone,
                            },
                        },
                        totalPaise: { $sum: "$amountPaise" },
                    },
                },
            ]).exec(),
            PaymentModel.aggregate<{ count: number; totalPaise: number }>([
                {
                    $match: {
                        userId: userObjectId,
                        status: { $in: ["refund_requested", "refund_pending"] },
                    },
                },
                {
                    $group: {
                        _id: null,
                        count: { $sum: 1 },
                        totalPaise: { $sum: "$amountPaise" },
                    },
                },
            ]).exec(),
        ]);

        return {
            settledTotalPaise: Math.trunc(totalAgg[0]?.totalPaise ?? 0),
            monthlyTotals: monthlyAgg
                .filter((row) => typeof row._id === "string" && row._id.length === 7)
                .map((row) => ({
                    monthKey: row._id,
                    totalPaise: Math.trunc(row.totalPaise ?? 0),
                })),
            pendingRefundCount: Math.trunc(pendingRefundAgg[0]?.count ?? 0),
            pendingRefundPaise: Math.trunc(pendingRefundAgg[0]?.totalPaise ?? 0),
        };
    }

    async findRecentCustomerActivity(
        userId: string,
        limit: number
    ): Promise<Payment[]> {
        if (!Types.ObjectId.isValid(userId)) {
            return [];
        }

        const safeLimit = Math.max(1, Math.min(20, Math.trunc(limit)));
        const userObjectId = new Types.ObjectId(userId);
        const [paidDocs, refundedDocs] = await Promise.all([
            PaymentModel.find({
                userId: userObjectId,
                paidAt: { $exists: true, $ne: null },
                status: {
                    $in: ["paid", "refund_requested", "refund_pending", "refunded"],
                },
            })
                .sort({ paidAt: -1, _id: -1 })
                .limit(safeLimit)
                .exec(),
            PaymentModel.find({
                userId: userObjectId,
                status: "refunded",
                refundedAt: { $exists: true, $ne: null },
            })
                .sort({ refundedAt: -1, _id: -1 })
                .limit(safeLimit)
                .exec(),
        ]);

        const seenIds = new Set<string>();
        const combined = [...paidDocs, ...refundedDocs].filter((doc) => {
            const id = doc._id.toString();
            if (seenIds.has(id)) {
                return false;
            }
            seenIds.add(id);
            return true;
        });

        return combined.map((doc) => PaymentMapper.toDomain(doc));
    }
}
