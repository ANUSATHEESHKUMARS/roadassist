import type { IFileStorageService } from "../../../contracts/IFileStorageService.ts";
import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import { HttpStatusCode } from "../../../enum/httpCodes.ts";
import type { SuperAdminRescanDocumentResultDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IRescanAdminApplicationDocumentUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class RescanAdminApplicationDocumentUseCase
    implements IRescanAdminApplicationDocumentUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly fileStorageService: IFileStorageService,
        private readonly scanEnabled: boolean
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminRescanDocumentResultDTO> {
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

        if (!this.scanEnabled || !this.fileStorageService.copyObjectForRescan) {
            throw new AppError(
                "Controlled malware rescan is unavailable because the S3 scanning provider is not configured",
                503,
                "DOCUMENT_REVIEW_UNAVAILABLE"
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

        const document = await this.documentRepository.findById(
            application.identityDocumentId
        );
        if (
            !document ||
            !document.id ||
            document.uploadStatus !== "attached" ||
            document.attachedApplicationId !== application.id
        ) {
            throw new AppError(
                "Attached identity document record is missing or invalid",
                HttpStatusCode.CONFILCT,
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (document.scanStatus === "infected") {
            throw new AppError(
                "Infected identity documents cannot be re-queued via rescan; ask the applicant to submit a clean document after rejection",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }

        const copyResult = await this.fileStorageService.copyObjectForRescan(
            document.storageKey
        );

        const updated = await this.documentRepository.resetForRescan({
            documentId: document.id,
            ...(copyResult.versionId
                ? { newObjectVersionId: copyResult.versionId }
                : {}),
            ...(copyResult.eTag ? { newObjectETag: copyResult.eTag } : {}),
        });

        if (!updated) {
            throw new NotfoundError(
                "Identity document could not be updated for rescan",
                "IDENTITY_DOCUMENT_NOT_FOUND"
            );
        }

        return {
            applicationId: application.id,
            documentId: updated.id as string,
            scanStatus: updated.scanStatus,
            message:
                "Identity document re-queued for GuardDuty malware scan. Refresh status shortly.",
        };
    }
}

