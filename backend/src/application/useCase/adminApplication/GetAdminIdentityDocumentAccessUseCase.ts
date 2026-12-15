import type { IFileStorageService } from "../../contracts/IFileStorageService.ts";
import type { IIdentityDocumentVerificationService } from "../../contracts/IIdentityDocumentVerificationService.ts";
import type { IAdminIdentityDocumentRepository } from "../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { NotfoundError } from "../../../shared/errors/NotFoundError.ts";
import { ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS } from "../../constants/adminApplicationConfig.ts";
import type { AdminIdentityDocumentAccessResponseDTO } from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import type { IGetAdminIdentityDocumentAccessUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { assertAccountStatusActive } from "../../services/AdminApplicantEligibilityPolicy.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";
import { HttpStatusCode } from "../../enum/httpCodes.ts";

export class GetAdminIdentityDocumentAccessUseCase
    implements IGetAdminIdentityDocumentAccessUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly fileStorageService: IFileStorageService,
        private readonly clock: () => Date = () => new Date(),
        private readonly identityDocumentVerificationService?: IIdentityDocumentVerificationService
    ) {}

    async execute(
        rawUserId: string,
        rawDocumentId: string
    ): Promise<AdminIdentityDocumentAccessResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const documentId = validateApplicationObjectId(
            rawDocumentId,
            "identity document ID",
            "INVALID_IDENTITY_DOCUMENT"
        );

        assertAccountStatusActive(await this.userRepository.findById(userId));

        const document = await this.documentRepository.findOwnedDocument(
            documentId,
            userId
        );
        if (!document || !document.id) {
            throw new NotfoundError(
                "Identity document not found",
                "IDENTITY_DOCUMENT_NOT_FOUND"
            );
        }

        if (document.uploadStatus === "failed") {
            throw new BadRequest(
                "Failed identity document upload cannot be accessed",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (this.identityDocumentVerificationService?.issueOwnerDocumentAccess) {
            const access =
                await this.identityDocumentVerificationService.issueOwnerDocumentAccess(
                    document
                );
            return {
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

        if (!document.isScanClean()) {
            throw new AppError(
                "Identity document cannot be accessed before passing security malware screening",
                HttpStatusCode.CONFILCT,
                document.scanStatus === "infected"
                    ? "IDENTITY_DOCUMENT_INFECTED"
                    : document.scanStatus === "failed"
                      ? "IDENTITY_DOCUMENT_SCAN_FAILED"
                      : "IDENTITY_DOCUMENT_SCAN_PENDING"
            );
        }

        const signedUrl = this.fileStorageService.getSignedAttachmentUrl
            ? await this.fileStorageService.getSignedAttachmentUrl({
                  fileKey: document.storageKey,
                  expiresInSeconds: ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS,
                  fileName: document.originalFileName,
                  contentType: document.verifiedMimeType,
                  ...(document.objectVersionId
                      ? { versionId: document.objectVersionId }
                      : {}),
              })
            : await this.fileStorageService.getUrl(
                  document.storageKey,
                  ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS
              );

        const now = this.clock();
        const expiresAt = new Date(
            now.getTime() + ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS * 1000
        );

        return {
            documentId: document.id,
            documentType: document.documentType,
            verifiedMimeType: document.verifiedMimeType,
            accessUrl: signedUrl,
            signedUrl,
            expiresInSeconds: ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS,
            expiresAt,
            deliveryMode: "attachment",
        };
    }
}
