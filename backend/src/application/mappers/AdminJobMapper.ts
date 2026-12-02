import type {
    AdminEmergencyJobDetailRecord,
    AdminEmergencyListingRow,
    AdminJobAttentionThresholds,
    AdminScheduledJobDetailRecord,
    AdminScheduledListingRow,
} from "../../domain/repositories/admin/IAdminJobMonitoringRepository.js";
import type { EmergencyRequest, EmergencyRequestStatus } from "../../domain/User/entities/EmergencyRequest.js";
import type { MechanicApplication } from "../../domain/User/entities/MechanicApplication.js";
import type { User } from "../../domain/User/entities/User.js";
import type { Vehicle } from "../../domain/vehilce/Vehilce.js";
import type { Booking } from "../../domain/User/entities/Booking.js";
import type { BookingStatus } from "../../domain/User/Types/BookingTypes.js";
import { getIndiaDayRange } from "../../shared/utils/timezone.js";
import type {
    AdminEmergencyJobDetailsDto,
    AdminEmergencyPaymentDetailDto,
    AdminJobParticipantSummaryDto,
    AdminJobSummaryDto,
    AdminJobTimelineEventDto,
    AdminJobVehicleSummaryDto,
    AdminScheduledAllocationDetailDto,
    AdminScheduledJobDetailsDto,
    AdminScheduledPaymentDetailDto,
} from "../dtos/admin/AdminJobDtos.js";
import { BookingEnrichmentHelper } from "../services/BookingEnrichmentHelper.js";

export function formatEmergencyReference(requestId: string): string {
    return `EM-${requestId.slice(-8).toUpperCase()}`;
}

export interface AttentionEvaluation {
    needsAttention: boolean;
    needsAttentionReason?: string;
}

export class AdminJobMapper {
    static toParticipantSummary(
        user: User | undefined | null
    ): AdminJobParticipantSummaryDto | null {
        if (!user || !user.userId) {
            return null;
        }
        return {
            userId: user.userId,
            fullName: user.fullName,
            email: user.email,
            ...(user.phoneNumber !== undefined ? { phoneNumber: user.phoneNumber } : {}),
        };
    }

    static toMechanicSummary(
        user: User | undefined | null,
        application?: MechanicApplication | null
    ): (AdminJobParticipantSummaryDto & { workshopName?: string }) | null {
        const base = this.toParticipantSummary(user);
        if (!base) {
            return null;
        }
        return {
            ...base,
            ...(application?.workshopName !== undefined
                ? { workshopName: application.workshopName }
                : {}),
        };
    }

    static toVehicleSummary(
        vehicle: Vehicle | undefined | null
    ): AdminJobVehicleSummaryDto | null {
        if (!vehicle || !vehicle.id) {
            return null;
        }
        return {
            vehicleId: vehicle.id,
            brand: vehicle.brand,
            model: vehicle.model,
            registrationNumber: vehicle.registrationNumber,
            vehicleType: vehicle.vehicleType,
            year: vehicle.year,
            fuelType: vehicle.fuelType,
            color: vehicle.color,
        };
    }

    static getEmergencyDisplayGroup(
        status: EmergencyRequestStatus
    ): AdminJobSummaryDto["displayGroup"] {
        switch (status) {
            case "pending":
            case "searching":
                return "awaiting_assignment";
            case "assigned":
            case "on_the_way":
            case "arrived":
                return "active";
            case "completed":
                return "completed";
            case "cancelled":
                return "cancelled";
        }
    }

    static getScheduledDisplayGroup(
        status: BookingStatus
    ): AdminJobSummaryDto["displayGroup"] {
        switch (status) {
            case "pending":
            case "pending_payment":
            case "accepted":
                return "pending";
            case "confirmed":
            case "in_progress":
                return "active";
            case "completed":
                return "completed";
            case "cancelled":
            case "rejected":
            case "expired":
                return "cancelled";
        }
    }

