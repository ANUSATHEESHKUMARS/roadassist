import {
    COMPLAINT_SIGNED_URL_TTL_SECONDS,
} from "../constants/complaintConfig.js";
import type { IFileStorageService } from "../contracts/IFileStorageService.js";
import type {
    AdminComplaintDetailDto,
    AdminComplaintListItemDto,
    CustomerComplaintDetailDto,
    CustomerComplaintEvidenceViewDto,
    CustomerComplaintSummaryDto,
    MechanicComplaintDetailDto,
    MechanicComplaintSummaryDto,
    MechanicViolationRecordDto,
} from "../dtos/complaint/ComplaintDtos.js";
import type { Complaint } from "../../domain/complaint/Complaint.js";
import type { ComplaintEvidenceAttachment } from "../../domain/complaint/ComplaintTypes.js";
import type { MechanicApplication } from "../../domain/User/entities/MechanicApplication.js";
import type { User } from "../../domain/User/entities/User.js";
import type { EmergencyRequest } from "../../domain/User/entities/EmergencyRequest.js";
import type { EmergencyPayment } from "../../domain/User/entities/EmergencyWorkflow.js";
import type { Booking } from "../../domain/User/entities/Booking.js";
import type { Payment } from "../../domain/User/entities/Payment.js";
import { MechanicDisciplinaryPolicyService } from "./MechanicDisciplinaryPolicyService.js";
import { MechanicOperationalEligibilityService } from "./MechanicOperationalEligibilityService.js";

export async function signComplaintAttachments(
    attachments: ComplaintEvidenceAttachment[],
    fileStorageService?: IFileStorageService
): Promise<CustomerComplaintEvidenceViewDto[]> {
    if (attachments.length === 0) {
        return [];
    }

    return Promise.all(
        attachments.map(async (item) => {
            let signedUrl: string | null = null;
            if (fileStorageService && item.storageKey.startsWith("complaints/")) {
                try {
                    const url = await fileStorageService.getUrl(
                        item.storageKey,
                        COMPLAINT_SIGNED_URL_TTL_SECONDS
                    );
                    signedUrl = typeof url === "string" && url.trim() ? url : null;
                } catch {
                    signedUrl = null;
                }
            }
            return {
                storageKey: item.storageKey,
                originalName: item.originalName,
                mimeType: item.mimeType,
                sizeBytes: item.sizeBytes,
                uploadedByRole: item.uploadedByRole,
                uploadedAt: item.uploadedAt,
                signedUrl,
            };
        })
    );
}

export function buildViolationRecordDto(
    complaint: Complaint
): MechanicViolationRecordDto {
    return {
        id: complaint.id!,
        complaintRef: complaint.complaintRef ?? complaint.id!,
        category: complaint.category,
        serviceType: complaint.serviceType,
        violationNumber: complaint.violationNumber ?? 1,
        disciplinaryAction: complaint.disciplinaryAction ?? "first_warning",
        ...(complaint.investigationDecisionReason !== undefined
            ? { reason: complaint.investigationDecisionReason }
            : {}),
        ...(complaint.reviewedAt !== undefined
            ? { reviewedAt: complaint.reviewedAt }
            : {}),
        ...(complaint.suspensionStartedAt !== undefined
            ? { suspensionStartedAt: complaint.suspensionStartedAt }
            : {}),
        ...(complaint.suspensionEndsAt !== undefined
            ? { suspensionEndsAt: complaint.suspensionEndsAt }
            : {}),
    };
}

export function toCustomerSummaryDto(
    complaint: Complaint,
    mechanicName: string
): CustomerComplaintSummaryDto {
    return {
        id: complaint.id!,
        complaintRef: complaint.complaintRef ?? complaint.id!,
        serviceType: complaint.serviceType,
        originalServiceId: complaint.originalServiceId,
        mechanicId: complaint.mechanicId,
        mechanicName,
        category: complaint.category,
        status: complaint.status,
        description: complaint.description,
        ...(complaint.disciplinaryAction !== undefined
            ? { disciplinaryAction: complaint.disciplinaryAction }
            : {}),
        ...(complaint.investigationDecisionReason !== undefined
            ? {
                  investigationDecisionReason:
                      complaint.investigationDecisionReason,
              }
            : {}),
        ...(complaint.reviewedAt !== undefined
            ? { reviewedAt: complaint.reviewedAt }
            : {}),
        createdAt: complaint.createdAt ?? new Date(),
        updatedAt: complaint.updatedAt ?? new Date(),
    };
}

