import type {
    ComplaintCategory,
    ComplaintDecision,
    ComplaintEvidenceAttachment,
    ComplaintServiceType,
    ComplaintStatus,
    DisciplinaryAction,
    MechanicOperationalStatus,
} from "../../../domain/complaint/ComplaintTypes.js";
import type { ComplaintListPagination } from "../../../domain/repositories/IComplaintRepository.js";

export interface ComplaintEvidenceInputDto {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
}

export interface CreateComplaintDto {
    serviceId: string;
    serviceType: ComplaintServiceType;
    category: ComplaintCategory;
    description: string;
    evidenceAttachments?: ComplaintEvidenceInputDto[];
}

export interface UploadedComplaintEvidenceItemDto {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedByRole: "customer" | "mechanic";
    uploadedAt: Date;
}

export interface CustomerComplaintEvidenceViewDto {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedByRole: "customer" | "mechanic";
    uploadedAt: Date;
    signedUrl: string | null;
}

export interface CustomerComplaintSummaryDto {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    mechanicId: string;
    mechanicName: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    description: string;
    disciplinaryAction?: DisciplinaryAction;
    investigationDecisionReason?: string;
    reviewedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface CustomerComplaintDetailDto extends CustomerComplaintSummaryDto {
    evidenceAttachments: CustomerComplaintEvidenceViewDto[];
    responseRequestNote?: string;
    mechanicResponse?: string;
    mechanicRespondedAt?: Date;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
}

export interface MechanicComplaintSummaryDto {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    description: string;
    responseRequestNote?: string;
    responseRequestedAt?: Date;
    hasResponded: boolean;
    mechanicRespondedAt?: Date;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    investigationDecisionReason?: string;
    reviewedAt?: Date;
    createdAt: Date;
}

export interface MechanicComplaintDetailDto extends MechanicComplaintSummaryDto {
    evidenceAttachments: CustomerComplaintEvidenceViewDto[];
    mechanicResponse?: string;
    mechanicResponseEvidence: CustomerComplaintEvidenceViewDto[];
    canRespond: boolean;
}

export interface MechanicViolationRecordDto {
    id: string;
    complaintRef: string;
    category: ComplaintCategory;
    serviceType: ComplaintServiceType;
    violationNumber: number;
    disciplinaryAction: DisciplinaryAction;
    reason?: string;
    reviewedAt?: Date;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
}

export interface MechanicDisciplinaryStatusDto {
    effectiveOperationalStatus: MechanicOperationalStatus;
    storedOperationalStatus: MechanicOperationalStatus;
    violationCount: number;
    suspensionExpired: boolean;
    suspendedAt?: Date;
    suspendedUntil?: Date;
    remainingSuspensionMs?: number;
    bannedAt?: Date;
    disciplinaryReason?: string;
    disciplinaryUpdatedAt?: Date;
    latestViolationRef?: string;
    latestAction?: DisciplinaryAction;
    violations: MechanicViolationRecordDto[];
}

export interface AdminComplaintListItemDto {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    customerId: string;
    customerName: string;
    mechanicId: string;
    mechanicName: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    assignedAdminId?: string;
    assignedAdminName?: string;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    createdAt: Date;
    updatedAt: Date;
}

export interface AdminComplaintListResponseDto {
    items: AdminComplaintListItemDto[];
    stats: {
        total: number;
        pending: number;
        underReview: number;
        awaitingMechanicResponse: number;
        substantiated: number;
        dismissed: number;
    };
    pagination: ComplaintListPagination;
}

export interface AdminComplaintDetailDto {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    category: ComplaintCategory;
    description: string;
    status: ComplaintStatus;
    assignedAdminId?: string;
    assignedAdminName?: string;
    claimedAt?: Date;
    responseRequestedAt?: Date;
    responseRequestNote?: string;
    mechanicResponse?: string;
    mechanicRespondedAt?: Date;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    investigationDecisionReason?: string;
    reviewingAdminId?: string;
    reviewingAdminName?: string;
    reviewedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    customer: {
        id: string;
        fullName: string;
        email: string;
        phoneNumber?: string;
    };
    mechanic: {
        id: string;
        fullName: string;
        email: string;
        phoneNumber?: string;
        applicationStatus: string;
        effectiveOperationalStatus: MechanicOperationalStatus;
        storedOperationalStatus: MechanicOperationalStatus;
        violationCount: number;
        suspendedAt?: Date;
        suspendedUntil?: Date;
        bannedAt?: Date;
        disciplinaryReason?: string;
    };
    serviceDetails: {
        titleOrServiceType: string;
        status: string;
        address?: string;
        scheduledDate?: Date;
        slot?: string;
        createdAt?: Date;
    } | null;
    paymentSummary: {
        status: string;
        amount: number;
        currency: string;
        paidAt?: Date;
        razorpayOrderId?: string;
    } | null;
    recommendedAction: {
        nextViolationNumber: number;
        action: DisciplinaryAction;
        consequenceDescription: string;
    };
    previousViolations: MechanicViolationRecordDto[];
    customerEvidence: CustomerComplaintEvidenceViewDto[];
    mechanicEvidence: CustomerComplaintEvidenceViewDto[];
    investigationHistory: Array<{
        action: string;
        actorId: string;
        actorName?: string;
        actorRole: string;
        note?: string;
        timestamp: Date;
    }>;
}

export interface RequestMechanicResponseDto {
    note?: string;
}

export interface SubmitMechanicResponseDto {
    response: string;
    evidenceAttachments?: ComplaintEvidenceInputDto[];
}

export interface ResolveComplaintDto {
    decision: ComplaintDecision;
    reason: string;
}

export interface ResolveComplaintResponseDto {
    complaint: AdminComplaintDetailDto;
    committedAction?: DisciplinaryAction;
    committedViolationNumber?: number;
    mechanicOperationalStatus: MechanicOperationalStatus;
}

export type PersistedComplaintAttachment = ComplaintEvidenceAttachment;

