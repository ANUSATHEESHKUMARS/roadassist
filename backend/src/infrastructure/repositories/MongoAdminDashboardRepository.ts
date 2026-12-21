import { Types } from "mongoose";
import { SYSTEM_ADMIN_POOL_OWNER_KEY } from "../../application/constants/walletConfig.js";
import type {
    AdminCustomerStats,
    AdminDashboardRecentBookingRecord,
    AdminDashboardRecentComplaintRecord,
    AdminDashboardRecentEmergencyRecord,
    AdminDashboardRecentMechanicApplicationRecord,
    AdminEmergencyOverviewStats,
    AdminMechanicApplicationStats,
    AdminMechanicOperationalStats,
    AdminMonthlyEarningsLedgerSummary,
    AdminMonthlyServiceActivityCount,
    AdminPoolEarningsOverviewStats,
    AdminScheduledBookingOverviewStats,
    IAdminDashboardRepository,
} from "../../domain/repositories/admin/IAdminDashboardRepository.js";
import type { EmergencyRequestStatus } from "../../domain/User/entities/EmergencyRequest.js";
import type { MechanicApplicationStatus } from "../../domain/User/entities/MechanicApplication.js";
import type { BookingStatus } from "../../domain/User/Types/BookingTypes.js";
import { INDIA_TIME_ZONE } from "../../shared/utils/timezone.js";
import { BookingModel } from "../databases/models/BookingModel.js";
import { ComplaintModel } from "../databases/models/ComplaintModel.js";
import { EmergencyRequestModel } from "../databases/models/EmergencyRequestModel.js";
import { MechanicApplicationModel } from "../databases/models/MechanicApplicationModel.js";
import { MechanicAvailabilityModel } from "../databases/models/MechanicAvailabilityModel.js";
import { UserModel } from "../databases/models/UserModel.js";
import { WalletModel } from "../databases/models/WalletModel.js";
import { WalletTransactionModel } from "../databases/models/WalletTransactionModel.js";

const ACTIVE_EMERGENCY_STATUSES: EmergencyRequestStatus[] = [
    "pending",
    "searching",
    "assigned",
    "on_the_way",
    "arrived",
];

const BUSY_EMERGENCY_STATUSES: EmergencyRequestStatus[] = [
    "assigned",
    "on_the_way",
    "arrived",
];

const CONFIRMED_OR_COMPLETED_STATUSES: BookingStatus[] = [
    "confirmed",
    "in_progress",
    "completed",
];

function buildConfirmedOrCompletedBookingFilter() {
    return {
        bookingType: "scheduled" as const,
        $or: [
            { confirmedAt: { $exists: true, $ne: null } },
            { status: { $in: CONFIRMED_OR_COMPLETED_STATUSES } },
        ],
    };
}

