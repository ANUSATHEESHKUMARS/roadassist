import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { MechanicApplication } from "../../../domain/User/entities/MechanicApplication.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    IGetMechanicApplicationDocumentUrlUseCase,
    MechanicApplicationDocumentViewDto,
} from "../../interfaces/mechanic/IGetMechanicApplicationDocumentUrlUseCase.js";

const SHORT_LIVED_DOCUMENT_TTL_SECONDS = 300;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const SUPPORTED_PREVIEW_MIME_TYPES: ReadonlySet<string> = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/avif",
]);

export function isSupportedDocumentPreviewMimeType(mimeType: string): boolean {
    const normalized = typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
    return SUPPORTED_PREVIEW_MIME_TYPES.has(normalized);
}

export class GetMechanicApplicationDocumentUrlUseCase
    implements IGetMechanicApplicationDocumentUrlUseCase
{
    constructor(
        private readonly applicationRepository: IMechanicApplicationRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async executeForAdmin(
        applicationId: string,
        documentType: string
    ): Promise<MechanicApplicationDocumentViewDto> {
        const trimmedAppId =
            typeof applicationId === "string" ? applicationId.trim() : "";
        if (!OBJECT_ID_REGEX.test(trimmedAppId)) {
            throw new BadRequest(
                "Invalid mechanic application ID",
                "INVALID_APPLICATION_ID"
            );
        }

        const application =
            await this.applicationRepository.findById(trimmedAppId);
        if (!application) {
            throw new NotfoundError("Mechanic application not found");
        }

        return this.buildSignedDocumentResponse(application, documentType);
    }

    async executeForApplicant(
        userId: string,
        documentType: string
    ): Promise<MechanicApplicationDocumentViewDto> {
        const trimmedUserId = typeof userId === "string" ? userId.trim() : "";
        if (!trimmedUserId) {
            throw new ForbiddenError("Authentication required");
        }

        const application =
            await this.applicationRepository.findByUserId(trimmedUserId);
        if (!application) {
            throw new NotfoundError("Mechanic application not found");
        }

        if (application.userId !== trimmedUserId) {
            throw new ForbiddenError(
                "You are not authorized to access this document"
            );
        }

        return this.buildSignedDocumentResponse(application, documentType);
    }

    private async buildSignedDocumentResponse(
        application: MechanicApplication,
        rawDocumentType: string
    ): Promise<MechanicApplicationDocumentViewDto> {
        const documentType =
            typeof rawDocumentType === "string" ? rawDocumentType.trim() : "";
        if (!documentType) {
            throw new BadRequest(
                "Valid document type is required",
                "INVALID_DOCUMENT_TYPE"
            );
        }

        const targetDoc = application.documents.find(
            (doc) => doc.documentType === documentType
        );
        if (!targetDoc || !targetDoc.fileKey?.trim()) {
            throw new NotfoundError(
                "Submitted document not found for this application"
            );
        }

        const url = await this.fileStorageService.getUrl(
            targetDoc.fileKey,
            SHORT_LIVED_DOCUMENT_TTL_SECONDS
        );

        return {
            applicationId: application.id ?? "",
            documentType: targetDoc.documentType,
            originalName: targetDoc.originalName,
            mimeType: targetDoc.mimeType,
            verificationStatus: targetDoc.verificationStatus,
            ...(targetDoc.rejectionReason !== undefined && {
                rejectionReason: targetDoc.rejectionReason,
            }),
            ...(targetDoc.reviewedBy !== undefined && {
                reviewedBy: targetDoc.reviewedBy,
            }),
            ...(targetDoc.reviewedAt !== undefined && {
                reviewedAt: targetDoc.reviewedAt,
            }),
            ...(targetDoc.uploadedAt !== undefined && {
                uploadedAt: targetDoc.uploadedAt,
            }),
            previewSupported: isSupportedDocumentPreviewMimeType(
                targetDoc.mimeType
            ),
            url,
            expiresInSeconds: SHORT_LIVED_DOCUMENT_TTL_SECONDS,
        };
    }
}

