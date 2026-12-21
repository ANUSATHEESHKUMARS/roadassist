import type { BookingStatus } from "../../User/Types/BookingTypes.js";
import type { EmergencyRequestStatus } from "../../User/entities/EmergencyRequest.js";
import type { MechanicApplicationStatus } from "../../User/entities/MechanicApplication.js";
import type {
    AdminDashboardRecentBookingRecord,
    AdminDashboardRecentComplaintRecord,
    AdminDashboardRecentEmergencyRecord,
    AdminDashboardRecentMechanicApplicationRecord,
} from "./adminDashboardRecordTypes.js";

export interface AdminCustomerStats {
    totalCustomers: number;
    activeCustomers: number;
    blockedCustomers: number;
    recentCustomerSignupsLast30Days: number;
}

export interface AdminMechanicOperationalStats {
    approvedMechanics: number;
    onlineAvailable: number;
    offline: number;
    busy: number;
    suspended: number;
    permanentlyBanned: number;
    staleOnlineIgnoredCount: number;
}

export interface AdminMechanicApplicationStats {
    pending: number;
    underReview: number;
    changesRequested: number;
    approved: number;
    rejected: number;
    totalSubmitted: number;
}

export interface AdminEmergencyOverviewStats {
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
    statusBreakdown: Record<EmergencyRequestStatus, number>;
}

export interface AdminScheduledBookingOverviewStats {
    todayConfirmed: number;
    upcomingConfirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    overdueAttentionCount: number;
    statusBreakdown: Partial<Record<BookingStatus, number>>;
}

export interface AdminMonthlyServiceActivityCount {
    monthKey: string;
    scheduledBookings: number;
    emergencyRequests: number;
}

export interface AdminMonthlyEarningsLedgerSummary {
    monthKey: string;
    scheduledCommissionPaise: number;
    emergencyCommissionPaise: number;
    totalCommissionPaise: number;
}

export interface AdminPoolEarningsOverviewStats {
    walletExists: boolean;
    ownerKey: string;
    currency: "INR";
    availableBalancePaise: number;
    pendingBalancePaise: number;
    totalServiceEarningsPaise: number;
    currentMonthEarningsPaise: number;
    monthlyHistory: AdminMonthlyEarningsLedgerSummary[];
}

export interface AdminDashboardAggregationWindow {
    now: Date;
    todayDayKey: string;
    todayStartIst: Date;
    tomorrowStartIst: Date;
    sixMonthStartIst: Date;
    sixMonthEndExclusiveIst: Date;
    currentMonthKey: string;
    recentCutoffDate: Date;
    emergencyLocationFreshnessMinutes: number;
    emergencyUnassignedBefore: Date;
}

export interface IAdminDashboardRepository {
    getCustomerStats(
        recentCutoffDate: Date
    ): Promise<AdminCustomerStats>;

    getMechanicOperationalStats(
        now: Date,
        freshnessMinutes: number
    ): Promise<AdminMechanicOperationalStats>;

    getMechanicApplicationStats(): Promise<AdminMechanicApplicationStats>;

    getEmergencyOverviewStats(
        unassignedBefore: Date
    ): Promise<AdminEmergencyOverviewStats>;

    getScheduledBookingOverviewStats(
        todayStartIst: Date,
        tomorrowStartIst: Date
    ): Promise<AdminScheduledBookingOverviewStats>;

    getMonthlyServiceActivity(
        startDate: Date,
        endExclusiveDate: Date
    ): Promise<AdminMonthlyServiceActivityCount[]>;

    getAdminCommissionOverview(
        startDate: Date,
        endExclusiveDate: Date,
        currentMonthKey: string
    ): Promise<AdminPoolEarningsOverviewStats>;

    getRecentOperationalRecords(limitPerSource: number): Promise<{
        applications: AdminDashboardRecentMechanicApplicationRecord[];
        emergencies: AdminDashboardRecentEmergencyRecord[];
        bookings: AdminDashboardRecentBookingRecord[];
        complaints: AdminDashboardRecentComplaintRecord[];
    }>;
}

export type {
    AdminDashboardRecentBookingRecord,
    AdminDashboardRecentComplaintRecord,
    AdminDashboardRecentEmergencyRecord,
    AdminDashboardRecentMechanicApplicationRecord,
    MechanicApplicationStatus,
};

