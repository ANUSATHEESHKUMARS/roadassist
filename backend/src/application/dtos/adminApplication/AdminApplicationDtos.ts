import type {
    AdminApplicationStatus,
    AdminIdentityDocumentType,
    AdminIdentityScanStatus,
    AdminIdentityUploadStatus,
    AdminIdentityVerificationStatus,
} from "../../../domain/adminApplication/AdminApplicationStatus.ts";
import type { AdminIdentityAllowedMimeType } from "../../../domain/adminApplication/AdminIdentityDocument.ts";

export interface UploadAdminIdentityDocumentDTO {
    userId: string;
    documentType: AdminIdentityDocumentType;
    fileBuffer: Buffer;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
}

export interface UploadAdminIdentityDocumentResponseDTO {
    id: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType: AdminIdentityAllowedMimeType;
    fileSizeBytes: number;
    uploadStatus: AdminIdentityUploadStatus;
    scanStatus: AdminIdentityScanStatus;
    identityVerificationStatus: AdminIdentityVerificationStatus;
    uploadedAt: Date;
}

export interface SubmitAdminApplicationDTO {
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType?: AdminIdentityDocumentType;
    termsAccepted: true;
    termsVersion: string;
}

export interface AdminApplicationResponseDTO {
    id: string;
    status: AdminApplicationStatus;
    fullName: string;
    email: string;
    phoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType: AdminIdentityDocumentType;
    documentUploadStatus?: AdminIdentityUploadStatus;
    termsAcceptedAt: Date;
    termsVersion: string;
    rejectionReason?: string;
    reviewedAt?: Date;
    approvalExpiresAt?: Date;
    withdrawnAt?: Date;
    nextEligibleAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface AdminApplicationHistoryPaginationDTO {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface AdminApplicationHistoryResponseDTO {
    applications: AdminApplicationResponseDTO[];
    pagination: AdminApplicationHistoryPaginationDTO;
}

export interface WithdrawAdminApplicationResponseDTO {
    application: AdminApplicationResponseDTO;
}

export interface AdminIdentityDocumentAccessResponseDTO {
    documentId: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType: AdminIdentityAllowedMimeType;
    accessUrl: string;
    signedUrl: string;
    expiresInSeconds: number;
    expiresAt: Date;
    deliveryMode: "attachment";
}

