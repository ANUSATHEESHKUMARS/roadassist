import {
    AdminApplication,
} from "../../domain/adminApplication/AdminApplication.ts";
import {
    calculateReapplicationEligibleAt,
    type AdminApplicationStatus,
    type AdminIdentityDocumentType,
    type AdminIdentityScanStatus,
    type AdminIdentityUploadStatus,
    type AdminIdentityVerificationStatus,
} from "../../domain/adminApplication/AdminApplicationStatus.ts";
import {
    AdminIdentityDocument,
    type AdminIdentityAllowedMimeType,
} from "../../domain/adminApplication/AdminIdentityDocument.ts";
import type {
    AdminApplicationResponseDTO,
    UploadAdminIdentityDocumentResponseDTO,
} from "../dtos/adminApplication/AdminApplicationDtos.ts";

export interface AdminIdentityDocumentPersistenceRecord {
    _id: { toString(): string };
    userId: { toString(): string } | string;
    documentType: AdminIdentityDocumentType;
    storageKey: string;
    originalFileName: string;
    verifiedMimeType: AdminIdentityAllowedMimeType;
    fileSizeBytes: number;
    uploadStatus: AdminIdentityUploadStatus;
    attachedApplicationId?: { toString(): string } | string | null;
    uploadedAt: Date;
    scanStatus?: AdminIdentityScanStatus;
    scanProvider?: string | null;
    scanReference?: string | null;
    scanFailureReason?: string | null;
    scannedAt?: Date | null;
    objectVersionId?: string | null;
    objectETag?: string | null;
    identityVerificationStatus?: AdminIdentityVerificationStatus;
    identityVerifiedBy?: { toString(): string } | string | null;
    identityVerifiedAt?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface AdminApplicationPersistenceRecord {
    _id: { toString(): string };
    userId: { toString(): string } | string;
    applicantFullName: string;
    applicantEmail: string;
    applicantPhoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string | null;
    motivation: string;
    identityDocumentId: { toString(): string } | string;
    identityDocumentType: AdminIdentityDocumentType;
    termsAccepted: true;
    termsAcceptedAt: Date;
    termsVersion: string;
    status: AdminApplicationStatus;
    rejectionReason?: string | null;
    reviewedBy?: { toString(): string } | string | null;
    reviewedAt?: Date | null;
    approvalExpiresAt?: Date | null;
    withdrawnAt?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
}

function toIdString(value: { toString(): string } | string): string {
    return typeof value === "string" ? value : value.toString();
}

export class AdminApplicationMapper {
    static documentToEntity(
        record: AdminIdentityDocumentPersistenceRecord
    ): AdminIdentityDocument {
        return new AdminIdentityDocument({
            id: record._id.toString(),
            userId: toIdString(record.userId),
            documentType: record.documentType,
            storageKey: record.storageKey,
            originalFileName: record.originalFileName,
            verifiedMimeType: record.verifiedMimeType,
            fileSizeBytes: record.fileSizeBytes,
            uploadStatus: record.uploadStatus,
            attachedApplicationId:
                record.attachedApplicationId != null
                    ? toIdString(record.attachedApplicationId)
                    : null,
            uploadedAt: record.uploadedAt,
            scanStatus: record.scanStatus ?? "pending",
            ...(record.scanProvider != null
                ? { scanProvider: record.scanProvider }
                : {}),
            ...(record.scanReference != null
                ? { scanReference: record.scanReference }
                : {}),
            ...(record.scanFailureReason != null
                ? { scanFailureReason: record.scanFailureReason }
                : {}),
            ...(record.scannedAt != null
                ? { scannedAt: record.scannedAt }
                : {}),
            ...(record.objectVersionId != null
                ? { objectVersionId: record.objectVersionId }
                : {}),
            ...(record.objectETag != null
                ? { objectETag: record.objectETag }
                : {}),
            identityVerificationStatus:
                record.identityVerificationStatus ?? "pending",
            ...(record.identityVerifiedBy != null
                ? { identityVerifiedBy: toIdString(record.identityVerifiedBy) }
                : {}),
            ...(record.identityVerifiedAt != null
                ? { identityVerifiedAt: record.identityVerifiedAt }
                : {}),
            ...(record.createdAt !== undefined
                ? { createdAt: record.createdAt }
                : {}),
            ...(record.updatedAt !== undefined
                ? { updatedAt: record.updatedAt }
                : {}),
        });
    }

