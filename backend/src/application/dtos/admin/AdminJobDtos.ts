import type {
    EmergencyIssueCategory,
    EmergencyLocation,
    EmergencyRequestStatus,
} from "../../../domain/User/entities/EmergencyRequest.js";
import type {
    EmergencyEstimateProps,
    EmergencyInspectionProps,
    EmergencyPaymentStatus,
    EmergencyRepairProps,
    EmergencyServiceReportProps,
} from "../../../domain/User/entities/EmergencyWorkflow.js";
import type {
    AllocationSettlementStatus,
    AllocationStatus,
    BookingSlot,
    BookingStatus,
    PaymentStatus,
} from "../../../domain/User/Types/BookingTypes.js";
import type { AdminJobSortOption, AdminJobType } from "../../../domain/repositories/admin/IAdminJobMonitoringRepository.js";
import type { StoredMechanicLocation } from "../mechanic/MechanicLiveLocationDto.js";

export interface AdminJobQueryDto {
    jobType?: AdminJobType;
    status?: string;
    paymentStatus?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
    sort?: AdminJobSortOption;
}

export interface AdminJobParticipantSummaryDto {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
}

export interface AdminJobVehicleSummaryDto {
    vehicleId: string;
    brand: string;
    model: string;
    registrationNumber: string;
    vehicleType: string;
    year: number;
    fuelType: string;
    color: string;
}

export interface AdminJobSummaryDto {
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
    customerSummary: AdminJobParticipantSummaryDto | null;
    vehicleSummary: AdminJobVehicleSummaryDto | null;
    mechanicSummary: AdminJobParticipantSummaryDto | null;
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

export interface PaginatedAdminJobsDto {
    items: AdminJobSummaryDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface AdminJobOverviewStatsDto {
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

export interface AdminJobTimelineEventDto {
    key: string;
    label: string;
    status: "completed" | "current" | "cancelled";
    timestamp?: string;
    detail?: string;
}

export interface AdminEmergencyPaymentDetailDto {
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

export interface AdminEmergencyJobDetailsDto {
    jobId: string;
    jobReference: string;
    jobType: "emergency";
    status: EmergencyRequestStatus;
    displayGroup: AdminJobSummaryDto["displayGroup"];
    assignmentStatus: "unassigned" | "assigned";
    issueCategory: EmergencyIssueCategory;
    issueTitle: string;
    issueDescription?: string;
    issueImages: string[];
    location: EmergencyLocation;
    customerSummary: AdminJobParticipantSummaryDto | null;
    vehicleSummary: AdminJobVehicleSummaryDto | null;
    mechanicSummary: (AdminJobParticipantSummaryDto & {
        workshopName?: string;
    }) | null;
    inspection: EmergencyInspectionProps | null;
    latestEstimate: EmergencyEstimateProps | null;
    estimateHistory: EmergencyEstimateProps[];
    payment: AdminEmergencyPaymentDetailDto | null;
    repair: EmergencyRepairProps | null;
    serviceReportAvailable: boolean;
    serviceReportSummary?: {
        reportReference: string;
        completedAt: string;
    };
    liveTrackingEligible: boolean;
    needsAttention: boolean;
    needsAttentionReason?: string;
    cancellationReason?: string;
    timeline: AdminJobTimelineEventDto[];
    createdAt: string;
    updatedAt?: string;
    completedAt?: string;
}

export interface AdminScheduledAllocationDetailDto {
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

export interface AdminScheduledPaymentDetailDto {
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

export interface AdminScheduledJobDetailsDto {
    jobId: string;
    jobReference: string;
    jobType: "scheduled";
    status: BookingStatus;
    displayGroup: AdminJobSummaryDto["displayGroup"];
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
    customerSummary: AdminJobParticipantSummaryDto | null;
    vehicleSummary: AdminJobVehicleSummaryDto | null;
    mechanicSummary: (AdminJobParticipantSummaryDto & {
        workshopName?: string;
    }) | null;
    payment: AdminScheduledPaymentDetailDto | null;
    allocation: AdminScheduledAllocationDetailDto | null;
    needsAttention: boolean;
    needsAttentionReason?: string;
    timeline: AdminJobTimelineEventDto[];
    requestedAt: string;
    confirmedAt?: string;
    startedAt?: string;
    completedAt?: string;
    cancelledAt?: string;
    expiredAt?: string;
    createdAt: string;
    updatedAt?: string;
}

export type AdminJobDetailsDto =
    | AdminEmergencyJobDetailsDto
    | AdminScheduledJobDetailsDto;

export interface AdminEmergencyLiveLocationDto {
    requestId: string;
    jobReference: string;
    requestStatus: EmergencyRequestStatus;
    trackingEligible: boolean;
    locationAvailable: boolean;
    unavailableReason?: string;
    ttlSeconds: number;
    customerLocation: EmergencyLocation;
    mechanicSummary: AdminJobParticipantSummaryDto | null;
    mechanicLocation: StoredMechanicLocation | null;
}

export type AdminEmergencyServiceReportDto = EmergencyServiceReportProps & {
    serviceReportId?: string;
};

