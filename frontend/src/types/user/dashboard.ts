export type EmergencyWorkflowStage =
  | "pending"
  | "searching"
  | "assigned"
  | "on_the_way"
  | "arrived"
  | "inspection_pending"
  | "inspection_in_progress"
  | "inspection_completed"
  | "estimate_submitted"
  | "estimate_approved"
  | "estimate_rejected"
  | "estimate_revised"
  | "payment_pending"
  | "payment_processing"
  | "payment_paid"
  | "repair_in_progress"
  | "repair_completed";

export type DashboardActivityType =
  | "scheduled_booking_created"
  | "scheduled_service_completed"
  | "emergency_request_created"
  | "emergency_service_completed"
  | "service_payment_succeeded"
  | "refund_processed";

export type DashboardBookingSlot = "morning" | "afternoon" | "full_day";

export type DashboardBookingStatus =
  | "pending"
  | "pending_payment"
  | "accepted"
  | "rejected"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "expired";

export type DashboardEmergencyStatus =
  | "pending"
  | "searching"
  | "assigned"
  | "on_the_way"
  | "arrived"
  | "cancelled"
  | "completed";

export interface DashboardSummary {
  totalVehicles: number;
  activeScheduledBookings: number;
  completedScheduledServices: number;
  completedEmergencyServices: number;
  totalCompletedServices: number;
  settledExpensesPaise: number;
  currency: "INR";
}

export interface DashboardVehicleSummary {
  vehicleId: string;
  brand: string;
  model: string;
  year: number;
  vehicleType: "car" | "bike" | "auto" | "ev";
  fuelType: "petrol" | "diesel" | "electric";
}

export interface DashboardMechanicSummary {
  mechanicId: string;
  fullName: string;
}

export interface ActiveEmergencySummary {
  requestId: string;
  issueTitle: string;
  issueCategory: string;
  status: DashboardEmergencyStatus;
  workflowStage: EmergencyWorkflowStage;
  requestedAt: string;
  vehicle: DashboardVehicleSummary | null;
  mechanic: DashboardMechanicSummary | null;
  trackingPath: string;
}

export interface DashboardBookingItem {
  bookingId: string;
  serviceType: string;
  vehicle: DashboardVehicleSummary | null;
  mechanic: DashboardMechanicSummary | null;
  scheduledDate: string;
  scheduledDateDayKey: string;
  slot: DashboardBookingSlot;
  status: DashboardBookingStatus;
  isOverdue: boolean;
  detailsPath: string;
}

export interface UpcomingBookingItem {
  bookingId: string;
  serviceType: string;
  vehicle: DashboardVehicleSummary | null;
  mechanic: DashboardMechanicSummary | null;
  scheduledDate: string;
  scheduledDateDayKey: string;
  slot: DashboardBookingSlot;
  status: DashboardBookingStatus;
  detailsPath: string;
}

export interface DashboardVehiclePreview {
  vehicleId: string;
  brand: string;
  model: string;
  year: number;
  vehicleType: "car" | "bike" | "auto" | "ev";
  fuelType: "petrol" | "diesel" | "electric";
  vehicleImageUrl?: string;
}

export interface DashboardActivityItem {
  id: string;
  type: DashboardActivityType;
  title: string;
  subtitle: string;
  occurredAt: string;
  amountPaise?: number;
  currency?: string;
  navigationPath?: string;
}

export interface MonthlyExpenseItem {
  monthKey: string;
  label: string;
  settledExpensesPaise: number;
  scheduledExpensesPaise: number;
  emergencyExpensesPaise: number;
}

export interface DashboardPaymentNotices {
  pendingRefundCount: number;
  pendingRefundPaise: number;
  reconciliationCount: number;
}

export interface UserDashboardData {
  summary: DashboardSummary;
  activeEmergency: ActiveEmergencySummary | null;
  activeBookings: DashboardBookingItem[];
  upcomingBookings: UpcomingBookingItem[];
  vehicles: DashboardVehiclePreview[];
  recentActivity: DashboardActivityItem[];
  monthlyExpenses: MonthlyExpenseItem[];
  paymentNotices: DashboardPaymentNotices;
}

