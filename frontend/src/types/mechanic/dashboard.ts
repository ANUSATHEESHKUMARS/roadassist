import type { BookingSlot, BookingStatus } from "@/types/user/scheduledBooking";

export type MechanicRevenueRange = "7d" | "30d" | "6m";

export interface MechanicDashboardSummary {
  todaysScheduledBookings: number;
  upcomingScheduledBookings: number;
  inProgressScheduledBookings: number;
  completedScheduledBookings: number;
  completedEmergencyServices: number;
  totalCompletedServices: number;
  cancelledScheduledBookings: number;
}

export interface MechanicSlotDistribution {
  morning: number;
  afternoon: number;
  fullDay: number;
}

export interface MechanicUpcomingBookingItem {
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

export interface MechanicDashboardWalletOverview {
  walletExists: boolean;
  currency: "INR";
  availableBalancePaise: number;
  pendingBalancePaise: number;
  reservedBalancePaise: number;
  totalWithdrawnPaise: number;
  totalReleasedEarningsPaise: number;
  currentMonthEarningsPaise: number;
}

export interface MechanicRevenuePoint {
  bucketKey: string;
  label: string;
  scheduledEarningsPaise: number;
  emergencyEarningsPaise: number;
  totalEarningsPaise: number;
}

export interface MechanicRevenueAnalytics {
  range: MechanicRevenueRange;
  totalScheduledPaise: number;
  totalEmergencyPaise: number;
  totalEarningsPaise: number;
  points: MechanicRevenuePoint[];
}

export interface MechanicDashboardData {
  summary: MechanicDashboardSummary;
  slotDistribution: MechanicSlotDistribution;
  upcomingBookings: MechanicUpcomingBookingItem[];
  walletOverview: MechanicDashboardWalletOverview;
  revenueAnalytics: MechanicRevenueAnalytics;
  generatedAt: string;
}