    static toUploadResponseDto(
        document: AdminIdentityDocument
    ): UploadAdminIdentityDocumentResponseDTO {
        if (!document.id) {
            throw new Error("Persisted identity document must include id");
        }

        return {
            id: document.id,
            documentType: document.documentType,
            verifiedMimeType: document.verifiedMimeType,
            fileSizeBytes: document.fileSizeBytes,
            uploadStatus: document.uploadStatus,
            scanStatus: document.scanStatus,
            identityVerificationStatus: document.identityVerificationStatus,
            uploadedAt: document.uploadedAt,
        };
    }

    static applicationToEntity(
        record: AdminApplicationPersistenceRecord
    ): AdminApplication {
        return new AdminApplication({
            id: record._id.toString(),
            userId: toIdString(record.userId),
            applicantFullName: record.applicantFullName,
            applicantEmail: record.applicantEmail,
            applicantPhoneNumber: record.applicantPhoneNumber,
            address: record.address,
            occupation: record.occupation,
            ...(record.managementExperience != null
                ? { managementExperience: record.managementExperience }
                : {}),
            motivation: record.motivation,
            identityDocumentId: toIdString(record.identityDocumentId),
            identityDocumentType: record.identityDocumentType,
            termsAccepted: record.termsAccepted,
            termsAcceptedAt: record.termsAcceptedAt,
            termsVersion: record.termsVersion,
            status: record.status,
            ...(record.rejectionReason != null
                ? { rejectionReason: record.rejectionReason }
                : {}),
            ...(record.reviewedBy != null
                ? { reviewedBy: toIdString(record.reviewedBy) }
                : {}),
            ...(record.reviewedAt != null
                ? { reviewedAt: record.reviewedAt }
                : {}),
            ...(record.approvalExpiresAt != null
                ? { approvalExpiresAt: record.approvalExpiresAt }
                : {}),
            ...(record.withdrawnAt != null
                ? { withdrawnAt: record.withdrawnAt }
                : {}),
            ...(record.createdAt !== undefined
                ? { createdAt: record.createdAt }
                : {}),
            ...(record.updatedAt !== undefined
                ? { updatedAt: record.updatedAt }
                : {}),
        });
    }

    static toResponseDto(
        application: AdminApplication,
        documentUploadStatus?: AdminIdentityUploadStatus,
        now: Date = new Date()
    ): AdminApplicationResponseDTO {
        if (!application.id || !application.createdAt || !application.updatedAt) {
            throw new Error(
                "Persisted Admin application must include id, createdAt, and updatedAt"
            );
        }

        const effectiveStatus = application.getEffectiveStatus(now);
        const rejectedAt = application.getEffectiveRejectionTimestamp();
        const nextEligibleAt = rejectedAt
            ? calculateReapplicationEligibleAt(rejectedAt)
            : undefined;

        return {
            id: application.id,
            status: effectiveStatus,
            fullName: application.applicantFullName,
            email: application.applicantEmail,
            phoneNumber: application.applicantPhoneNumber,
            address: application.address,
            occupation: application.occupation,
            ...(application.managementExperience !== undefined
                ? { managementExperience: application.managementExperience }
                : {}),
            motivation: application.motivation,
            identityDocumentId: application.identityDocumentId,
            identityDocumentType: application.identityDocumentType,
            ...(documentUploadStatus !== undefined
                ? { documentUploadStatus }
                : {}),
            termsAcceptedAt: application.termsAcceptedAt,
            termsVersion: application.termsVersion,
            ...(application.rejectionReason !== undefined
                ? { rejectionReason: application.rejectionReason }
                : {}),
            ...(application.reviewedAt !== undefined
                ? { reviewedAt: application.reviewedAt }
                : {}),
            ...(application.approvalExpiresAt !== undefined
                ? { approvalExpiresAt: application.approvalExpiresAt }
                : {}),
            ...(application.withdrawnAt !== undefined
                ? { withdrawnAt: application.withdrawnAt }
                : {}),
            ...(nextEligibleAt !== undefined ? { nextEligibleAt } : {}),
            createdAt: application.createdAt,
            updatedAt: application.updatedAt,
        };
    }
}

