import crypto from "node:crypto";
import type { IAdminDocumentUploadRateLimiter } from "../../contracts/IAdminDocumentUploadRateLimiter.ts";
import type { IFileStorageService } from "../../contracts/IFileStorageService.ts";
import type { ILogger } from "../../contracts/ILogger.ts";
import {
    AdminIdentityDocument,
    buildAdminIdentityStorageFolder,
    sanitizeOriginalDocumentFileName,
} from "../../../domain/adminApplication/AdminIdentityDocument.ts";
import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import type {
    UploadAdminIdentityDocumentDTO,
    UploadAdminIdentityDocumentResponseDTO,
} from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import type { IUploadAdminIdentityDocumentUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { AdminApplicationMapper } from "../../mappers/AdminApplicationMapper.ts";
import type { AdminIdentityScanConfig } from "../../constants/adminApplicationConfig.ts";
import {
    assertAccountStatusActive,
    assertApplicantOnboardingEligibility,
    assertIdentityVerificationSubmissionAllowed,
    assertNoActiveOrCooldownBlocks,
} from "../../services/AdminApplicantEligibilityPolicy.ts";
import { validateIdentityDocumentFile } from "../../services/IdentityDocumentSignatureValidator.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
    validateIdentityDocumentTypeInput,
} from "../../validators/AdminApplicationValidator.ts";

export class UploadAdminIdentityDocumentUseCase
    implements IUploadAdminIdentityDocumentUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly fileStorageService: IFileStorageService,
        private readonly uploadRateLimiter: IAdminDocumentUploadRateLimiter,
        private readonly identityScanConfig: AdminIdentityScanConfig,
        private readonly logger?: ILogger,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        input: UploadAdminIdentityDocumentDTO
    ): Promise<UploadAdminIdentityDocumentResponseDTO> {
        const userId = validateApplicationObjectId(
            input.userId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const now = this.clock();

        const account = assertAccountStatusActive(
            await this.userRepository.findById(userId)
        );
        assertApplicantOnboardingEligibility(account);
        assertIdentityVerificationSubmissionAllowed(
            userId,
            this.identityScanConfig
        );
        await assertNoActiveOrCooldownBlocks(
            userId,
            this.applicationRepository,
            now
        );

        await this.uploadRateLimiter.consumeAttempt(userId, now);

        const documentType = validateIdentityDocumentTypeInput(
            input.documentType
        );
        const verifiedMimeType = validateIdentityDocumentFile({
            buffer: input.fileBuffer,
            mimeType: input.mimeType,
            originalFileName: input.originalFileName,
            reportedSizeBytes: input.sizeBytes,
        });

        const documentUuid = crypto.randomUUID();
        const storageFolder = buildAdminIdentityStorageFolder(
            userId,
            documentUuid
        );
        const sanitizedOriginalName = sanitizeOriginalDocumentFileName(
            input.originalFileName
        );

        let storageKey: string;
        let objectVersionId: string | undefined;
        let objectETag: string | undefined;

        if (this.fileStorageService.uploadPrivateAttachment) {
            const uploaded = await this.fileStorageService.uploadPrivateAttachment(
                input.fileBuffer,
                storageFolder,
                verifiedMimeType,
                sanitizedOriginalName
            );
            storageKey = uploaded.storageKey;
            objectVersionId = uploaded.versionId;
            objectETag = uploaded.eTag;
        } else {
            storageKey = await this.fileStorageService.upload(
                input.fileBuffer,
                storageFolder,
                verifiedMimeType
            );
        }

        let documentEntity: AdminIdentityDocument;
        try {
            documentEntity = new AdminIdentityDocument({
                userId,
                documentType,
                storageKey,
                originalFileName: sanitizedOriginalName,
                verifiedMimeType,
                fileSizeBytes: input.fileBuffer.length,
                uploadStatus: "uploaded",
                attachedApplicationId: null,
                uploadedAt: now,
                scanStatus: "pending",
                identityVerificationStatus: "pending",
                ...(objectVersionId ? { objectVersionId } : {}),
                ...(objectETag ? { objectETag } : {}),
            });
        } catch (error: unknown) {
            await this.cleanupUploadedObjectSafely(storageKey, userId);
            translateAdminApplicationDomainError(error);
        }

        try {
            const persisted =
                await this.documentRepository.create(documentEntity);
            return AdminApplicationMapper.toUploadResponseDto(persisted);
        } catch (error: unknown) {
            await this.cleanupUploadedObjectSafely(storageKey, userId);
            throw error;
        }
    }

    private async cleanupUploadedObjectSafely(
        storageKey: string,
        userId: string
    ): Promise<void> {
        try {
            await this.fileStorageService.delete(storageKey);
        } catch (cleanupError: unknown) {
            this.logger?.error(
                "Compensating S3 delete failed after Admin identity document persistence error",
                {
                    userId,
                    reason:
                        cleanupError instanceof Error
                            ? cleanupError.name
                            : "UNKNOWN_ERROR",
                }
            );
        }
    }
}

