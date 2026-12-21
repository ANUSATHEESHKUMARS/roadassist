import { EMERGENCY_ADMIN_COMMISSION_PERCENT } from "../../services/EmergencyPaymentAllocationCalculator.js";
import {
    DEFAULT_EMERGENCY_UNASSIGNED_ATTENTION_MINUTES,
    getEmergencyLocationFreshnessMinutes,
    getEmergencyUnassignedAttentionMinutes,
} from "../../constants/emergencyConfig.js";
import type {
    AdminComplaintOverviewDto,
    AdminDashboardResponseDto,
    AdminEarningsPointDto,
    AdminRecentActivityDto,
    AdminServiceActivityPointDto,
    AdminAttentionItemDto,
} from "../../dtos/admin/AdminDashboardDto.js";
import type { IGetAdminDashboardUseCase } from "../../interfaces/admin/IGetAdminDashboardUseCase.js";
import type { IGetMyAdminSubscriptionUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.js";
import type { IAdminDashboardRepository } from "../../../domain/repositories/admin/IAdminDashboardRepository.js";
import type { IComplaintRepository } from "../../../domain/repositories/IComplaintRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import {
    getIndiaDateParts,
    getIndiaTodayDateKey,
    parseIndiaDateKeyToDate,
} from "../../../shared/utils/timezone.js";

const SIX_MONTH_WINDOW = 6;
const RECENT_ACTIVITY_SOURCE_LIMIT = 5;
const RECENT_ACTIVITY_TOTAL_LIMIT = 8;
const RECENT_CUSTOMER_SIGNUPS_DAYS = 30;

const MONTH_SHORT_NAMES = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
] as const;

interface MonthSlot {
    monthKey: string;
    label: string;
}

function buildSixMonthWindow(now: Date): {
    startDate: Date;
    endExclusiveDate: Date;
    currentMonthKey: string;
    slots: MonthSlot[];
} {
    const todayParts = getIndiaDateParts(now);
    const slots: MonthSlot[] = [];

    for (let offset = SIX_MONTH_WINDOW - 1; offset >= 0; offset -= 1) {
        const totalMonths =
            todayParts.year * 12 + (todayParts.month - 1) - offset;
        const year = Math.floor(totalMonths / 12);
        const monthIndex = totalMonths % 12;
        const monthNumber = monthIndex + 1;
        const monthKey = `${year}-${String(monthNumber).padStart(2, "0")}`;
        const shortName = MONTH_SHORT_NAMES[monthIndex] ?? "Jan";
        slots.push({ monthKey, label: `${shortName} ${year}` });
    }

    const firstSlot = slots[0]!;
    const lastSlot = slots[slots.length - 1]!;
    const startDate = parseIndiaDateKeyToDate(`${firstSlot.monthKey}-01`);

    const nextTotalMonths = todayParts.year * 12 + todayParts.month;
    const nextYear = Math.floor(nextTotalMonths / 12);
    const nextMonthNumber = (nextTotalMonths % 12) + 1;
    const endExclusiveDate = parseIndiaDateKeyToDate(
        `${nextYear}-${String(nextMonthNumber).padStart(2, "0")}-01`
    );

    return {
        startDate,
        endExclusiveDate,
        currentMonthKey: lastSlot.monthKey,
        slots,
    };
}

function formatStatusLabel(rawStatus: string): string {
    return rawStatus
        .split("_")
        .map((part) =>
            part.length > 0 ? part[0]!.toUpperCase() + part.slice(1) : part
        )
        .join(" ");
}

export class GetAdminDashboardUseCase implements IGetAdminDashboardUseCase {
    constructor(
        private readonly _dashboardRepository: IAdminDashboardRepository,
        private readonly _userRepository: IUserRepository,
        private readonly _adminSubscriptionUseCase: IGetMyAdminSubscriptionUseCase,
        private readonly _complaintRepository?: Pick<
            IComplaintRepository,
            "getAdminStats"
        >,
        private readonly _nowProvider: () => Date = () => new Date()
    ) {}

