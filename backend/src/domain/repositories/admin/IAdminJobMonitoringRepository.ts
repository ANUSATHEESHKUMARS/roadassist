import type { Booking } from "../../User/entities/Booking.js";
import type {
    EmergencyIssueCategory,
    EmergencyRequest,
    EmergencyRequestStatus,
} from "../../User/entities/EmergencyRequest.js";
import type {
    EmergencyEstimate,
    EmergencyInspection,
    EmergencyPayment,
    EmergencyRepair,
    EmergencyServiceReport,
} from "../../User/entities/EmergencyWorkflow.js";
import type { Payment } from "../../User/entities/Payment.js";
import type { PaymentAllocation } from "../../User/entities/PaymentAllocation.js";
import type {
    BookingSlot,
    BookingStatus,
} from "../../User/Types/BookingTypes.js";

export type AdminJobType = "all" | "emergency" | "scheduled";
export type AdminJobSortOption = "newest" | "oldest" | "scheduled";

export interface AdminJobListCriteria {
    jobType: AdminJobType;
    emergencyStatuses?: EmergencyRequestStatus[];
    scheduledStatuses?: BookingStatus[];
    paymentStatus?: string;
    search?: string;
    fromDate?: Date;
    toDate?: Date;
    page: number;
    limit: number;
    sort: AdminJobSortOption;
}

export interface AdminJobOverviewStats {
    totalJobs: number;
    emergencyJobs: number;
    scheduledJobs: number;
    pendingJobs: number;
    activeJobs: number;
    completedJobs: number;
    cancelledJobs: number;
    awaitingAssignmentJobs: number;
    attentionRequiredJobs: number;
    emergencyStatusBreakdown: Record<EmergencyRequestStatus, number>;
    scheduledStatusBreakdown: Partial<Record<BookingStatus, number>>;
}

export interface AdminEmergencyListingRow {
    jobType: "emergency";
    request: EmergencyRequest;
    latestEstimate?: EmergencyEstimate | null;
    latestPayment?: EmergencyPayment | null;
    inspection?: EmergencyInspection | null;
    repair?: EmergencyRepair | null;
}

export interface AdminScheduledListingRow {
    jobType: "scheduled";
    booking: Booking;
    latestPayment?: Payment | null;
    allocation?: PaymentAllocation | null;
}

export type AdminJobListingRow =
    | AdminEmergencyListingRow
    | AdminScheduledListingRow;

export interface AdminEmergencyJobDetailRecord {
    jobType: "emergency";
    request: EmergencyRequest;
    inspection: EmergencyInspection | null;
    estimates: EmergencyEstimate[];
    payment: EmergencyPayment | null;
    repair: EmergencyRepair | null;
    serviceReport: EmergencyServiceReport | null;
}

export interface AdminScheduledJobDetailRecord {
    jobType: "scheduled";
    booking: Booking;
    payment: Payment | null;
    allocation: PaymentAllocation | null;
}

export interface AdminJobAttentionThresholds {
    emergencyUnassignedBefore: Date;
    scheduledDelayedBefore: Date;
    now: Date;
}

export interface IAdminJobMonitoringRepository {
    getOverviewStats(
        thresholds: AdminJobAttentionThresholds
    ): Promise<AdminJobOverviewStats>;

    findJobs(
        criteria: AdminJobListCriteria
    ): Promise<{ items: AdminJobListingRow[]; total: number }>;

    findEmergencyJobById(
        requestId: string
    ): Promise<AdminEmergencyJobDetailRecord | null>;

    findScheduledBookingById(
        bookingId: string
    ): Promise<AdminScheduledJobDetailRecord | null>;
}

export type _UnusedJobTypeRefs =
    | EmergencyIssueCategory
    | BookingSlot
    | undefined;

