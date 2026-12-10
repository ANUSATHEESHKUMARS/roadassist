import type {
    EmergencyEstimateDetail,
    EmergencyInspectionDetail,
    EmergencyIssueCategory,
    EmergencyLocation,
    EmergencyPaymentStatus,
    EmergencyRepairDetail,
    EmergencyRequestStatus,
    EmergencyServiceReport,
    MechanicLiveLocation,
} from "@/types/emergencyRequest";
import type {
    AllocationStatus,
    BookingSlot,
    BookingStatus,
    PaymentStatus,
} from "@/types/user/scheduledBooking";

export type AdminJobTypeFilter = "all" | "emergency" | "scheduled";
export type AdminJobSortOption = "newest" | "oldest" | "scheduled";

export interface AdminJobQuery {
    jobType?: AdminJobTypeFilter;
    status?: string;
    paymentStatus?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
    sort?: AdminJobSortOption;
}

export interface AdminJobParticipantSummary {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
}

export interface AdminJobVehicleSummary {
    vehicleId: string;
    brand: string;
    model: string;
    registrationNumber: string;
    vehicleType: string;
    year: number;
    fuelType: string;
    color: string;
}

export interface AdminJobSummary {
    jobId: string;
    jobReference: string;
    jobType: "emergency" | "scheduled";
    status: EmergencyRequestStatus | BookingStatus;
    displayGroup:
        | "awaiting_assignment"
        | "pending"
        | "active"
        | "completed"
        | "cancelled";
    subWorkflowStage?: string;
    assignmentStatus: "unassigned" | "assigned";
    customerSummary: AdminJobParticipantSummary | null;
    vehicleSummary: AdminJobVehicleSummary | null;
    mechanicSummary: AdminJobParticipantSummary | null;
    paymentStatus?: EmergencyPaymentStatus | PaymentStatus | "unpaid";
    amount?: number;
    currency: "INR";
    scheduledDate?: string;
    slot?: BookingSlot;
    locationLabel?: string;
    serviceTitle: string;
    createdAt: string;
    completedAt?: string;
    needsAttention: boolean;
    needsAttentionReason?: string;
}

export interface PaginatedAdminJobs {
    items: AdminJobSummary[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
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
    thresholds: {
        emergencyUnassignedMinutes: number;
        scheduledDelayedHours: number;
    };
}

export interface AdminJobTimelineEvent {
    key: string;
    label: string;
    status: "completed" | "current" | "cancelled";
    timestamp?: string;
    detail?: string;
}

export interface AdminEmergencyPaymentDetail {
    paymentId: string;
    estimateId: string;
    estimateRevision: number;
    amount: number;
    currency: string;
    status: EmergencyPaymentStatus;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    failureReason?: string;
    paidAt?: string;
    refundedAt?: string;
}

export interface AdminEmergencyJobDetails {
    jobId: string;
    jobReference: string;
    jobType: "emergency";
    status: EmergencyRequestStatus;
    displayGroup: AdminJobSummary["displayGroup"];
    assignmentStatus: "unassigned" | "assigned";
    issueCategory: EmergencyIssueCategory;
    issueTitle: string;
    issueDescription?: string;
    issueImages: string[];
    location: EmergencyLocation;
    customerSummary: AdminJobParticipantSummary | null;
    vehicleSummary: AdminJobVehicleSummary | null;
    mechanicSummary:
        | (AdminJobParticipantSummary & { workshopName?: string })
        | null;
    inspection: EmergencyInspectionDetail | null;
    latestEstimate: EmergencyEstimateDetail | null;
    estimateHistory: EmergencyEstimateDetail[];
    payment: AdminEmergencyPaymentDetail | null;
    repair: EmergencyRepairDetail | null;
    serviceReportAvailable: boolean;
    serviceReportSummary?: {
        reportReference: string;
        completedAt: string;
    };
    liveTrackingEligible: boolean;
    needsAttention: boolean;
    needsAttentionReason?: string;
    cancellationReason?: string;
    timeline: AdminJobTimelineEvent[];
    createdAt: string;
    updatedAt?: string;
    completedAt?: string;
}

export type AllocationSettlementStatus =
    | "pending"
    | "pending_wallet_credited"
    | "processing"
    | "settled"
    | "failed"
    | "reversed";

export interface AdminScheduledAllocationDetail {
    allocationId: string;
    totalAmount: number;
    mechanicShare: number;
    adminShare: number;
    superAdminShare: number;
    currency: string;
    status: AllocationStatus;
    settlementStatus?: AllocationSettlementStatus;
    allocatedAt?: string;
    settledAt?: string;
}

export interface AdminScheduledPaymentDetail {
    paymentId: string;
    amount: number;
    currency: string;
    status: PaymentStatus;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    failureReason?: string;
    paidAt?: string;
    refundedAt?: string;
}

export interface AdminScheduledJobDetails {
    jobId: string;
    jobReference: string;
    jobType: "scheduled";
    status: BookingStatus;
    displayGroup: AdminJobSummary["displayGroup"];
    assignmentStatus: "assigned";
    serviceType: string;
    problemDescription?: string;
    serviceAddress: string;
    latitude?: number;
    longitude?: number;
    scheduledDate: string;
    slot: BookingSlot;
    bookingAmount: number;
    currency: string;
    customerSummary: AdminJobParticipantSummary | null;
    vehicleSummary: AdminJobVehicleSummary | null;
    mechanicSummary:
        | (AdminJobParticipantSummary & { workshopName?: string })
        | null;
    payment: AdminScheduledPaymentDetail | null;
    allocation: AdminScheduledAllocationDetail | null;
    needsAttention: boolean;
    needsAttentionReason?: string;
    timeline: AdminJobTimelineEvent[];
    requestedAt: string;
    confirmedAt?: string;
    startedAt?: string;
    completedAt?: string;
    cancelledAt?: string;
    expiredAt?: string;
    createdAt: string;
    updatedAt?: string;
}

export type AdminJobDetails =
    | AdminEmergencyJobDetails
    | AdminScheduledJobDetails;

export interface AdminEmergencyLiveLocationResponse {
    requestId: string;
    jobReference: string;
    requestStatus: EmergencyRequestStatus;
    trackingEligible: boolean;
    locationAvailable: boolean;
    unavailableReason?: string;
    ttlSeconds: number;
    customerLocation: EmergencyLocation;
    mechanicSummary: AdminJobParticipantSummary | null;
    mechanicLocation: MechanicLiveLocation | null;
}

export type AdminEmergencyServiceReport = EmergencyServiceReport;

export interface AdminJobUpdatedSocketPayload {
    jobType: "emergency" | "scheduled";
    jobId: string;
    status?: string;
    event?: string;
    updatedAt: string;
}

