import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { BadRequest } from "../../../../shared/errors/BadRequestError.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { IIdentityDocumentVerificationService } from "../../../contracts/IIdentityDocumentVerificationService.ts";
import type { SuperAdminIdentityVerificationResultDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import { HttpStatusCode } from "../../../enum/httpCodes.ts";
import type { IVerifyAdminApplicationIdentityUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
} from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class VerifyAdminApplicationIdentityUseCase
    implements IVerifyAdminApplicationIdentityUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly identityDocumentVerificationService: IIdentityDocumentVerificationService,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawBody: unknown
    ): Promise<SuperAdminIdentityVerificationResultDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const reviewer = assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );
        const reviewerId = reviewer.userId as string;

        const applicationId = validateApplicationObjectId(
            rawApplicationId,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const body =
            typeof rawBody === "object" && rawBody !== null && !Array.isArray(rawBody)
                ? (rawBody as Record<string, unknown>)
                : null;
        if (!body || body.decision !== "verified") {
            throw new BadRequest(
                "Explicit confirmation decision 'verified' is required",
                "INVALID_IDENTITY_VERIFICATION_DECISION"
            );
        }

        const application =
            await this.applicationRepository.findById(applicationId);
        if (!application || !application.id) {
            throw new NotfoundError(
                "Admin application not found",
                "ADMIN_APPLICATION_NOT_FOUND"
            );
        }

        const now = this.clock();
        const effectiveStatus = application.getEffectiveStatus(now);
        if (effectiveStatus !== "pending") {
            throw new AppError(
                `Cannot verify identity for application in '${effectiveStatus}' status`,
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        const initialDoc = await this.documentRepository.findById(
            application.identityDocumentId
        );
        const evaluation =
            await this.identityDocumentVerificationService.evaluateReviewerDocumentAccess(
                initialDoc,
                application
            );

        if (!evaluation.documentReviewAvailable) {
            throw new AppError(
                evaluation.reason,
                evaluation.statusCode === "DOCUMENT_REVIEW_UNAVAILABLE" ? 503 : HttpStatusCode.CONFILCT,
                evaluation.statusCode || "DOCUMENT_REVIEW_UNAVAILABLE"
            );
        }

        const latestDoc = await this.documentRepository.findById(
            application.identityDocumentId
        );
        if (!latestDoc || !latestDoc.id) {
            throw new NotfoundError(
                "Identity document not found",
                "IDENTITY_DOCUMENT_NOT_FOUND"
            );
        }

        const requireCleanScan =
            (evaluation.reviewMode ??
                this.identityDocumentVerificationService.reviewMode) !==
            "manual";

        try {
            latestDoc.markIdentityVerified(reviewerId, now, {
                requireCleanScan,
            });
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        const updatedDoc = await this.documentRepository.markIdentityVerified({
            documentId: latestDoc.id,
            applicationId: application.id,
            reviewerId,
            verifiedAt: now,
            requireCleanScan,
            ...(latestDoc.objectVersionId
                ? { expectedObjectVersionId: latestDoc.objectVersionId }
                : {}),
        });

        if (!updatedDoc) {
            throw new AppError(
                "Identity document security state changed concurrently and could not be verified. Please refresh and retry",
                HttpStatusCode.CONFILCT,
                "IDENTITY_VERIFICATION_CONFLICT"
            );
        }

        return {
            applicationId: application.id,
            documentId: updatedDoc.id as string,
            identityVerificationStatus: updatedDoc.identityVerificationStatus,
            identityVerifiedBy: updatedDoc.identityVerifiedBy ?? reviewerId,
            identityVerifiedAt: updatedDoc.identityVerifiedAt ?? now,
            canApproveApplication: updatedDoc.isIdentityVerified(),
        };
    }
}

