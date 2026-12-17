import type {
    BookingSlot,
    BookingStatus,
} from "../../../domain/User/Types/BookingTypes.js";
import type {
    EmergencyIssueCategory,
    EmergencyRequestStatus,
} from "../../../domain/User/entities/EmergencyRequest.js";
import type {
    FuelType,
    VehicleType,
} from "../../../domain/vehilce/Vehilce.js";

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

export interface DashboardSummaryDTO {
    totalVehicles: number;
    activeScheduledBookings: number;
    completedScheduledServices: number;
    completedEmergencyServices: number;
    totalCompletedServices: number;
    settledExpensesPaise: number;
    currency: "INR";
}

export interface DashboardVehicleSummaryDTO {
    vehicleId: string;
    brand: string;
    model: string;
    year: number;
    vehicleType: VehicleType;
    fuelType: FuelType;
}

export interface DashboardMechanicSummaryDTO {
    mechanicId: string;
    fullName: string;
}

export interface ActiveEmergencyDTO {
    requestId: string;
    issueTitle: string;
    issueCategory: EmergencyIssueCategory;
    status: EmergencyRequestStatus;
    workflowStage: EmergencyWorkflowStage;
    requestedAt: string;
    vehicle: DashboardVehicleSummaryDTO | null;
    mechanic: DashboardMechanicSummaryDTO | null;
    trackingPath: string;
}

export interface DashboardBookingDTO {
    bookingId: string;
    serviceType: string;
    vehicle: DashboardVehicleSummaryDTO | null;
    mechanic: DashboardMechanicSummaryDTO | null;
    scheduledDate: string;
    scheduledDateDayKey: string;
    slot: BookingSlot;
    status: BookingStatus;
    isOverdue: boolean;
    detailsPath: string;
}

export interface UpcomingBookingDTO {
    bookingId: string;
    serviceType: string;
    vehicle: DashboardVehicleSummaryDTO | null;
    mechanic: DashboardMechanicSummaryDTO | null;
    scheduledDate: string;
    scheduledDateDayKey: string;
    slot: BookingSlot;
    status: BookingStatus;
    detailsPath: string;
}

export interface DashboardVehicleDTO {
    vehicleId: string;
    brand: string;
    model: string;
    year: number;
    vehicleType: VehicleType;
    fuelType: FuelType;
    vehicleImageUrl?: string;
}

export interface DashboardActivityDTO {
    id: string;
    type: DashboardActivityType;
    title: string;
    subtitle: string;
    occurredAt: string;
    amountPaise?: number;
    currency?: string;
    navigationPath?: string;
}

export interface MonthlyExpenseDTO {
    monthKey: string;
    label: string;
    settledExpensesPaise: number;
    scheduledExpensesPaise: number;
    emergencyExpensesPaise: number;
}

export interface DashboardPaymentNoticesDTO {
    pendingRefundCount: number;
    pendingRefundPaise: number;
    reconciliationCount: number;
}

export interface UserDashboardResponseDTO {
    summary: DashboardSummaryDTO;
    activeEmergency: ActiveEmergencyDTO | null;
    activeBookings: DashboardBookingDTO[];
    upcomingBookings: UpcomingBookingDTO[];
    vehicles: DashboardVehicleDTO[];
    recentActivity: DashboardActivityDTO[];
    monthlyExpenses: MonthlyExpenseDTO[];
    paymentNotices: DashboardPaymentNoticesDTO;
}