    static evaluateEmergencyAttention(
        request: Pick<EmergencyRequest, "status" | "assignedMechanicId" | "createdAt">,
        thresholds: AdminJobAttentionThresholds
    ): AttentionEvaluation {
        if (
            (request.status === "pending" || request.status === "searching") &&
            !request.assignedMechanicId &&
            request.createdAt &&
            request.createdAt.getTime() <= thresholds.emergencyUnassignedBefore.getTime()
        ) {
            return {
                needsAttention: true,
                needsAttentionReason: "Unassigned emergency request past SLA threshold",
            };
        }
        return { needsAttention: false };
    }

    static evaluateScheduledAttention(
        booking: Pick<Booking, "status" | "createdAt" | "scheduledDate">,
        thresholds: AdminJobAttentionThresholds
    ): AttentionEvaluation {
        if (
            booking.status === "pending" &&
            booking.createdAt &&
            booking.createdAt.getTime() <= thresholds.scheduledDelayedBefore.getTime()
        ) {
            return {
                needsAttention: true,
                needsAttentionReason: "Pending confirmation beyond threshold",
            };
        }

        const todayStart = getIndiaDayRange(thresholds.now).startOfDay;
        if (
            (booking.status === "confirmed" || booking.status === "in_progress") &&
            booking.scheduledDate.getTime() < todayStart.getTime()
        ) {
            return {
                needsAttention: true,
                needsAttentionReason: "Scheduled date passed without completion",
            };
        }

        return { needsAttention: false };
    }

    static resolveEmergencySubWorkflowStage(
        row: Pick<
            AdminEmergencyListingRow,
            "request" | "inspection" | "latestEstimate" | "latestPayment" | "repair"
        >
    ): string | undefined {
        const { request, inspection, latestEstimate, latestPayment, repair } = row;
        if (request.status === "completed") return "completed";
        if (request.status === "cancelled") return "cancelled";
        if (repair) {
            return repair.status === "completed"
                ? "repair_completed"
                : repair.status === "in_progress"
                ? "repair_in_progress"
                : "repair_pending";
        }
        if (latestPayment) {
            if (latestPayment.status === "paid") return "payment_paid";
            if (latestPayment.status === "failed") return "payment_failed";
            if (latestPayment.status === "refunded") return "payment_refunded";
            return "payment_pending";
        }
        if (latestEstimate) {
            if (latestEstimate.status === "paid") return "payment_paid";
            if (latestEstimate.status === "approved") return "estimate_approved";
            if (latestEstimate.status === "rejected") return "estimate_rejected";
            return `estimate_${latestEstimate.status}`;
        }
        if (inspection) {
            return `inspection_${inspection.status}`;
        }
        return undefined;
    }

    static toEmergencySummaryDto(
        row: AdminEmergencyListingRow,
        maps: {
            users: Map<string, User>;
            vehicles: Map<string, Vehicle>;
        },
        thresholds: AdminJobAttentionThresholds
    ): AdminJobSummaryDto {
        const { request, latestEstimate, latestPayment } = row;
        const jobId = request.id ?? "";
        const customerSummary = this.toParticipantSummary(maps.users.get(request.userId));
        const mechanicSummary = request.assignedMechanicId
            ? this.toParticipantSummary(maps.users.get(request.assignedMechanicId))
            : null;
        const vehicleSummary = this.toVehicleSummary(maps.vehicles.get(request.vehicleId));
        const attention = this.evaluateEmergencyAttention(request, thresholds);
        const subWorkflowStage = this.resolveEmergencySubWorkflowStage(row);
        const amount = latestPayment?.amount ?? latestEstimate?.totalAmount;

        return {
            jobId,
            jobReference: formatEmergencyReference(jobId),
            jobType: "emergency",
            status: request.status,
            displayGroup: this.getEmergencyDisplayGroup(request.status),
            ...(subWorkflowStage !== undefined ? { subWorkflowStage } : {}),
            assignmentStatus: request.assignedMechanicId ? "assigned" : "unassigned",
            customerSummary,
            vehicleSummary,
            mechanicSummary,
            paymentStatus: latestPayment?.status ?? "unpaid",
            ...(amount !== undefined ? { amount } : {}),
            currency: "INR",
            ...(request.location.address !== undefined
                ? { locationLabel: request.location.address }
                : {}),
            serviceTitle: request.issueTitle,
            createdAt: (request.createdAt ?? new Date()).toISOString(),
            ...(request.completedAt !== undefined
                ? { completedAt: request.completedAt.toISOString() }
                : {}),
            needsAttention: attention.needsAttention,
            ...(attention.needsAttentionReason !== undefined
                ? { needsAttentionReason: attention.needsAttentionReason }
                : {}),
        };
    }

