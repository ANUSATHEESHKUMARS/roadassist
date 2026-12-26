import { Types } from "mongoose";
import { inrToPaise } from "../../application/constants/walletConfig.js";
import type {
    IMechanicDashboardRepository,
    MechanicReleasedRevenueSummary,
    MechanicRevenueBucketRecord,
    MechanicRevenueQueryCriteria,
    MechanicSlotDistributionSummary,
} from "../../domain/repositories/mechanic/IMechanicDashboardRepository.js";
import type { BookingSlot } from "../../domain/User/Types/BookingTypes.js";
import { BookingModel } from "../databases/models/BookingModel.js";
import { EmergencyRequestModel } from "../databases/models/EmergencyRequestModel.js";
import { PaymentAllocationModel } from "../databases/models/PaymentAllocationModel.js";
import { WalletTransactionModel } from "../databases/models/WalletTransactionModel.js";
import { getIndiaDayRange, INDIA_TIME_ZONE } from "../../shared/utils/timezone.js";

export class MongoMechanicDashboardRepository
    implements IMechanicDashboardRepository
{
    async getUpcomingSlotDistribution(
        mechanicId: string,
        now: Date = new Date()
    ): Promise<MechanicSlotDistributionSummary> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return {
                morning: 0,
                afternoon: 0,
                fullDay: 0,
            };
        }

        const { startOfDay: todayStart } = getIndiaDayRange(now);

        const rows = await BookingModel.aggregate<{
            _id: BookingSlot;
            count: number;
        }>([
            {
                $match: {
                    mechanicId: new Types.ObjectId(mechanicId),
                    bookingType: "scheduled",
                    status: "confirmed",
                    scheduledDate: { $gte: todayStart },
                },
            },
            {
                $group: {
                    _id: "$slot",
                    count: { $sum: 1 },
                },
            },
        ]).exec();

        const summary: MechanicSlotDistributionSummary = {
            morning: 0,
            afternoon: 0,
            fullDay: 0,
        };

        for (const row of rows) {
            if (row._id === "morning") {
                summary.morning = row.count;
            } else if (row._id === "afternoon") {
                summary.afternoon = row.count;
            } else if (row._id === "full_day") {
                summary.fullDay = row.count;
            }
        }

        return summary;
    }

    async getCompletedEmergencyCount(mechanicId: string): Promise<number> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return 0;
        }

        return EmergencyRequestModel.countDocuments({
            assignedMechanicId: new Types.ObjectId(mechanicId),
            status: "completed",
        }).exec();
    }

    async getBookingMechanicSharesPaise(
        bookingIds: string[]
    ): Promise<ReadonlyMap<string, number>> {
        const validObjectIds = bookingIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        if (validObjectIds.length === 0) {
            return new Map<string, number>();
        }

        const allocations = await PaymentAllocationModel.find({
            bookingId: { $in: validObjectIds },
            status: "allocated",
        })
            .select("bookingId mechanicShare")
            .lean()
            .exec();

        const result = new Map<string, number>();
        for (const allocation of allocations) {
            if (
                typeof allocation.mechanicShare === "number" &&
                Number.isFinite(allocation.mechanicShare) &&
                allocation.mechanicShare >= 0
            ) {
                result.set(
                    allocation.bookingId.toString(),
                    inrToPaise(allocation.mechanicShare)
                );
            }
        }

        return result;
    }

    async getReleasedRevenueSummary(
        criteria: MechanicRevenueQueryCriteria
    ): Promise<MechanicReleasedRevenueSummary> {
        if (!Types.ObjectId.isValid(criteria.walletId)) {
            return {
                totalReleasedEarningsPaise: 0,
                currentMonthEarningsPaise: 0,
                buckets: [],
            };
        }

        const walletObjectId = new Types.ObjectId(criteria.walletId);

        const baseMatch = {
            walletId: walletObjectId,
            status: "posted",
            balanceBucket: "available",
            type: {
                $in: [
                    "BOOKING_EARNING_RELEASED",
                    "EMERGENCY_EARNING_RELEASED",
                    "REFUND_ADJUSTMENT",
                    "REVERSAL_ADJUSTMENT",
                ],
            },
            $or: [
                {
                    type: {
                        $in: [
                            "BOOKING_EARNING_RELEASED",
                            "EMERGENCY_EARNING_RELEASED",
                        ],
                    },
                },
                {
                    type: { $in: ["REFUND_ADJUSTMENT", "REVERSAL_ADJUSTMENT"] },
                    $or: [
                        {
                            referenceType: {
                                $in: [
                                    "payment_allocation",
                                    "booking",
                                    "emergency_payment_allocation",
                                ],
                            },
                        },
                        { bookingId: { $ne: null } },
                        { allocationId: { $ne: null } },
                        { paymentId: { $ne: null } },
                        { emergencyRequestId: { $ne: null } },
                        { emergencyAllocationId: { $ne: null } },
                        { emergencyPaymentId: { $ne: null } },
                        {
                            "metadata.domain": {
                                $in: ["emergency", "scheduled", "booking"],
                            },
                        },
                    ],
                },
            ],
        };

        const signedAmountExpr = {
            $cond: [
                { $eq: ["$direction", "credit"] },
                "$amountPaise",
                { $multiply: ["$amountPaise", -1] },
            ],
        };

        const isEmergencyAttributionExpr = {
            $or: [
                { $eq: ["$type", "EMERGENCY_EARNING_RELEASED"] },
                { $eq: ["$referenceType", "emergency_payment_allocation"] },
                { $ne: [{ $ifNull: ["$emergencyRequestId", null] }, null] },
                { $ne: [{ $ifNull: ["$emergencyAllocationId", null] }, null] },
                { $ne: [{ $ifNull: ["$emergencyPaymentId", null] }, null] },
                { $eq: [{ $ifNull: ["$metadata.domain", ""] }, "emergency"] },
            ],
        };

        const isScheduledAttributionExpr = {
            $and: [
                { $not: [isEmergencyAttributionExpr] },
                {
                    $or: [
                        { $eq: ["$type", "BOOKING_EARNING_RELEASED"] },
                        { $eq: ["$referenceType", "payment_allocation"] },
                        { $eq: ["$referenceType", "booking"] },
                        { $ne: [{ $ifNull: ["$bookingId", null] }, null] },
                        { $ne: [{ $ifNull: ["$allocationId", null] }, null] },
                        { $ne: [{ $ifNull: ["$paymentId", null] }, null] },
                        {
                            $in: [
                                { $ifNull: ["$metadata.domain", ""] },
                                ["scheduled", "booking"],
                            ],
                        },
                    ],
                },
            ],
        };

        const dateFormat =
            criteria.granularity === "day" ? "%Y-%m-%d" : "%Y-%m";

        const [lifetimeRows, currentMonthRows, bucketRows] = await Promise.all([
            WalletTransactionModel.aggregate<{ totalPaise: number }>([
                { $match: baseMatch },
                {
                    $group: {
                        _id: null,
                        totalPaise: { $sum: signedAmountExpr },
                    },
                },
            ]).exec(),
            WalletTransactionModel.aggregate<{ totalPaise: number }>([
                {
                    $match: {
                        ...baseMatch,
                        createdAt: {
                            $gte: criteria.currentMonthStartDate,
                            $lt: criteria.currentMonthEndExclusiveDate,
                        },
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalPaise: { $sum: signedAmountExpr },
                    },
                },
            ]).exec(),
            WalletTransactionModel.aggregate<{
                _id: string;
                scheduledEarningsPaise: number;
                emergencyEarningsPaise: number;
            }>([
                {
                    $match: {
                        ...baseMatch,
                        createdAt: {
                            $gte: criteria.startDate,
                            $lt: criteria.endExclusiveDate,
                        },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: dateFormat,
                                date: "$createdAt",
                                timezone: INDIA_TIME_ZONE,
                            },
                        },
                        scheduledEarningsPaise: {
                            $sum: {
                                $cond: [
                                    isScheduledAttributionExpr,
                                    signedAmountExpr,
                                    0,
                                ],
                            },
                        },
                        emergencyEarningsPaise: {
                            $sum: {
                                $cond: [
                                    isEmergencyAttributionExpr,
                                    signedAmountExpr,
                                    0,
                                ],
                            },
                        },
                    },
                },
                { $sort: { _id: 1 } },
            ]).exec(),
        ]);

        const buckets: MechanicRevenueBucketRecord[] = bucketRows.map(
            (row) => ({
                bucketKey: row._id,
                scheduledEarningsPaise: Math.max(0, row.scheduledEarningsPaise),
                emergencyEarningsPaise: Math.max(0, row.emergencyEarningsPaise),
            })
        );

        return {
            totalReleasedEarningsPaise: Math.max(
                0,
                lifetimeRows[0]?.totalPaise ?? 0
            ),
            currentMonthEarningsPaise: Math.max(
                0,
                currentMonthRows[0]?.totalPaise ?? 0
            ),
            buckets,
        };
    }
}