export async function toCustomerDetailDto(
    complaint: Complaint,
    mechanicName: string,
    fileStorageService?: IFileStorageService
): Promise<CustomerComplaintDetailDto> {
    const signedCustomerEvidence = await signComplaintAttachments(
        complaint.evidenceAttachments,
        fileStorageService
    );

    return {
        ...toCustomerSummaryDto(complaint, mechanicName),
        evidenceAttachments: signedCustomerEvidence,
        ...(complaint.responseRequestNote !== undefined
            ? { responseRequestNote: complaint.responseRequestNote }
            : {}),
        ...(complaint.mechanicResponse !== undefined
            ? { mechanicResponse: complaint.mechanicResponse }
            : {}),
        ...(complaint.mechanicRespondedAt !== undefined
            ? { mechanicRespondedAt: complaint.mechanicRespondedAt }
            : {}),
        ...(complaint.suspensionStartedAt !== undefined
            ? { suspensionStartedAt: complaint.suspensionStartedAt }
            : {}),
        ...(complaint.suspensionEndsAt !== undefined
            ? { suspensionEndsAt: complaint.suspensionEndsAt }
            : {}),
    };
}

export function toMechanicSummaryDto(
    complaint: Complaint
): MechanicComplaintSummaryDto {
    return {
        id: complaint.id!,
        complaintRef: complaint.complaintRef ?? complaint.id!,
        serviceType: complaint.serviceType,
        originalServiceId: complaint.originalServiceId,
        category: complaint.category,
        status: complaint.status,
        description: complaint.description,
        ...(complaint.responseRequestNote !== undefined
            ? { responseRequestNote: complaint.responseRequestNote }
            : {}),
        ...(complaint.responseRequestedAt !== undefined
            ? { responseRequestedAt: complaint.responseRequestedAt }
            : {}),
        hasResponded: Boolean(complaint.mechanicRespondedAt),
        ...(complaint.mechanicRespondedAt !== undefined
            ? { mechanicRespondedAt: complaint.mechanicRespondedAt }
            : {}),
        ...(complaint.disciplinaryAction !== undefined
            ? { disciplinaryAction: complaint.disciplinaryAction }
            : {}),
        ...(complaint.violationNumber !== undefined
            ? { violationNumber: complaint.violationNumber }
            : {}),
        ...(complaint.suspensionStartedAt !== undefined
            ? { suspensionStartedAt: complaint.suspensionStartedAt }
            : {}),
        ...(complaint.suspensionEndsAt !== undefined
            ? { suspensionEndsAt: complaint.suspensionEndsAt }
            : {}),
        ...(complaint.investigationDecisionReason !== undefined
            ? {
                  investigationDecisionReason:
                      complaint.investigationDecisionReason,
              }
            : {}),
        ...(complaint.reviewedAt !== undefined
            ? { reviewedAt: complaint.reviewedAt }
            : {}),
        createdAt: complaint.createdAt ?? new Date(),
    };
}

export async function toMechanicDetailDto(
    complaint: Complaint,
    fileStorageService?: IFileStorageService
): Promise<MechanicComplaintDetailDto> {
    const [customerEvidence, mechanicEvidence] = await Promise.all([
        signComplaintAttachments(
            complaint.evidenceAttachments,
            fileStorageService
        ),
        signComplaintAttachments(
            complaint.mechanicResponseEvidence,
            fileStorageService
        ),
    ]);

    return {
        ...toMechanicSummaryDto(complaint),
        evidenceAttachments: customerEvidence,
        ...(complaint.mechanicResponse !== undefined
            ? { mechanicResponse: complaint.mechanicResponse }
            : {}),
        mechanicResponseEvidence: mechanicEvidence,
        canRespond: !complaint.isResolved(),
    };
}

export function toAdminListItemDto(
    complaint: Complaint,
    userMap: Map<string, User>
): AdminComplaintListItemDto {
    const customerName =
        userMap.get(complaint.customerId)?.fullName ?? "Customer";
    const mechanicName =
        userMap.get(complaint.mechanicId)?.fullName ?? "Mechanic";
    const assignedAdminName = complaint.assignedAdminId
        ? userMap.get(complaint.assignedAdminId)?.fullName
        : undefined;

    return {
        id: complaint.id!,
        complaintRef: complaint.complaintRef ?? complaint.id!,
        serviceType: complaint.serviceType,
        originalServiceId: complaint.originalServiceId,
        customerId: complaint.customerId,
        customerName,
        mechanicId: complaint.mechanicId,
        mechanicName,
        category: complaint.category,
        status: complaint.status,
        ...(complaint.assignedAdminId !== undefined
            ? { assignedAdminId: complaint.assignedAdminId }
            : {}),
        ...(assignedAdminName !== undefined ? { assignedAdminName } : {}),
        ...(complaint.disciplinaryAction !== undefined
            ? { disciplinaryAction: complaint.disciplinaryAction }
            : {}),
        ...(complaint.violationNumber !== undefined
            ? { violationNumber: complaint.violationNumber }
            : {}),
        createdAt: complaint.createdAt ?? new Date(),
        updatedAt: complaint.updatedAt ?? new Date(),
    };
}