    static toScheduledSummaryDto(
        row: AdminScheduledListingRow,
        maps: {
            users: Map<string, User>;
            vehicles: Map<string, Vehicle>;
        },
        thresholds: AdminJobAttentionThresholds
    ): AdminJobSummaryDto {
        const { booking, latestPayment } = row;
        const jobId = booking.id ?? "";
        const customerSummary = this.toParticipantSummary(maps.users.get(booking.userId));
        const mechanicSummary = this.toParticipantSummary(maps.users.get(booking.mechanicId));
        const vehicleSummary = this.toVehicleSummary(maps.vehicles.get(booking.vehicleId));
        const attention = this.evaluateScheduledAttention(booking, thresholds);

        return {
            jobId,
            jobReference: BookingEnrichmentHelper.formatBookingReference(jobId),
            jobType: "scheduled",
            status: booking.status,
            displayGroup: this.getScheduledDisplayGroup(booking.status),
            assignmentStatus: "assigned",
            customerSummary,
            vehicleSummary,
            mechanicSummary,
            paymentStatus: latestPayment?.status ?? "unpaid",
            amount: latestPayment?.amount ?? booking.bookingAmount,
            currency: "INR",
            scheduledDate: booking.scheduledDate.toISOString(),
            slot: booking.slot,
            locationLabel: booking.serviceAddress,
            serviceTitle: booking.serviceType,
            createdAt: (booking.createdAt ?? booking.requestedAt ?? new Date()).toISOString(),
            ...(booking.completedAt !== undefined
                ? { completedAt: booking.completedAt.toISOString() }
                : {}),
            needsAttention: attention.needsAttention,
            ...(attention.needsAttentionReason !== undefined
                ? { needsAttentionReason: attention.needsAttentionReason }
                : {}),
        };
    }

    static buildEmergencyTimeline(
        record: AdminEmergencyJobDetailRecord
    ): AdminJobTimelineEventDto[] {
        const { request, inspection, estimates, payment, repair } = record;
        const latestEstimate = estimates[0] ?? null;
        const events: AdminJobTimelineEventDto[] = [];

        if (request.createdAt) {
            events.push({
                key: "requested",
                label: "Emergency Requested",
                status: request.status === "pending" || request.status === "searching" ? "current" : "completed",
                timestamp: request.createdAt.toISOString(),
                detail: request.issueTitle,
            });
        }
        if (request.acceptedAt) {
            events.push({
                key: "assigned",
                label: "Mechanic Accepted",
                status: request.status === "assigned" ? "current" : "completed",
                timestamp: request.acceptedAt.toISOString(),
            });
        }
        if (request.travelStartedAt) {
            events.push({
                key: "on_the_way",
                label: "Mechanic On The Way",
                status: request.status === "on_the_way" ? "current" : "completed",
                timestamp: request.travelStartedAt.toISOString(),
            });
        }
        if (request.arrivedAt) {
            events.push({
                key: "arrived",
                label: "Mechanic Arrived",
                status: request.status === "arrived" && !inspection ? "current" : "completed",
                timestamp: request.arrivedAt.toISOString(),
            });
        }
        if (inspection?.startedAt) {
            events.push({
                key: "inspection_started",
                label: "Inspection Started",
                status: inspection.status === "in_progress" ? "current" : "completed",
                timestamp: inspection.startedAt.toISOString(),
            });
        }
        if (inspection?.completedAt) {
            events.push({
                key: "inspection_completed",
                label: "Inspection Completed",
                status: "completed",
                timestamp: inspection.completedAt.toISOString(),
            });
        }
        if (latestEstimate?.submittedAt) {
            events.push({
                key: "estimate_submitted",
                label: `Estimate Submitted (Rev ${latestEstimate.revision})`,
                status: latestEstimate.status === "submitted" ? "current" : "completed",
                timestamp: latestEstimate.submittedAt.toISOString(),
                detail: `INR ${latestEstimate.totalAmount}`,
            });
        }
        if (latestEstimate?.rejectedAt) {
            events.push({
                key: "estimate_rejected",
                label: `Estimate Rejected (Rev ${latestEstimate.revision})`,
                status: "cancelled",
                timestamp: latestEstimate.rejectedAt.toISOString(),
                ...(latestEstimate.rejectionReason
                    ? { detail: latestEstimate.rejectionReason }
                    : {}),
            });
        }
        if (latestEstimate?.approvedAt) {
            events.push({
                key: "estimate_approved",
                label: `Estimate Approved (Rev ${latestEstimate.revision})`,
                status: "completed",
                timestamp: latestEstimate.approvedAt.toISOString(),
            });
        }
        if (payment?.paidAt) {
            events.push({
                key: "payment_paid",
                label: "Customer Payment Captured",
                status: "completed",
                timestamp: payment.paidAt.toISOString(),
                detail: `${payment.currency} ${payment.amount}`,
            });
        }
        if (payment?.refundedAt) {
            events.push({
                key: "payment_refunded",
                label: "Emergency Payment Refunded",
                status: "cancelled",
                timestamp: payment.refundedAt.toISOString(),
            });
        }
        if (repair?.startedAt) {
            events.push({
                key: "repair_started",
                label: "Repair Started",
                status: repair.status === "in_progress" ? "current" : "completed",
                timestamp: repair.startedAt.toISOString(),
            });
        }
        if (repair?.completedAt) {
            events.push({
                key: "repair_completed",
                label: "Repair Completed",
                status: "completed",
                timestamp: repair.completedAt.toISOString(),
            });
        }
        if (request.completedAt) {
            events.push({
                key: "completed",
                label: "Emergency Job Completed",
                status: "completed",
                timestamp: request.completedAt.toISOString(),
            });
        }
        if (request.cancelledAt) {
            events.push({
                key: "cancelled",
                label: "Emergency Request Cancelled",
                status: "cancelled",
                timestamp: request.cancelledAt.toISOString(),
                ...(request.cancellationReason
                    ? { detail: request.cancellationReason }
                    : {}),
            });
        }

        return events;
    }

