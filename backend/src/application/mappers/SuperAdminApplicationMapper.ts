import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import { calculateReapplicationEligibleAt } from "../../domain/adminApplication/AdminApplicationStatus.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import type { IdentityDocumentReviewEvaluation } from "../contracts/IIdentityDocumentVerificationService.ts";
import type {
    SuperAdminApplicationDetailDTO,
    SuperAdminApplicationDetailRecordDTO,
    SuperAdminApplicationSummaryDTO,
} from "../dtos/adminApplication/SuperAdminApplicationDtos.ts";

export class SuperAdminApplicationMapper {
    static toSummaryDto(
        application: AdminApplication,
        now: Date
    ): SuperAdminApplicationSummaryDTO {
        if (!application.id || !application.createdAt || !application.updatedAt) {
            throw new Error(
                "Persisted Admin application must include id, createdAt, and updatedAt"
            );
        }

        const effectiveStatus = application.getEffectiveStatus(now);

        return {
            id: application.id,
            userId: application.userId,
            fullName: application.applicantFullName,
            email: application.applicantEmail,
            phoneNumber: application.applicantPhoneNumber,
            occupation: application.occupation,
            identityDocumentType: application.identityDocumentType,
            status: effectiveStatus,
            storedStatus: application.status,
            submittedAt: application.createdAt,
            ...(application.reviewedAt !== undefined
                ? { reviewedAt: application.reviewedAt }
                : {}),
            ...(application.approvalExpiresAt !== undefined
                ? { approvalExpiresAt: application.approvalExpiresAt }
                : {}),
            ...(application.rejectionReason !== undefined
                ? { rejectionReason: application.rejectionReason }
                : {}),
            ...(application.withdrawnAt !== undefined
                ? { withdrawnAt: application.withdrawnAt }
                : {}),
            updatedAt: application.updatedAt,
        };
    }

    static toDetailRecordDto(
        application: AdminApplication,
        now: Date
    ): SuperAdminApplicationDetailRecordDTO {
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
        const missingApprovalExpiryMetadata =
            application.hasMissingApprovalExpiryMetadata();

        return {
            id: application.id,
            userId: application.userId,
            fullName: application.applicantFullName,
            email: application.applicantEmail,
            phoneNumber: application.applicantPhoneNumber,
            address: application.address,
            occupation: application.occupation,
            ...(application.managementExperience !== undefined
                ? { managementExperience: application.managementExperience }
                : {}),
            motivation: application.motivation,
            status: effectiveStatus,
            storedStatus: application.status,
            termsAccepted: application.termsAccepted,
            termsAcceptedAt: application.termsAcceptedAt,
            termsVersion: application.termsVersion,
            ...(application.reviewedBy !== undefined
                ? { reviewedBy: application.reviewedBy }
                : {}),
            ...(application.reviewedAt !== undefined
                ? { reviewedAt: application.reviewedAt }
                : {}),
            ...(application.rejectionReason !== undefined
                ? { rejectionReason: application.rejectionReason }
                : {}),
            ...(application.approvalExpiresAt !== undefined
                ? { approvalExpiresAt: application.approvalExpiresAt }
                : {}),
            ...(missingApprovalExpiryMetadata
                ? { missingApprovalExpiryMetadata: true }
                : {}),
            ...(application.withdrawnAt !== undefined
                ? { withdrawnAt: application.withdrawnAt }
                : {}),
            ...(nextEligibleAt !== undefined ? { nextEligibleAt } : {}),
            createdAt: application.createdAt,
            updatedAt: application.updatedAt,
        };
    }

    static toDetailResponseDto(
        application: AdminApplication,
        document: AdminIdentityDocument | null,
        evaluation: IdentityDocumentReviewEvaluation,
        now: Date
    ): SuperAdminApplicationDetailDTO {
        return {
            application: SuperAdminApplicationMapper.toDetailRecordDto(
                application,
                now
            ),
            identityDocument: {
                id: document?.id ?? application.identityDocumentId,
                documentType:
                    document?.documentType ?? application.identityDocumentType,
                ...(document?.verifiedMimeType !== undefined
                    ? { verifiedMimeType: document.verifiedMimeType }
                    : {}),
                ...(document?.fileSizeBytes !== undefined
                    ? { fileSizeBytes: document.fileSizeBytes }
                    : {}),
                ...(document?.uploadStatus !== undefined
                    ? { uploadStatus: document.uploadStatus }
                    : {}),
                ...(document?.uploadedAt !== undefined
                    ? { uploadedAt: document.uploadedAt }
                    : {}),
                scanStatus: document?.scanStatus ?? "pending",
                ...(document?.scanProvider !== undefined
                    ? { scanProvider: document.scanProvider }
                    : {}),
                ...(document?.scannedAt !== undefined
                    ? { scannedAt: document.scannedAt }
                    : {}),
                ...(document?.scanFailureReason !== undefined
                    ? { scanFailureReason: document.scanFailureReason }
                    : {}),
                identityVerificationStatus:
                    document?.identityVerificationStatus ?? "pending",
                ...(document?.identityVerifiedBy !== undefined
                    ? { identityVerifiedBy: document.identityVerifiedBy }
                    : {}),
                ...(document?.identityVerifiedAt !== undefined
                    ? { identityVerifiedAt: document.identityVerifiedAt }
                    : {}),
                documentReviewAvailable: evaluation.documentReviewAvailable,
                canApproveApplication: evaluation.canApproveApplication,
                securityNotice: evaluation.reason,
                ...(evaluation.statusCode
                    ? { unavailabilityCode: evaluation.statusCode }
                    : {}),
                ...(evaluation.reviewMode
                    ? { reviewMode: evaluation.reviewMode }
                    : {}),
            },
        };
    }
}