    async execute(adminUserId: string): Promise<AdminDashboardResponseDto> {
        const trimmedAdminId =
            typeof adminUserId === "string" ? adminUserId.trim() : "";
        if (!trimmedAdminId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const adminUser = await this._userRepository.findById(trimmedAdminId);
        if (!adminUser) {
            throw new UnauthorizedError("Admin account not found");
        }
        if (adminUser.status !== "active") {
            throw new ForbiddenError("Account is inactive or blocked");
        }
        if (
            !adminUser.roles.includes("admin") ||
            adminUser.activeRole !== "admin"
        ) {
            throw new ForbiddenError(
                "Active 'admin' role is required to access Admin Dashboard"
            );
        }

        const now = this._nowProvider();
        const subscriptionStatus =
            await this._adminSubscriptionUseCase.execute(trimmedAdminId);

        if (!subscriptionStatus.canAccessAdmin) {
            throw new ForbiddenError(
                subscriptionStatus.eligibility.reason ??
                    "An active Admin subscription is required to access Admin Dashboard",
                subscriptionStatus.eligibility.reasonCode ??
                    "ADMIN_SUBSCRIPTION_REQUIRED"
            );
        }

        const todayKey = getIndiaTodayDateKey(now);
        const todayStartIst = parseIndiaDateKeyToDate(todayKey);
        const tomorrowStartIst = new Date(
            todayStartIst.getTime() + 24 * 60 * 60 * 1000
        );
        const recentCutoffDate = new Date(
            now.getTime() - RECENT_CUSTOMER_SIGNUPS_DAYS * 24 * 60 * 60 * 1000
        );
        const freshnessMinutes = getEmergencyLocationFreshnessMinutes();
        const emergencyUnassignedMinutes =
            getEmergencyUnassignedAttentionMinutes() ||
            DEFAULT_EMERGENCY_UNASSIGNED_ATTENTION_MINUTES;
        const unassignedBefore = new Date(
            now.getTime() - emergencyUnassignedMinutes * 60 * 1000
        );
        const monthWindow = buildSixMonthWindow(now);

        const [
            customerStats,
            mechanicStats,
            applicationStats,
            emergencyStats,
            scheduledStats,
            rawServiceActivity,
            commissionOverview,
            recentRecords,
            complaintStats,
        ] = await Promise.all([
            this._dashboardRepository.getCustomerStats(recentCutoffDate),
            this._dashboardRepository.getMechanicOperationalStats(
                now,
                freshnessMinutes
            ),
            this._dashboardRepository.getMechanicApplicationStats(),
            this._dashboardRepository.getEmergencyOverviewStats(
                unassignedBefore
            ),
            this._dashboardRepository.getScheduledBookingOverviewStats(
                todayStartIst,
                tomorrowStartIst
            ),
            this._dashboardRepository.getMonthlyServiceActivity(
                monthWindow.startDate,
                monthWindow.endExclusiveDate
            ),
            this._dashboardRepository.getAdminCommissionOverview(
                monthWindow.startDate,
                monthWindow.endExclusiveDate,
                monthWindow.currentMonthKey
            ),
            this._dashboardRepository.getRecentOperationalRecords(
                RECENT_ACTIVITY_SOURCE_LIMIT
            ),
            this._complaintRepository
                ? this._complaintRepository.getAdminStats()
                : Promise.resolve(null),
        ]);

        // Hydrate all related customer/mechanic names in a single batch query
        const relatedUserIds = new Set<string>();
        for (const app of recentRecords.applications) {
            relatedUserIds.add(app.userId);
        }
        for (const em of recentRecords.emergencies) {
            relatedUserIds.add(em.customerId);
            if (em.mechanicId) relatedUserIds.add(em.mechanicId);
        }
        for (const bk of recentRecords.bookings) {
            relatedUserIds.add(bk.customerId);
            relatedUserIds.add(bk.mechanicId);
        }
        for (const cmp of recentRecords.complaints) {
            relatedUserIds.add(cmp.customerId);
            relatedUserIds.add(cmp.mechanicId);
        }

        const relatedUsers =
            relatedUserIds.size > 0
                ? await this._userRepository.findByIds(
                      Array.from(relatedUserIds)
                  )
                : [];
        const userNameMap = new Map<string, string>(
            relatedUsers
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u.fullName])
        );