    static buildScheduledTimeline(
        record: AdminScheduledJobDetailRecord
    ): AdminJobTimelineEventDto[] {
        const { booking, payment, allocation } = record;
        const events: AdminJobTimelineEventDto[] = [];
        const requestedTimestamp = booking.requestedAt ?? booking.createdAt;

        if (requestedTimestamp) {
            events.push({
                key: "requested",
                label: "Booking Requested",
                status:
                    booking.status === "pending" ||
                    booking.status === "pending_payment" ||
                    booking.status === "accepted"
                        ? "current"
                        : "completed",
                timestamp: requestedTimestamp.toISOString(),
                detail: `${booking.serviceType} (${booking.slot})`,
            });
        }
        if (payment?.paidAt) {
            events.push({
                key: "payment_paid",
                label: "Booking Payment Captured",
                status: "completed",
                timestamp: payment.paidAt.toISOString(),
                detail: `${payment.currency} ${payment.amount}`,
            });
        }
        if (booking.confirmedAt) {
            events.push({
                key: "confirmed",
                label: "Booking Confirmed",
                status: booking.status === "confirmed" ? "current" : "completed",
                timestamp: booking.confirmedAt.toISOString(),
            });
        }
        if (booking.startedAt) {
            events.push({
                key: "started",
                label: "Service Started",
                status: booking.status === "in_progress" ? "current" : "completed",
                timestamp: booking.startedAt.toISOString(),
            });
        }
        if (booking.completedAt) {
            events.push({
                key: "completed",
                label: "Service Completed",
                status: "completed",
                timestamp: booking.completedAt.toISOString(),
            });
        }
        if (allocation?.settledAt) {
            events.push({
                key: "wallet_settled",
                label: "Wallet Allocation Settled",
                status: "completed",
                timestamp: allocation.settledAt.toISOString(),
                detail: `${allocation.currency} ${allocation.totalAmount}`,
            });
        }
        if (booking.cancelledAt) {
            events.push({
                key: "cancelled",
                label: "Booking Cancelled",
                status: "cancelled",
                timestamp: booking.cancelledAt.toISOString(),
            });
        }
        if (booking.expiredAt) {
            events.push({
                key: "expired",
                label: "Reservation Expired",
                status: "cancelled",
                timestamp: booking.expiredAt.toISOString(),
            });
        }

        return events;
    }

