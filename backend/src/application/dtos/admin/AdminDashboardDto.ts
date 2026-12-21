import type {
    ComplaintServiceType,
    ComplaintStatus,
} from "../../../domain/complaint/ComplaintTypes.js";
import type {
    BookingSlot,
    BookingStatus,
} from "../../../domain/User/Types/BookingTypes.js";
import type { EmergencyRequestStatus } from "../../../domain/User/entities/EmergencyRequest.js";
import type { MechanicApplicationStatus } from "../../../domain/User/entities/MechanicApplication.js";
import type { MyAdminSubscriptionStatusResponseDTO } from "../adminSubscription/AdminSubscriptionDtos.js";

export interface AdminDashboardSummaryDto {
    totalCustomers: number;
    activeCustomers: number;
    approvedMechanics: number;
    onlineMechanics: number;
    activeEmergencies: number;
    todaysScheduledBookings: number;
    pendingApplications: number;
    pendingComplaints: number;
}

export interface AdminServiceActivityPointDto {
    monthKey: string;
    label: string;
    scheduledBookings: number;
    emergencyRequests: number;
}

export interface AdminMechanicStatusSliceDto {
    key: "onlineAvailable" | "busy" | "offline" | "suspended" | "permanentlyBanned";
    label: string;
    count: number;
}

export interface AdminMechanicOverviewDto {
    approvedMechanics: number;
    onlineAvailable: number;
    offline: number;
    busy: number;
    suspended: number;
    permanentlyBanned: number;
    staleOnlineIgnoredCount: number;
    locationFreshnessMinutes: number;
    distribution: AdminMechanicStatusSliceDto[];
}

export interface AdminEmergencyOverviewDto {
    total: number;
    searching: number;
    pending: number;
    assigned: number;
    onTheWay: number;
    arrived: number;
    completed: number;
    cancelled: number;
    active: number;
    unassignedAttentionCount: number;
    unassignedThresholdMinutes: number;
    statusBreakdown: Record<EmergencyRequestStatus, number>;
}

export interface AdminScheduledBookingOverviewDto {
    todayConfirmed: number;
    upcomingConfirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    overdueAttentionCount: number;
    statusBreakdown: Partial<Record<BookingStatus, number>>;
}

export interface AdminApplicationOverviewDto {
    pending: number;
    underReview: number;
    changesRequested: number;
    approved: number;
    rejected: number;
    totalSubmitted: number;
}

export interface AdminComplaintOverviewDto {
    total: number;
    pending: number;
    underReview: number;
    awaitingMechanicResponse: number;
    substantiated: number;
    dismissed: number;
    recentlyResolved: number;
}

export interface AdminWalletOverviewDto {
    ownerKey: string;
    currency: "INR";
    availableBalancePaise: number;
    pendingBalancePaise: number;
    totalServiceEarningsPaise: number;
    currentMonthEarningsPaise: number;
    emergencyCommissionPercent: number;
}

export interface AdminEarningsPointDto {
    monthKey: string;
    label: string;
    scheduledCommissionPaise: number;
    emergencyCommissionPaise: number;
    totalCommissionPaise: number;
}

export interface AdminSubscriptionOverviewDto {
    status: MyAdminSubscriptionStatusResponseDTO["status"];
    planName?: string;
    startsAt?: string;
    expiresAt?: string;
    remainingDays: number;
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
    canAccessAdmin: boolean;
    canRenew: boolean;
}

export type AdminRecentActivityType =
    | "mechanic_application"
    | "emergency_request"
    | "scheduled_booking"
    | "customer_complaint";

export interface AdminRecentActivityDto {
    id: string;
    type: AdminRecentActivityType;
    title: string;
    subtitle: string;
    statusLabel: string;
    statusKey:
        | MechanicApplicationStatus
        | EmergencyRequestStatus
        | BookingStatus
        | ComplaintStatus;
    occurredAt: string;
    navigationPath: string;
    metadata?: {
        serviceType?: ComplaintServiceType;
        scheduledDateDayKey?: string;
        slot?: BookingSlot;
    };
}

export type AdminAttentionSeverity = "high" | "medium" | "info";

export interface AdminAttentionItemDto {
    id: string;
    title: string;
    description: string;
    count: number;
    severity: AdminAttentionSeverity;
    actionLabel: string;
    navigationPath: string;
    isMonitoringOnly: boolean;
}

export interface AdminDashboardResponseDto {
    summary: AdminDashboardSummaryDto;
    serviceActivity: AdminServiceActivityPointDto[];
    mechanicOverview: AdminMechanicOverviewDto;
    emergencyOverview: AdminEmergencyOverviewDto;
    scheduledBookingOverview: AdminScheduledBookingOverviewDto;
    applicationOverview: AdminApplicationOverviewDto;
    complaintOverview?: AdminComplaintOverviewDto;
    walletOverview: AdminWalletOverviewDto;
    earningsHistory: AdminEarningsPointDto[];
    subscriptionOverview: AdminSubscriptionOverviewDto;
    recentActivity: AdminRecentActivityDto[];
    requiresAttention: AdminAttentionItemDto[];
    generatedAt: string;
}