export class MongoAdminDashboardRepository
    implements IAdminDashboardRepository
{
    async getCustomerStats(
        recentCutoffDate: Date
    ): Promise<AdminCustomerStats> {
        const cutoffObjectId = Types.ObjectId.createFromTime(
            Math.max(0, Math.floor(recentCutoffDate.getTime() / 1000))
        );

        const [
            totalCustomers,
            activeCustomers,
            blockedCustomers,
            recentCustomerSignupsLast30Days,
        ] = await Promise.all([
            UserModel.countDocuments({ roles: "user" }),
            UserModel.countDocuments({ roles: "user", status: "active" }),
            UserModel.countDocuments({ roles: "user", status: "blocked" }),
            UserModel.countDocuments({
                roles: "user",
                _id: { $gte: cutoffObjectId },
            }),
        ]);

        return {
            totalCustomers,
            activeCustomers,
            blockedCustomers,
            recentCustomerSignupsLast30Days,
        };
    }

    async getMechanicOperationalStats(
        now: Date,
        freshnessMinutes: number
    ): Promise<AdminMechanicOperationalStats> {
        const freshnessCutoff = new Date(
            now.getTime() - freshnessMinutes * 60 * 1000
        );

        const [
            approvedApps,
            onlineAvailabilityDocs,
            busyEmergencyMechanicIds,
            busyScheduledMechanicIds,
        ] = await Promise.all([
            MechanicApplicationModel.find({ status: "approved" })
                .select("userId operationalStatus suspendedUntil")
                .lean()
                .exec(),
            MechanicAvailabilityModel.find({ isAvailable: true })
                .select("mechanicId updatedAt")
                .lean()
                .exec(),
            EmergencyRequestModel.distinct("assignedMechanicId", {
                status: { $in: BUSY_EMERGENCY_STATUSES },
                assignedMechanicId: { $ne: null },
            }),
            BookingModel.distinct("mechanicId", {
                bookingType: "scheduled",
                status: "in_progress",
            }),
        ]);

        const busyMechanicIds = new Set<string>([
            ...busyEmergencyMechanicIds
                .filter(Boolean)
                .map((id) => id.toString()),
            ...busyScheduledMechanicIds
                .filter(Boolean)
                .map((id) => id.toString()),
        ]);

        const freshOnlineIds = new Set<string>();
        const staleOnlineIds = new Set<string>();
        for (const doc of onlineAvailabilityDocs) {
            const mechanicId = doc.mechanicId.toString();
            const isFresh =
                doc.updatedAt instanceof Date &&
                !Number.isNaN(doc.updatedAt.getTime()) &&
                doc.updatedAt.getTime() >= freshnessCutoff.getTime();
            if (isFresh) {
                freshOnlineIds.add(mechanicId);
            } else {
                staleOnlineIds.add(mechanicId);
            }
        }

        let onlineAvailable = 0;
        let offline = 0;
        let busy = 0;
        let suspended = 0;
        let permanentlyBanned = 0;
        let staleOnlineIgnoredCount = 0;

        for (const app of approvedApps) {
            const mechanicId = app.userId.toString();
            const storedStatus = app.operationalStatus ?? "active";

            if (storedStatus === "banned") {
                permanentlyBanned += 1;
                continue;
            }

            if (storedStatus === "suspended") {
                const until = app.suspendedUntil;
                const stillSuspended =
                    !(until instanceof Date) ||
                    Number.isNaN(until.getTime()) ||
                    until.getTime() > now.getTime();
                if (stillSuspended) {
                    suspended += 1;
                    continue;
                }
            }

            if (busyMechanicIds.has(mechanicId)) {
                busy += 1;
                continue;
            }

            if (freshOnlineIds.has(mechanicId)) {
                onlineAvailable += 1;
                continue;
            }

            offline += 1;
            if (staleOnlineIds.has(mechanicId)) {
                staleOnlineIgnoredCount += 1;
            }
        }

        return {
            approvedMechanics: approvedApps.length,
            onlineAvailable,
            offline,
            busy,
            suspended,
            permanentlyBanned,
            staleOnlineIgnoredCount,
        };
    }

    async getMechanicApplicationStats(): Promise<AdminMechanicApplicationStats> {
        const rows = await MechanicApplicationModel.aggregate<{
            _id: MechanicApplicationStatus;
            count: number;
        }>([
            { $match: { status: { $ne: "incomplete" } } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]).exec();

        const counts: Record<
            Exclude<MechanicApplicationStatus, "incomplete">,
            number
        > = {
            pending: 0,
            under_review: 0,
            changes_requested: 0,
            approved: 0,
            rejected: 0,
        };

        for (const row of rows) {
            if (row._id in counts) {
                counts[row._id as Exclude<MechanicApplicationStatus, "incomplete">] =
                    row.count;
            }
        }

        return {
            pending: counts.pending,
            underReview: counts.under_review,
            changesRequested: counts.changes_requested,
            approved: counts.approved,
            rejected: counts.rejected,
            totalSubmitted:
                counts.pending +
                counts.under_review +
                counts.changes_requested +
                counts.approved +
                counts.rejected,
        };
    }

    async getEmergencyOverviewStats(
        unassignedBefore: Date
    ): Promise<AdminEmergencyOverviewStats> {
        const [rows, unassignedAttentionCount] = await Promise.all([
            EmergencyRequestModel.aggregate<{
                _id: EmergencyRequestStatus;
                count: number;
            }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]).exec(),
            EmergencyRequestModel.countDocuments({
                status: { $in: ["pending", "searching"] },
                assignedMechanicId: null,
                createdAt: { $lte: unassignedBefore },
            }),
        ]);

        const breakdown: Record<EmergencyRequestStatus, number> = {
            pending: 0,
            searching: 0,
            assigned: 0,
            on_the_way: 0,
            arrived: 0,
            completed: 0,
            cancelled: 0,
        };

        for (const row of rows) {
            if (row._id in breakdown) {
                breakdown[row._id] = row.count;
            }
        }

        const total = Object.values(breakdown).reduce((sum, n) => sum + n, 0);
        const active = ACTIVE_EMERGENCY_STATUSES.reduce(
            (sum, status) => sum + breakdown[status],
            0
        );

        return {
            total,
            searching: breakdown.searching,
            pending: breakdown.pending,
            assigned: breakdown.assigned,
            onTheWay: breakdown.on_the_way,
            arrived: breakdown.arrived,
            completed: breakdown.completed,
            cancelled: breakdown.cancelled,
            active,
            unassignedAttentionCount,
            statusBreakdown: breakdown,
        };
    }

    async getScheduledBookingOverviewStats(
        todayStartIst: Date,
        tomorrowStartIst: Date
    ): Promise<AdminScheduledBookingOverviewStats> {
        const [
            rows,
            todayConfirmed,
            upcomingConfirmed,
            overdueAttentionCount,
        ] = await Promise.all([
            BookingModel.aggregate<{ _id: BookingStatus; count: number }>([
                { $match: { bookingType: "scheduled" } },
                { $group: { _id: "$status", count: { $sum: 1 } } },
            ]).exec(),
            BookingModel.countDocuments({
                bookingType: "scheduled",
                status: "confirmed",
                scheduledDate: { $gte: todayStartIst, $lt: tomorrowStartIst },
            }),
            BookingModel.countDocuments({
                bookingType: "scheduled",
                status: "confirmed",
                scheduledDate: { $gte: tomorrowStartIst },
            }),
            BookingModel.countDocuments({
                bookingType: "scheduled",
                status: { $in: ["confirmed", "in_progress"] },
                scheduledDate: { $lt: todayStartIst },
            }),
        ]);

        const breakdown: Partial<Record<BookingStatus, number>> = {};
        for (const row of rows) {
            breakdown[row._id] = row.count;
        }

        return {
            todayConfirmed,
            upcomingConfirmed,
            inProgress: breakdown.in_progress ?? 0,
            completed: breakdown.completed ?? 0,
            cancelled: breakdown.cancelled ?? 0,
            overdueAttentionCount,
            statusBreakdown: breakdown,
        };
    }

    async getMonthlyServiceActivity(
        startDate: Date,
        endExclusiveDate: Date
    ): Promise<AdminMonthlyServiceActivityCount[]> {
        const [scheduledRows, emergencyRows] = await Promise.all([
            BookingModel.aggregate<{ _id: string; count: number }>([
                {
                    $match: {
                        ...buildConfirmedOrCompletedBookingFilter(),
                        createdAt: { $gte: startDate, $lt: endExclusiveDate },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m",
                                date: "$createdAt",
                                timezone: INDIA_TIME_ZONE,
                            },
                        },
                        count: { $sum: 1 },
                    },
                },
            ]).exec(),
            EmergencyRequestModel.aggregate<{ _id: string; count: number }>([
                {
                    $match: {
                        createdAt: { $gte: startDate, $lt: endExclusiveDate },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m",
                                date: "$createdAt",
                                timezone: INDIA_TIME_ZONE,
                            },
                        },
                        count: { $sum: 1 },
                    },
                },
            ]).exec(),
        ]);

        const byMonth = new Map<
            string,
            { scheduledBookings: number; emergencyRequests: number }
        >();

        for (const row of scheduledRows) {
            const existing = byMonth.get(row._id) ?? {
                scheduledBookings: 0,
                emergencyRequests: 0,
            };
            existing.scheduledBookings += row.count;
            byMonth.set(row._id, existing);
        }

        for (const row of emergencyRows) {
            const existing = byMonth.get(row._id) ?? {
                scheduledBookings: 0,
                emergencyRequests: 0,
            };
            existing.emergencyRequests += row.count;
            byMonth.set(row._id, existing);
        }

        return Array.from(byMonth.entries()).map(([monthKey, counts]) => ({
            monthKey,
            scheduledBookings: counts.scheduledBookings,
            emergencyRequests: counts.emergencyRequests,
        }));
    }

    async getAdminCommissionOverview(
        startDate: Date,
        endExclusiveDate: Date,
        currentMonthKey: string
    ): Promise<AdminPoolEarningsOverviewStats> {
        const wallet = await WalletModel.findOne({
            ownerType: "system",
            ownerRole: "admin",
            ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
        })
            .select(
                "ownerKey currency availableBalancePaise pendingBalancePaise"
            )
            .lean()
            .exec();

        if (!wallet) {
            return {
                walletExists: false,
                ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                currency: "INR",
                availableBalancePaise: 0,
                pendingBalancePaise: 0,
                totalServiceEarningsPaise: 0,
                currentMonthEarningsPaise: 0,
                monthlyHistory: [],
            };
        }

        const ledgerFilter = {
            walletId: wallet._id,
            status: "posted",
            balanceBucket: "available",
            type: {
                $in: [
                    "BOOKING_EARNING_RELEASED",
                    "EMERGENCY_EARNING_RELEASED",
                    "REVERSAL_ADJUSTMENT",
                    "REFUND_ADJUSTMENT",
                ],
            },
        };

        const signedAmountExpr = {
            $cond: [
                { $eq: ["$direction", "credit"] },
                "$amountPaise",
                { $multiply: ["$amountPaise", -1] },
            ],
        };

        const isEmergencyExpr = {
            $or: [
                { $eq: ["$type", "EMERGENCY_EARNING_RELEASED"] },
                {
                    $eq: [
                        "$referenceType",
                        "emergency_payment_allocation",
                    ],
                },
                { $ne: [{ $ifNull: ["$emergencyRequestId", null] }, null] },
            ],
        };

        const [lifetimeRows, monthlyRows] = await Promise.all([
            WalletTransactionModel.aggregate<{
                totalServiceEarningsPaise: number;
            }>([
                { $match: ledgerFilter },
                {
                    $group: {
                        _id: null,
                        totalServiceEarningsPaise: { $sum: signedAmountExpr },
                    },
                },
            ]).exec(),
            WalletTransactionModel.aggregate<{
                _id: string;
                scheduledCommissionPaise: number;
                emergencyCommissionPaise: number;
            }>([
                {
                    $match: {
                        ...ledgerFilter,
                        createdAt: { $gte: startDate, $lt: endExclusiveDate },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m",
                                date: "$createdAt",
                                timezone: INDIA_TIME_ZONE,
                            },
                        },
                        scheduledCommissionPaise: {
                            $sum: {
                                $cond: [
                                    { $not: [isEmergencyExpr] },
                                    signedAmountExpr,
                                    0,
                                ],
                            },
                        },
                        emergencyCommissionPaise: {
                            $sum: {
                                $cond: [isEmergencyExpr, signedAmountExpr, 0],
                            },
                        },
                    },
                },
            ]).exec(),
        ]);

        const monthlyHistory: AdminMonthlyEarningsLedgerSummary[] =
            monthlyRows.map((row) => {
                const scheduled = Math.max(0, row.scheduledCommissionPaise);
                const emergency = Math.max(0, row.emergencyCommissionPaise);
                return {
                    monthKey: row._id,
                    scheduledCommissionPaise: scheduled,
                    emergencyCommissionPaise: emergency,
                    totalCommissionPaise: scheduled + emergency,
                };
            });

        const currentMonthEntry = monthlyHistory.find(
            (m) => m.monthKey === currentMonthKey
        );

        return {
            walletExists: true,
            ownerKey: wallet.ownerKey,
            currency: wallet.currency,
            availableBalancePaise: wallet.availableBalancePaise,
            pendingBalancePaise: wallet.pendingBalancePaise,
            totalServiceEarningsPaise: Math.max(
                0,
                lifetimeRows[0]?.totalServiceEarningsPaise ?? 0
            ),
            currentMonthEarningsPaise:
                currentMonthEntry?.totalCommissionPaise ?? 0,
            monthlyHistory,
        };
    }

    async getRecentOperationalRecords(limitPerSource: number): Promise<{
        applications: AdminDashboardRecentMechanicApplicationRecord[];
        emergencies: AdminDashboardRecentEmergencyRecord[];
        bookings: AdminDashboardRecentBookingRecord[];
        complaints: AdminDashboardRecentComplaintRecord[];
    }> {
        const safeLimit = Math.max(1, Math.min(20, Math.floor(limitPerSource)));

        const [appDocs, emergencyDocs, bookingDocs, complaintDocs] =
            await Promise.all([
                MechanicApplicationModel.find({
                    status: { $ne: "incomplete" },
                })
                    .select("userId workshopName status submittedAt updatedAt createdAt")
                    .sort({ updatedAt: -1 })
                    .limit(safeLimit)
                    .lean()
                    .exec(),
                EmergencyRequestModel.find()
                    .select(
                        "userId assignedMechanicId issueTitle emergencyIssueCategory status createdAt updatedAt"
                    )
                    .sort({ createdAt: -1 })
                    .limit(safeLimit)
                    .lean()
                    .exec(),
                BookingModel.find(buildConfirmedOrCompletedBookingFilter())
                    .select(
                        "userId mechanicId serviceType scheduledDateDayKey slot status confirmedAt completedAt createdAt"
                    )
                    .sort({ createdAt: -1 })
                    .limit(safeLimit)
                    .lean()
                    .exec(),
                ComplaintModel.find()
                    .select(
                        "complaintRef customerId mechanicId serviceType status createdAt"
                    )
                    .sort({ createdAt: -1 })
                    .limit(safeLimit)
                    .lean()
                    .exec(),
            ]);

        return {
            applications: appDocs.map((doc) => {
                const occurredAt =
                    doc.submittedAt ?? doc.updatedAt ?? doc.createdAt;
                return {
                    applicationId: doc._id.toString(),
                    userId: doc.userId.toString(),
                    ...(doc.workshopName !== undefined
                        ? { workshopName: doc.workshopName }
                        : {}),
                    status: doc.status,
                    occurredAt:
                        occurredAt instanceof Date ? occurredAt : new Date(),
                };
            }),
            emergencies: emergencyDocs.map((doc) => ({
                requestId: doc._id.toString(),
                customerId: doc.userId.toString(),
                mechanicId: doc.assignedMechanicId
                    ? doc.assignedMechanicId.toString()
                    : null,
                issueTitle: doc.issueTitle,
                issueCategory: doc.emergencyIssueCategory,
                status: doc.status,
                occurredAt: doc.createdAt,
            })),
            bookings: bookingDocs.map((doc) => ({
                bookingId: doc._id.toString(),
                customerId: doc.userId.toString(),
                mechanicId: doc.mechanicId.toString(),
                serviceType: doc.serviceType,
                ...(doc.scheduledDateDayKey !== undefined
                    ? { scheduledDateDayKey: doc.scheduledDateDayKey }
                    : {}),
                slot: doc.slot,
                status: doc.status,
                occurredAt:
                    doc.completedAt ?? doc.confirmedAt ?? doc.createdAt,
            })),
            complaints: complaintDocs.map((doc) => ({
                complaintId: doc._id.toString(),
                complaintRef: doc.complaintRef,
                customerId: doc.customerId.toString(),
                mechanicId: doc.mechanicId.toString(),
                serviceType: doc.serviceType,
                status: doc.status,
                occurredAt: doc.createdAt,
            })),
        };
    }
}