    static toEmergencyDetailsDto(
        record: AdminEmergencyJobDetailRecord,
        details: {
            customer: User | null;
            mechanic: User | null;
            mechanicApplication: MechanicApplication | null;
            vehicle: Vehicle | null;
            issueImages: string[];
        },
        thresholds: AdminJobAttentionThresholds
    ): AdminEmergencyJobDetailsDto {
        const { request, inspection, estimates, payment, repair, serviceReport } =
            record;
        const jobId = request.id ?? "";
        const attention = this.evaluateEmergencyAttention(request, thresholds);

        const mappedPayment: AdminEmergencyPaymentDetailDto | null = payment
            ? {
                  paymentId: payment.id ?? "",
                  estimateId: payment.estimateId,
                  estimateRevision: payment.estimateRevision,
                  amount: payment.amount,
                  currency: payment.currency,
                  status: payment.status,
                  razorpayOrderId: payment.razorpayOrderId,
                  ...(payment.razorpayPaymentId !== undefined
                      ? { razorpayPaymentId: payment.razorpayPaymentId }
                      : {}),
                  ...(payment.failureReason !== undefined
                      ? { failureReason: payment.failureReason }
                      : {}),
                  ...(payment.paidAt !== undefined
                      ? { paidAt: payment.paidAt.toISOString() }
                      : {}),
                  ...(payment.refundedAt !== undefined
                      ? { refundedAt: payment.refundedAt.toISOString() }
                      : {}),
              }
            : null;

        return {
            jobId,
            jobReference: formatEmergencyReference(jobId),
            jobType: "emergency",
            status: request.status,
            displayGroup: this.getEmergencyDisplayGroup(request.status),
            assignmentStatus: request.assignedMechanicId ? "assigned" : "unassigned",
            issueCategory: request.emergencyIssueCategory,
            issueTitle: request.issueTitle,
            ...(request.issueDescription !== undefined
                ? { issueDescription: request.issueDescription }
                : {}),
            issueImages: details.issueImages,
            location: request.location,
            customerSummary: this.toParticipantSummary(details.customer),
            vehicleSummary: this.toVehicleSummary(details.vehicle),
            mechanicSummary: this.toMechanicSummary(
                details.mechanic,
                details.mechanicApplication
            ),
            inspection: inspection ? inspection.toObject() : null,
            latestEstimate: estimates[0] ? estimates[0].toObject() : null,
            estimateHistory: estimates.map((estimate) => estimate.toObject()),
            payment: mappedPayment,
            repair: repair ? repair.toObject() : null,
            serviceReportAvailable:
                Boolean(serviceReport) ||
                (request.status === "completed" && repair?.status === "completed"),
            ...(serviceReport
                ? {
                      serviceReportSummary: {
                          reportReference: serviceReport.reportReference,
                          completedAt: serviceReport.completedAt.toISOString(),
                      },
                  }
                : {}),
            liveTrackingEligible:
                request.status === "on_the_way" && Boolean(request.assignedMechanicId),
            needsAttention: attention.needsAttention,
            ...(attention.needsAttentionReason !== undefined
                ? { needsAttentionReason: attention.needsAttentionReason }
                : {}),
            ...(request.cancellationReason !== undefined
                ? { cancellationReason: request.cancellationReason }
                : {}),
            timeline: this.buildEmergencyTimeline(record),
            createdAt: (request.createdAt ?? new Date()).toISOString(),
            ...(request.updatedAt !== undefined
                ? { updatedAt: request.updatedAt.toISOString() }
                : {}),
            ...(request.completedAt !== undefined
                ? { completedAt: request.completedAt.toISOString() }
                : {}),
        };
    }