        const activityMap = new Map(
            rawServiceActivity.map((item) => [item.monthKey, item])
        );
        const serviceActivity: AdminServiceActivityPointDto[] =
            monthWindow.slots.map((slot) => {
                const entry = activityMap.get(slot.monthKey);
                return {
                    monthKey: slot.monthKey,
                    label: slot.label,
                    scheduledBookings: entry?.scheduledBookings ?? 0,
                    emergencyRequests: entry?.emergencyRequests ?? 0,
                };
            });

        const earningsMap = new Map(
            commissionOverview.monthlyHistory.map((item) => [
                item.monthKey,
                item,
            ])
        );
        const earningsHistory: AdminEarningsPointDto[] =
            monthWindow.slots.map((slot) => {
                const entry = earningsMap.get(slot.monthKey);
                return {
                    monthKey: slot.monthKey,
                    label: slot.label,
                    scheduledCommissionPaise:
                        entry?.scheduledCommissionPaise ?? 0,
                    emergencyCommissionPaise:
                        entry?.emergencyCommissionPaise ?? 0,
                    totalCommissionPaise: entry?.totalCommissionPaise ?? 0,
                };
            });

        const complaintOverview: AdminComplaintOverviewDto | undefined =
            complaintStats
                ? {
                      total: complaintStats.total,
                      pending: complaintStats.pending,
                      underReview: complaintStats.underReview,
                      awaitingMechanicResponse:
                          complaintStats.awaitingMechanicResponse,
                      substantiated: complaintStats.substantiated,
                      dismissed: complaintStats.dismissed,
                      recentlyResolved:
                          complaintStats.substantiated +
                          complaintStats.dismissed,
                  }
                : undefined;

        const recentActivity: AdminRecentActivityDto[] = [];

        for (const app of recentRecords.applications) {
            const applicantName = userNameMap.get(app.userId) ?? "Applicant";
            const place = app.workshopName
                ? `${applicantName} · ${app.workshopName}`
                : applicantName;
            recentActivity.push({
                id: `app:${app.applicationId}`,
                type: "mechanic_application",
                title: "Mechanic Application",
                subtitle: `${place} (${formatStatusLabel(app.status)})`,
                statusLabel: formatStatusLabel(app.status),
                statusKey: app.status,
                occurredAt: app.occurredAt.toISOString(),
                navigationPath: "/admin/mechanics",
            });
        }

        for (const em of recentRecords.emergencies) {
            const customerName =
                userNameMap.get(em.customerId) ?? "Customer";
            const mechanicName = em.mechanicId
                ? userNameMap.get(em.mechanicId)
                : undefined;
            recentActivity.push({
                id: `em:${em.requestId}`,
                type: "emergency_request",
                title: em.issueTitle,
                subtitle: mechanicName
                    ? `${customerName} -> ${mechanicName}`
                    : `${customerName} · Awaiting mechanic`,
                statusLabel: formatStatusLabel(em.status),
                statusKey: em.status,
                occurredAt: em.occurredAt.toISOString(),
                navigationPath: `/admin/jobs/emergency/${em.requestId}`,
            });
        }

        for (const bk of recentRecords.bookings) {
            const customerName =
                userNameMap.get(bk.customerId) ?? "Customer";
            const mechanicName =
                userNameMap.get(bk.mechanicId) ?? "Mechanic";
            recentActivity.push({
                id: `bk:${bk.bookingId}`,
                type: "scheduled_booking",
                title: bk.serviceType,
                subtitle: `${customerName} · ${mechanicName}`,
                statusLabel: formatStatusLabel(bk.status),
                statusKey: bk.status,
                occurredAt: bk.occurredAt.toISOString(),
                navigationPath: `/admin/jobs/scheduled/${bk.bookingId}`,
                metadata: {
                    ...(bk.scheduledDateDayKey !== undefined
                        ? { scheduledDateDayKey: bk.scheduledDateDayKey }
                        : {}),
                    slot: bk.slot,
                },
            });
        }

