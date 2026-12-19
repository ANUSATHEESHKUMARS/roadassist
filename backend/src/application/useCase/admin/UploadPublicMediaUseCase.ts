import { Media } from "../../../domain/User/entities/Media.js";
import type { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    IUploadPublicMediaUseCase,
    UploadPublicMediaInput,
} from "../../interfaces/admin/IUploadPublicMediaUseCase.js";
import { mapMediaToAdminResponse } from "../../services/MediaUrlSigningHelper.js";
import {
    normalizeMediaAltText,
    validatePublicMediaFile,
    validatePublicMediaPlacement,
} from "../../services/PublicMediaValidationService.js";
import type { MediaResponse } from "../../types/MediaResponse.js";

export class UploadPublicMediaUseCase implements IUploadPublicMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(input: UploadPublicMediaInput): Promise<MediaResponse> {
        const uploadedBy = (input.uploadedBy || "").trim();
        if (!uploadedBy) {
            throw new UnauthorizedError(
                "Authenticated Admin identity is required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const placement = validatePublicMediaPlacement(
            input.slotKey,
            input.page,
            input.section
        );

        const altText = normalizeMediaAltText(input.altText);

        const validatedFile = validatePublicMediaFile({
            buffer: input.buffer,
            mimeType: input.mimeType,
            originalName: input.originalName,
            reportedSizeBytes: input.size,
            placement,
        });

        const existingActive = await this.mediaRepository.findActiveBySlot(
            placement.slotKey
        );
        if (existingActive) {
            throw new ResourceConflictError(
                "An active media item already exists for this placement. Replace or deactivate it first.",
                "MEDIA_SLOT_ALREADY_ACTIVE"
            );
        }

        const folder = `landing/${placement.section}`;
        const fileKey =
            typeof this.fileStorageService.uploadPublicMedia === "function"
                ? await this.fileStorageService.uploadPublicMedia(
                      input.buffer,
                      folder,
                      validatedFile.mimeType,
                      validatedFile.extension
                  )
                : await this.fileStorageService.upload(
                      input.buffer,
                      folder,
                      validatedFile.mimeType
                  );

        try {
            const media = new Media({
                originalName: input.originalName.trim() || `media${validatedFile.extension}`,
                fileKey,
                mimeType: validatedFile.mimeType,
                mediaType: validatedFile.mediaType,
                size: validatedFile.size,
                section: placement.section,
                page: placement.page,
                slotKey: placement.slotKey,
                altText,
                isActive: true,
                uploadedBy,
                version: 0,
            });

            const savedMedia = await this.mediaRepository.create(media);
            return await mapMediaToAdminResponse(
                savedMedia,
                this.fileStorageService
            );
        } catch (error) {
            try {
                await this.fileStorageService.delete(fileKey);
            } catch {
                console.warn("Failed to rollback uploaded public media S3 object", {
                    fileKey,
                });
            }
            throw error;
        }
    }
}

