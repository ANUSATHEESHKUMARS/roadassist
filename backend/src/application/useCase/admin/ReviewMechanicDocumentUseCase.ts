import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import {
    MechanicApplication,
    type MechanicDocumentStatus,
} from "../../../domain/User/entities/MechanicApplication.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import type { ReviewMechanicDocumentDto } from "../../dtos/admin/ReviewMechanicDocumentDto.js";
import type { IReviewMechanicDocumentUseCase } from "../../interfaces/admin/IReviewMechanicDocumentUseCase.js";

export class ReviewMechanicDocumentUseCase
    implements IReviewMechanicDocumentUseCase
{
    constructor(
        private readonly applicationRepository: IMechanicApplicationRepository
    ) {}

    async execute(
        applicationId: string,
        documentType: string,
        adminId: string,
        dto: ReviewMechanicDocumentDto
    ): Promise<MechanicApplication> {
        const normalizedDecision: MechanicDocumentStatus | null =
            dto.decision === "verified" || dto.decision === "approved"
                ? "verified"
                : dto.decision === "rejected"
                  ? "rejected"
                  : null;

        if (!normalizedDecision) {
            throw new BadRequest(
                "Invalid document review decision",
                "INVALID_REVIEW_DECISION"
            );
        }

        const rejectionReason = dto.rejectionReason?.trim();
        if (normalizedDecision === "rejected" && !rejectionReason) {
            throw new BadRequest(
                "Rejection reason is required",
                "REJECTION_REASON_REQUIRED"
            );
        }

        const trimmedDocType =
            typeof documentType === "string" ? documentType.trim() : "";
        if (!trimmedDocType) {
            throw new BadRequest(
                "Valid document type is required",
                "INVALID_DOCUMENT_TYPE"
            );
        }

        const application =
            await this.applicationRepository.findById(applicationId);
        if (!application) {
            throw new BadRequest(
                "Mechanic application not found",
                "APPLICATION_NOT_FOUND"
            );
        }

        if (!application.id) {
            throw new BadRequest(
                "Application ID is missing",
                "APPLICATION_ID_MISSING"
            );
        }

        if (
            application.status !== "pending" &&
            application.status !== "under_review"
        ) {
            throw new ConflictError(
                "This application cannot be reviewed in its current status",
                "APPLICATION_NOT_REVIEWABLE"
            );
        }

        const targetDoc = application.documents.find(
            (doc) => doc.documentType === trimmedDocType
        );
        if (!targetDoc) {
            throw new BadRequest(
                "Selected document does not belong to this application",
                "DOCUMENT_NOT_FOUND"
            );
        }

        if (targetDoc.verificationStatus !== "pending") {
            throw new ConflictError(
                "This document has already been reviewed",
                "DOCUMENT_ALREADY_REVIEWED"
            );
        }

        const reviewedAt = new Date();
        const updatedDocuments = application.documents.map((doc) => {
            if (doc.documentType !== trimmedDocType) {
                return doc;
            }
            return {
                documentType: doc.documentType,
                fileKey: doc.fileKey,
                originalName: doc.originalName,
                mimeType: doc.mimeType,
                verificationStatus: normalizedDecision,
                reviewedBy: adminId,
                reviewedAt,
                ...(doc.uploadedAt !== undefined && {
                    uploadedAt: doc.uploadedAt,
                }),
                ...(normalizedDecision === "rejected" && {
                    rejectionReason: rejectionReason!,
                }),
            };
        });

        const updatedApplication = new MechanicApplication({
            id: application.id,
            userId: application.userId,
            status: application.status,
            specializations: application.specializations,
            supportedVehicleTypes: application.supportedVehicleTypes,
            serviceOffered: application.serviceOffered,
            documents: updatedDocuments,
            ...(application.profilePhotoKey !== undefined && {
                profilePhotoKey: application.profilePhotoKey,
            }),
            ...(application.experienceYears !== undefined && {
                experienceYears: application.experienceYears,
            }),
            ...(application.professionalDescription !== undefined && {
                professionalDescription: application.professionalDescription,
            }),
            ...(application.serviceModel !== undefined && {
                serviceModel: application.serviceModel,
            }),
            ...(application.serviceAddress !== undefined && {
                serviceAddress: application.serviceAddress,
            }),
            ...(application.pincode !== undefined && {
                pincode: application.pincode,
            }),
            ...(application.latitude !== undefined && {
                latitude: application.latitude,
            }),
            ...(application.longitude !== undefined && {
                longitude: application.longitude,
            }),
            ...(application.locationSource !== undefined && {
                locationSource: application.locationSource,
            }),
            ...(application.serviceRadiusKm !== undefined && {
                serviceRadiusKm: application.serviceRadiusKm,
            }),
            ...(application.workshopName !== undefined && {
                workshopName: application.workshopName,
            }),
            ...(application.workshopAddress !== undefined && {
                workshopAddress: application.workshopAddress,
            }),
            ...(application.workshopLatitude !== undefined && {
                workshopLatitude: application.workshopLatitude,
            }),
            ...(application.workshopLongitude !== undefined && {
                workshopLongitude: application.workshopLongitude,
            }),
            ...(application.workshopLocationSource !== undefined && {
                workshopLocationSource: application.workshopLocationSource,
            }),
            ...(application.submittedAt !== undefined && {
                submittedAt: application.submittedAt,
            }),
            ...(application.reviewedBy !== undefined && {
                reviewedBy: application.reviewedBy,
            }),
            ...(application.reviewedAt !== undefined && {
                reviewedAt: application.reviewedAt,
            }),
            ...(application.reviewReason !== undefined && {
                reviewReason: application.reviewReason,
            }),
            ...(application.createdAt !== undefined && {
                createdAt: application.createdAt,
            }),
            updatedAt: reviewedAt,
        });

        const saved = await this.applicationRepository.update(
            application.id,
            updatedApplication
        );
        if (!saved) {
            throw new BadRequest(
                "Failed to update document verification status",
                "DOCUMENT_REVIEW_FAILED"
            );
        }

        return saved;
    }
}

