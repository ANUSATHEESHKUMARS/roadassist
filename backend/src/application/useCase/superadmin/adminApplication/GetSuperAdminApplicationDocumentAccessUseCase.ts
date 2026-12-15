import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { IIdentityDocumentVerificationService } from "../../../contracts/IIdentityDocumentVerificationService.ts";
import type { SuperAdminApplicationDocumentAccessDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IGetSuperAdminApplicationDocumentAccessUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class GetSuperAdminApplicationDocumentAccessUseCase
    implements IGetSuperAdminApplicationDocumentAccessUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly identityDocumentVerificationService: IIdentityDocumentVerificationService
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminApplicationDocumentAccessDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );

        const applicationId = validateApplicationObjectId(
            rawApplicationId,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const application =
            await this.applicationRepository.findById(applicationId);
        if (!application) {
            throw new NotfoundError(
                "Admin application not found",
                "ADMIN_APPLICATION_NOT_FOUND"
            );
        }

        const document = await this.documentRepository.findById(
            application.identityDocumentId
        );

        if (
            this.identityDocumentVerificationService.issueReviewerDocumentAccess
        ) {
            const access =
                await this.identityDocumentVerificationService.issueReviewerDocumentAccess(
                    document,
                    application
                );
            return {
                available: true,
                documentId: access.documentId,
                documentType: access.documentType,
                verifiedMimeType: access.verifiedMimeType,
                accessUrl: access.accessUrl,
                signedUrl: access.signedUrl,
                expiresInSeconds: access.expiresInSeconds,
                expiresAt: access.expiresAt,
                deliveryMode: access.deliveryMode,
            };
        }

        const evaluation =
            await this.identityDocumentVerificationService.evaluateReviewerDocumentAccess(
                document,
                application
            );

        throw new AppError(
            evaluation.reason,
            503,
            evaluation.statusCode || "DOCUMENT_REVIEW_UNAVAILABLE"
        );
    }
}
