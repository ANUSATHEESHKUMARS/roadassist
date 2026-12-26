import type {
    BookingSlot,
    BookingStatus,
} from "../../../domain/User/Types/BookingTypes.js";

export type MechanicRevenueRange = "7d" | "30d" | "6m";

export interface MechanicDashboardSummaryDto {
    todaysScheduledBookings: number;
    upcomingScheduledBookings: number;
    inProgressScheduledBookings: number;
    completedScheduledBookings: number;
    completedEmergencyServices: number;
    totalCompletedServices: number;
    cancelledScheduledBookings: number;
}

export interface MechanicSlotDistributionDto {
    morning: number;
    afternoon: number;
    fullDay: number;
}

export interface MechanicUpcomingBookingDto {
    bookingId: string;
    bookingReference: string;
    customerName: string;
    vehicleLabel: string;
    serviceName: string;
    scheduledDate: string;
    scheduledDateDayKey: string;
    slot: BookingSlot;
    slotTimingLabel: string;
    status: BookingStatus;
    mechanicEarningPaise: number | null;
}

export interface MechanicDashboardWalletOverviewDto {
    walletExists: boolean;
    currency: "INR";
    availableBalancePaise: number;
    pendingBalancePaise: number;
    reservedBalancePaise: number;
    totalWithdrawnPaise: number;
    totalReleasedEarningsPaise: number;
    currentMonthEarningsPaise: number;
}

export interface MechanicRevenuePointDto {
    bucketKey: string;
    label: string;
    scheduledEarningsPaise: number;
    emergencyEarningsPaise: number;
    totalEarningsPaise: number;
}

export interface MechanicRevenueAnalyticsDto {
    range: MechanicRevenueRange;
    totalScheduledPaise: number;
    totalEmergencyPaise: number;
    totalEarningsPaise: number;
    points: MechanicRevenuePointDto[];
}

export interface MechanicDashboardResponseDto {
    summary: MechanicDashboardSummaryDto;
    slotDistribution: MechanicSlotDistributionDto;
    upcomingBookings: MechanicUpcomingBookingDto[];
    walletOverview: MechanicDashboardWalletOverviewDto;
    revenueAnalytics: MechanicRevenueAnalyticsDto;
    generatedAt: string;
}