export async function toAdminDetailDto(params: {
    complaint: Complaint;
    userMap: Map<string, User>;
    mechanicApplication: MechanicApplication | null;
    previousViolations: Complaint[];
    emergencyRequest?: EmergencyRequest | null;
    emergencyPayment?: EmergencyPayment | null;
    booking?: Booking | null;
    bookingPayment?: Payment | null;
    fileStorageService?: IFileStorageService;
}): Promise<AdminComplaintDetailDto> {
    const {
        complaint,
        userMap,
        mechanicApplication,
        previousViolations,
        emergencyRequest,
        emergencyPayment,
        booking,
        bookingPayment,
        fileStorageService,
    } = params;

    const customerUser = userMap.get(complaint.customerId);
    const mechanicUser = userMap.get(complaint.mechanicId);
    const assignedAdminUser = complaint.assignedAdminId
        ? userMap.get(complaint.assignedAdminId)
        : undefined;
    const reviewingAdminUser = complaint.reviewingAdminId
        ? userMap.get(complaint.reviewingAdminId)
        : undefined;

    const operationalState =
        MechanicOperationalEligibilityService.evaluate(mechanicApplication);

    const nextPolicy = MechanicDisciplinaryPolicyService.evaluateNextViolation({
        operationalStatus: operationalState.storedStatus,
        violationCount: operationalState.violationCount,
        ...(mechanicApplication?.suspendedAt !== undefined
            ? { suspendedAt: mechanicApplication.suspendedAt }
            : {}),
        ...(mechanicApplication?.suspendedUntil !== undefined
            ? { suspendedUntil: mechanicApplication.suspendedUntil }
            : {}),
        ...(mechanicApplication?.bannedAt !== undefined
            ? { bannedAt: mechanicApplication.bannedAt }
            : {}),
    });

    const [customerEvidence, mechanicEvidence] = await Promise.all([
        signComplaintAttachments(
            complaint.evidenceAttachments,
            fileStorageService
        ),
        signComplaintAttachments(
            complaint.mechanicResponseEvidence,
            fileStorageService
        ),
    ]);

    let serviceDetails: AdminComplaintDetailDto["serviceDetails"] = null;
    if (complaint.serviceType === "emergency" && emergencyRequest) {
        serviceDetails = {
            titleOrServiceType: emergencyRequest.issueTitle,
            status: emergencyRequest.status,
            ...(emergencyRequest.location.address !== undefined
                ? { address: emergencyRequest.location.address }
                : {}),
            ...(emergencyRequest.createdAt !== undefined
                ? { createdAt: emergencyRequest.createdAt }
                : {}),
        };
    } else if (complaint.serviceType === "scheduled" && booking) {
        serviceDetails = {
            titleOrServiceType: booking.serviceType,
            status: booking.status,
            address: booking.serviceAddress,
            scheduledDate: booking.scheduledDate,
            slot: booking.slot,
            ...(booking.createdAt !== undefined
                ? { createdAt: booking.createdAt }
                : {}),
        };
    }

    let paymentSummary: AdminComplaintDetailDto["paymentSummary"] = null;
    if (complaint.serviceType === "emergency" && emergencyPayment) {
        paymentSummary = {
            status: emergencyPayment.status,
            amount: emergencyPayment.amount,
            currency: emergencyPayment.currency,
            razorpayOrderId: emergencyPayment.razorpayOrderId,
            ...(emergencyPayment.paidAt !== undefined
                ? { paidAt: emergencyPayment.paidAt }
                : {}),
        };
    } else if (complaint.serviceType === "scheduled" && bookingPayment) {
        paymentSummary = {
            status: bookingPayment.status,
            amount: bookingPayment.amount,
            currency: bookingPayment.currency,
            razorpayOrderId: bookingPayment.razorpayOrderId,
            ...(bookingPayment.paidAt !== undefined
                ? { paidAt: bookingPayment.paidAt }
                : {}),
        };
    }

    return {
        id: complaint.id!,
        complaintRef: complaint.complaintRef ?? complaint.id!,
        serviceType: complaint.serviceType,
        originalServiceId: complaint.originalServiceId,
        category: complaint.category,
        description: complaint.description,
        status: complaint.status,
        ...(complaint.assignedAdminId !== undefined
            ? { assignedAdminId: complaint.assignedAdminId }
            : {}),
        ...(assignedAdminUser?.fullName !== undefined
            ? { assignedAdminName: assignedAdminUser.fullName }
            : {}),
        ...(complaint.claimedAt !== undefined
            ? { claimedAt: complaint.claimedAt }
            : {}),
        ...(complaint.responseRequestedAt !== undefined
            ? { responseRequestedAt: complaint.responseRequestedAt }
            : {}),
        ...(complaint.responseRequestNote !== undefined
            ? { responseRequestNote: complaint.responseRequestNote }
            : {}),
        ...(complaint.mechanicResponse !== undefined
            ? { mechanicResponse: complaint.mechanicResponse }
            : {}),
        ...(complaint.mechanicRespondedAt !== undefined
            ? { mechanicRespondedAt: complaint.mechanicRespondedAt }
            : {}),
        ...(complaint.disciplinaryAction !== undefined
            ? { disciplinaryAction: complaint.disciplinaryAction }
            : {}),
        ...(complaint.violationNumber !== undefined
            ? { violationNumber: complaint.violationNumber }
            : {}),
        ...(complaint.suspensionStartedAt !== undefined
            ? { suspensionStartedAt: complaint.suspensionStartedAt }
            : {}),
        ...(complaint.suspensionEndsAt !== undefined
            ? { suspensionEndsAt: complaint.suspensionEndsAt }
            : {}),
        ...(complaint.investigationDecisionReason !== undefined
            ? {
                  investigationDecisionReason:
                      complaint.investigationDecisionReason,
              }
            : {}),
        ...(complaint.reviewingAdminId !== undefined
            ? { reviewingAdminId: complaint.reviewingAdminId }
            : {}),
        ...(reviewingAdminUser?.fullName !== undefined
            ? { reviewingAdminName: reviewingAdminUser.fullName }
            : {}),
        ...(complaint.reviewedAt !== undefined
            ? { reviewedAt: complaint.reviewedAt }
            : {}),
        createdAt: complaint.createdAt ?? new Date(),
        updatedAt: complaint.updatedAt ?? new Date(),
        customer: {
            id: complaint.customerId,
            fullName: customerUser?.fullName ?? "Customer",
            email: customerUser?.email ?? "",
            ...(customerUser?.phoneNumber !== undefined
                ? { phoneNumber: customerUser.phoneNumber }
                : {}),
        },
        mechanic: {
            id: complaint.mechanicId,
            fullName: mechanicUser?.fullName ?? "Mechanic",
            email: mechanicUser?.email ?? "",
            ...(mechanicUser?.phoneNumber !== undefined
                ? { phoneNumber: mechanicUser.phoneNumber }
                : {}),
            applicationStatus: mechanicApplication?.status ?? "unknown",
            effectiveOperationalStatus: operationalState.effectiveStatus,
            storedOperationalStatus: operationalState.storedStatus,
            violationCount: operationalState.violationCount,
            ...(mechanicApplication?.suspendedAt !== undefined
                ? { suspendedAt: mechanicApplication.suspendedAt }
                : {}),
            ...(mechanicApplication?.suspendedUntil !== undefined
                ? { suspendedUntil: mechanicApplication.suspendedUntil }
                : {}),
            ...(mechanicApplication?.bannedAt !== undefined
                ? { bannedAt: mechanicApplication.bannedAt }
                : {}),
            ...(mechanicApplication?.disciplinaryReason !== undefined
                ? { disciplinaryReason: mechanicApplication.disciplinaryReason }
                : {}),
        },
        serviceDetails,
        paymentSummary,
        recommendedAction: {
            nextViolationNumber: nextPolicy.violationNumber,
            action: nextPolicy.action,
            consequenceDescription: nextPolicy.consequenceDescription,
        },
        previousViolations: previousViolations
            .filter((v) => v.id !== complaint.id)
            .map(buildViolationRecordDto),
        customerEvidence,
        mechanicEvidence,
        investigationHistory: complaint.investigationHistory.map((entry) => {
            const actorName = userMap.get(entry.actorId)?.fullName;
            return {
                action: entry.action,
                actorId: entry.actorId,
                ...(actorName !== undefined ? { actorName } : {}),
                actorRole: entry.actorRole,
                ...(entry.note !== undefined ? { note: entry.note } : {}),
                timestamp: entry.timestamp,
            };
        }),
    };
}