    static toScheduledDetailsDto(
        record: AdminScheduledJobDetailRecord,
        details: {
            customer: User | null;
            mechanic: User | null;
            mechanicApplication: MechanicApplication | null;
            vehicle: Vehicle | null;
        },
        thresholds: AdminJobAttentionThresholds
    ): AdminScheduledJobDetailsDto {
        const { booking, payment, allocation } = record;
        const jobId = booking.id ?? "";
        const attention = this.evaluateScheduledAttention(booking, thresholds);

        const mappedPayment: AdminScheduledPaymentDetailDto | null = payment
            ? {
                  paymentId: payment.id ?? "",
                  amount: payment.amount,
                  currency: payment.currency,
                  status: payment.status,
                  razorpayOrderId: payment.razorpayOrderId,
                  ...(payment.razorpayPaymentId !== undefined
                      ? { razorpayPaymentId: payment.razorpayPaymentId }
                      : {}),
                  ...(payment.failureReason !== undefined
                      ? { failureReason: payment.failureReason }
                      : {}),
                  ...(payment.paidAt !== undefined
                      ? { paidAt: payment.paidAt.toISOString() }
                      : {}),
                  ...(payment.refundedAt !== undefined
                      ? { refundedAt: payment.refundedAt.toISOString() }
                      : {}),
              }
            : null;

        const mappedAllocation: AdminScheduledAllocationDetailDto | null = allocation
            ? {
                  allocationId: allocation.id ?? "",
                  totalAmount: allocation.totalAmount,
                  mechanicShare: allocation.mechanicShare,
                  adminShare: allocation.adminShare,
                  superAdminShare: allocation.superAdminShare,
                  currency: allocation.currency,
                  status: allocation.status,
                  ...(allocation.settlementStatus !== undefined
                      ? { settlementStatus: allocation.settlementStatus }
                      : {}),
                  ...(allocation.allocatedAt !== undefined
                      ? { allocatedAt: allocation.allocatedAt.toISOString() }
                      : {}),
                  ...(allocation.settledAt !== undefined
                      ? { settledAt: allocation.settledAt.toISOString() }
                      : {}),
              }
            : null;

        return {
            jobId,
            jobReference: BookingEnrichmentHelper.formatBookingReference(jobId),
            jobType: "scheduled",
            status: booking.status,
            displayGroup: this.getScheduledDisplayGroup(booking.status),
            assignmentStatus: "assigned",
            serviceType: booking.serviceType,
            ...(booking.problemDescription !== undefined
                ? { problemDescription: booking.problemDescription }
                : {}),
            serviceAddress: booking.serviceAddress,
            ...(booking.latitude !== undefined ? { latitude: booking.latitude } : {}),
            ...(booking.longitude !== undefined ? { longitude: booking.longitude } : {}),
            scheduledDate: booking.scheduledDate.toISOString(),
            slot: booking.slot,
            bookingAmount: booking.bookingAmount,
            currency: "INR",
            customerSummary: this.toParticipantSummary(details.customer),
            vehicleSummary: this.toVehicleSummary(details.vehicle),
            mechanicSummary: this.toMechanicSummary(
                details.mechanic,
                details.mechanicApplication
            ),
            payment: mappedPayment,
            allocation: mappedAllocation,
            needsAttention: attention.needsAttention,
            ...(attention.needsAttentionReason !== undefined
                ? { needsAttentionReason: attention.needsAttentionReason }
                : {}),
            timeline: this.buildScheduledTimeline(record),
            requestedAt: (
                booking.requestedAt ??
                booking.createdAt ??
                new Date()
            ).toISOString(),
            ...(booking.confirmedAt !== undefined
                ? { confirmedAt: booking.confirmedAt.toISOString() }
                : {}),
            ...(booking.startedAt !== undefined
                ? { startedAt: booking.startedAt.toISOString() }
                : {}),
            ...(booking.completedAt !== undefined
                ? { completedAt: booking.completedAt.toISOString() }
                : {}),
            ...(booking.cancelledAt !== undefined
                ? { cancelledAt: booking.cancelledAt.toISOString() }
                : {}),
            ...(booking.expiredAt !== undefined
                ? { expiredAt: booking.expiredAt.toISOString() }
                : {}),
            createdAt: (booking.createdAt ?? new Date()).toISOString(),
            ...(booking.updatedAt !== undefined
                ? { updatedAt: booking.updatedAt.toISOString() }
                : {}),
        };
    }
}
