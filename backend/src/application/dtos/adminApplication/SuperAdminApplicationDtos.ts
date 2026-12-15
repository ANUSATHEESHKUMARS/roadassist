import type {
    AdminApplicationStatus,
    AdminIdentityDocumentType,
    AdminIdentityScanStatus,
    AdminIdentityUploadStatus,
    AdminIdentityVerificationStatus,
} from "../../../domain/adminApplication/AdminApplicationStatus.ts";
import type { IdentityVerificationReviewMode } from "../../contracts/IIdentityDocumentVerificationService.ts";
import type { AdminIdentityAllowedMimeType } from "../../../domain/adminApplication/AdminIdentityDocument.ts";
import type {
    AdminApplicationReviewFilterStatus,
    AdminApplicationSortOrder,
} from "../../../domain/repositories/IAdminApplicationRepository.ts";

export type SuperAdminApplicationSortField =
    | "createdAt"
    | "reviewedAt"
    | "status"
    | "fullName";

export interface SuperAdminApplicationListQueryDTO {
    page: number;
    limit: number;
    search?: string;
    status: AdminApplicationReviewFilterStatus;
    sortBy: SuperAdminApplicationSortField;
    sortOrder: AdminApplicationSortOrder;
}

export interface SuperAdminApplicationSummaryDTO {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    occupation: string;
    identityDocumentType: AdminIdentityDocumentType;
    status: AdminApplicationStatus;
    storedStatus: AdminApplicationStatus;
    submittedAt: Date;
    reviewedAt?: Date;
    approvalExpiresAt?: Date;
    rejectionReason?: string;
    withdrawnAt?: Date;
    updatedAt: Date;
}

export interface SuperAdminApplicationPaginationDTO {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface SuperAdminApplicationListResponseDTO {
    applications: SuperAdminApplicationSummaryDTO[];
    pagination: SuperAdminApplicationPaginationDTO;
}

export interface SuperAdminApplicationStatsDTO {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    withdrawn: number;
    expired: number;
}

export interface SuperAdminIdentityDocumentMetadataDTO {
    id: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType?: AdminIdentityAllowedMimeType;
    fileSizeBytes?: number;
    uploadStatus?: AdminIdentityUploadStatus;
    uploadedAt?: Date;
    scanStatus: AdminIdentityScanStatus;
    scanProvider?: string;
    scannedAt?: Date;
    scanFailureReason?: string;
    identityVerificationStatus: AdminIdentityVerificationStatus;
    identityVerifiedBy?: string;
    identityVerifiedAt?: Date;
    documentReviewAvailable: boolean;
    canApproveApplication: boolean;
    securityNotice: string;
    unavailabilityCode?: string;
    reviewMode?: IdentityVerificationReviewMode;
}

export interface SuperAdminApplicationDetailRecordDTO {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    status: AdminApplicationStatus;
    storedStatus: AdminApplicationStatus;
    termsAccepted: true;
    termsAcceptedAt: Date;
    termsVersion: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    rejectionReason?: string;
    approvalExpiresAt?: Date;
    missingApprovalExpiryMetadata?: boolean;
    withdrawnAt?: Date;
    nextEligibleAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface SuperAdminApplicationDetailDTO {
    application: SuperAdminApplicationDetailRecordDTO;
    identityDocument: SuperAdminIdentityDocumentMetadataDTO;
}

export interface SuperAdminApplicationHistoryResponseDTO {
    applicationId: string;
    applicantId: string;
    applications: SuperAdminApplicationSummaryDTO[];
    pagination: SuperAdminApplicationPaginationDTO;
}

export interface SuperAdminApplicationDocumentAccessDTO {
    available: boolean;
    documentId: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType?: AdminIdentityAllowedMimeType;
    accessUrl?: string;
    signedUrl?: string;
    expiresInSeconds?: number;
    expiresAt?: Date;
    deliveryMode?: "attachment";
    reasonCode?: string;
    reason?: string;
}

export interface VerifyAdminApplicationIdentityInputDTO {
    decision: "verified";
}

export interface SuperAdminIdentityVerificationResultDTO {
    applicationId: string;
    documentId: string;
    identityVerificationStatus: AdminIdentityVerificationStatus;
    identityVerifiedBy: string;
    identityVerifiedAt: Date;
    canApproveApplication: boolean;
}

export interface SuperAdminRescanDocumentResultDTO {
    applicationId: string;
    documentId: string;
    scanStatus: AdminIdentityScanStatus;
    message: string;
}

export interface RejectAdminApplicationInputDTO {
    reason: string;
}

export interface SuperAdminApplicationReviewResultDTO {
    application: SuperAdminApplicationDetailRecordDTO;
}