        for (const cmp of recentRecords.complaints) {
            const customerName =
                userNameMap.get(cmp.customerId) ?? "Customer";
            const mechanicName =
                userNameMap.get(cmp.mechanicId) ?? "Mechanic";
            recentActivity.push({
                id: `cmp:${cmp.complaintId}`,
                type: "customer_complaint",
                title: `Complaint ${cmp.complaintRef}`,
                subtitle: `${customerName} reported ${mechanicName}`,
                statusLabel: formatStatusLabel(cmp.status),
                statusKey: cmp.status,
                occurredAt: cmp.occurredAt.toISOString(),
                navigationPath: "/admin/complaints",
                metadata: {
                    serviceType: cmp.serviceType,
                },
            });
        }

        recentActivity.sort(
            (a, b) =>
                new Date(b.occurredAt).getTime() -
                new Date(a.occurredAt).getTime()
        );

        const requiresAttention: AdminAttentionItemDto[] = [
            {
                id: "pending-applications",
                title: "Pending Mechanic Applications",
                description:
                    applicationStats.underReview > 0
                        ? `${applicationStats.pending} pending review · ${applicationStats.underReview} currently under review`
                        : "Submitted mechanic onboarding applications awaiting review",
                count: applicationStats.pending + applicationStats.underReview,
                severity:
                    applicationStats.pending + applicationStats.underReview > 0
                        ? "medium"
                        : "info",
                actionLabel: "Review Applications",
                navigationPath: "/admin/mechanics",
                isMonitoringOnly: false,
            },
            ...(complaintOverview
                ? [
                      {
                          id: "open-complaints",
                          title: "Complaints Awaiting Investigation",
                          description: `${complaintOverview.pending} pending · ${complaintOverview.underReview} under review · ${complaintOverview.awaitingMechanicResponse} awaiting mechanic reply`,
                          count:
                              complaintOverview.pending +
                              complaintOverview.underReview +
                              complaintOverview.awaitingMechanicResponse,
                          severity: (complaintOverview.pending > 0
                              ? "high"
                              : complaintOverview.underReview +
                                      complaintOverview.awaitingMechanicResponse >
                                  0
                                ? "medium"
                                : "info") as AdminAttentionItemDto["severity"],
                          actionLabel: "Open Complaints",
                          navigationPath: "/admin/complaints",
                          isMonitoringOnly: false,
                      },
                  ]
                : []),
            {
                id: "searching-emergencies",
                title: "Searching Emergency Requests",
                description:
                    emergencyStats.unassignedAttentionCount > 0
                        ? `${emergencyStats.unassignedAttentionCount} unassigned for over ${emergencyUnassignedMinutes} min (broadcast monitoring only)`
                        : "Active roadside requests awaiting nearby mechanic acceptance (monitoring only)",
                count: emergencyStats.searching + emergencyStats.pending,
                severity:
                    emergencyStats.unassignedAttentionCount > 0
                        ? "high"
                        : emergencyStats.searching + emergencyStats.pending > 0
                          ? "medium"
                          : "info",
                actionLabel: "Monitor Live Dispatch",
                navigationPath: "/admin/jobs?jobType=emergency&status=searching",
                isMonitoringOnly: true,
            },
            {
                id: "overdue-bookings",
                title: "Overdue Scheduled Bookings",
                description:
                    "Confirmed or in-progress bookings with scheduled dates prior to today (IST)",
                count: scheduledStats.overdueAttentionCount,
                severity:
                    scheduledStats.overdueAttentionCount > 0
                        ? "medium"
                        : "info",
                actionLabel: "Inspect Bookings",
                navigationPath: "/admin/jobs?jobType=scheduled",
                isMonitoringOnly: true,
            },
        ];

        return {
            summary: {
                totalCustomers: customerStats.totalCustomers,
                activeCustomers: customerStats.activeCustomers,
                approvedMechanics: mechanicStats.approvedMechanics,
                onlineMechanics: mechanicStats.onlineAvailable,
                activeEmergencies: emergencyStats.active,
                todaysScheduledBookings: scheduledStats.todayConfirmed,
                pendingApplications:
                    applicationStats.pending + applicationStats.underReview,
                pendingComplaints: complaintOverview?.pending ?? 0,
            },
            serviceActivity,
            mechanicOverview: {
                approvedMechanics: mechanicStats.approvedMechanics,
                onlineAvailable: mechanicStats.onlineAvailable,
                offline: mechanicStats.offline,
                busy: mechanicStats.busy,
                suspended: mechanicStats.suspended,
                permanentlyBanned: mechanicStats.permanentlyBanned,
                staleOnlineIgnoredCount: mechanicStats.staleOnlineIgnoredCount,
                locationFreshnessMinutes: freshnessMinutes,
                distribution: [
                    {
                        key: "onlineAvailable",
                        label: "Online & Available",
                        count: mechanicStats.onlineAvailable,
                    },
                    {
                        key: "busy",
                        label: "Busy on Service",
                        count: mechanicStats.busy,
                    },
                    {
                        key: "offline",
                        label: "Offline / Stale Location",
                        count: mechanicStats.offline,
                    },
                    {
                        key: "suspended",
                        label: "Suspended (30d)",
                        count: mechanicStats.suspended,
                    },
                    {
                        key: "permanentlyBanned",
                        label: "Permanently Banned",
                        count: mechanicStats.permanentlyBanned,
                    },
                ],
            },
            emergencyOverview: {
                total: emergencyStats.total,
                searching: emergencyStats.searching,
                pending: emergencyStats.pending,
                assigned: emergencyStats.assigned,
                onTheWay: emergencyStats.onTheWay,
                arrived: emergencyStats.arrived,
                completed: emergencyStats.completed,
                cancelled: emergencyStats.cancelled,
                active: emergencyStats.active,
                unassignedAttentionCount:
                    emergencyStats.unassignedAttentionCount,
                unassignedThresholdMinutes: emergencyUnassignedMinutes,
                statusBreakdown: emergencyStats.statusBreakdown,
            },
            scheduledBookingOverview: scheduledStats,
            applicationOverview: applicationStats,
            ...(complaintOverview !== undefined
                ? { complaintOverview }
                : {}),
            walletOverview: {
                ownerKey: commissionOverview.ownerKey,
                currency: commissionOverview.currency,
                availableBalancePaise: commissionOverview.availableBalancePaise,
                pendingBalancePaise: commissionOverview.pendingBalancePaise,
                totalServiceEarningsPaise:
                    commissionOverview.totalServiceEarningsPaise,
                currentMonthEarningsPaise:
                    commissionOverview.currentMonthEarningsPaise,
                emergencyCommissionPercent: EMERGENCY_ADMIN_COMMISSION_PERCENT,
            },
            earningsHistory,
            subscriptionOverview: {
                status: subscriptionStatus.status,
                ...(subscriptionStatus.planName !== undefined
                    ? { planName: subscriptionStatus.planName }
                    : {}),
                ...(subscriptionStatus.startsAt !== undefined
                    ? { startsAt: subscriptionStatus.startsAt.toISOString() }
                    : {}),
                ...(subscriptionStatus.expiresAt !== undefined
                    ? {
                          expiresAt:
                              subscriptionStatus.expiresAt.toISOString(),
                      }
                    : {}),
                remainingDays: subscriptionStatus.remainingDays,
                isGrandfatheredAdmin: subscriptionStatus.isGrandfatheredAdmin,
                adminSuspended: subscriptionStatus.adminSuspended,
                canAccessAdmin: subscriptionStatus.canAccessAdmin,
                canRenew: Boolean(subscriptionStatus.eligibility.canRenew),
            },
            recentActivity: recentActivity.slice(
                0,
                RECENT_ACTIVITY_TOTAL_LIMIT
            ),
            requiresAttention,
            generatedAt: now.toISOString(),
        };
    }
}

