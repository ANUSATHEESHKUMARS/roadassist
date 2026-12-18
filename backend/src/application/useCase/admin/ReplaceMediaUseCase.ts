import type { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    IReplaceMediaUseCase,
    ReplaceMediaFileInput,
} from "../../interfaces/admin/IReplaceMediaUseCase.js";
import { mapMediaToAdminResponse } from "../../services/MediaUrlSigningHelper.js";
import {
    normalizeMediaAltText,
    validatePublicMediaFile,
    validatePublicMediaPlacement,
} from "../../services/PublicMediaValidationService.js";
import type { MediaResponse } from "../../types/MediaResponse.js";

export class ReplaceMediaUseCase implements IReplaceMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(input: ReplaceMediaFileInput): Promise<MediaResponse> {
        const uploadedBy = (input.uploadedBy || "").trim();
        if (!uploadedBy) {
            throw new UnauthorizedError(
                "Authenticated Admin identity is required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const existing = await this.mediaRepository.findById(input.id);
        if (!existing) {
            throw new NotfoundError("Media not found", "MEDIA_NOT_FOUND");
        }

        if (existing.fileKey.startsWith("mechanics/")) {
            throw new BadRequest(
                "Private mechanic media cannot be replaced via promotional media endpoint",
                "INVALID_MEDIA_TARGET"
            );
        }

        const targetSlotCandidate = input.slotKey?.trim() || existing.slotKey;
        if (!targetSlotCandidate) {
            throw new BadRequest(
                "Assign a valid placement before replacing media file",
                "INVALID_MEDIA_PLACEMENT"
            );
        }

        const placement = validatePublicMediaPlacement(targetSlotCandidate);

        const altText =
            input.altText !== undefined
                ? normalizeMediaAltText(input.altText)
                : existing.altText;

        const validatedFile = validatePublicMediaFile({
            buffer: input.buffer,
            mimeType: input.mimeType,
            originalName: input.originalName,
            reportedSizeBytes: input.size,
            placement,
        });

        if (
            existing.isActive &&
            input.slotKey &&
            input.slotKey.trim() !== existing.slotKey
        ) {
            const conflictingActive =
                await this.mediaRepository.findActiveBySlot(placement.slotKey);
            if (conflictingActive && conflictingActive.id !== existing.id) {
                throw new ResourceConflictError(
                    "An active media item already exists for this placement. Replace or deactivate it first.",
                    "MEDIA_SLOT_ALREADY_ACTIVE"
                );
            }
        }

        const expectedVersion = existing.version;
        const oldFileKey = existing.fileKey;
        const folder = `landing/${placement.section}`;

        const newFileKey =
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

        let updated;
        try {
            updated = await this.mediaRepository.replaceFileWithVersion({
                id: input.id,
                expectedVersion,
                originalName:
                    input.originalName.trim() || `media${validatedFile.extension}`,
                fileKey: newFileKey,
                mimeType: validatedFile.mimeType,
                mediaType: validatedFile.mediaType,
                size: validatedFile.size,
                uploadedBy,
                altText,
                page: placement.page,
                section: placement.section,
                slotKey: placement.slotKey,
            });
        } catch (error) {
            await this.cleanupStorageKeySafely(newFileKey, "rollback");
            throw error;
        }

        if (!updated) {
            await this.cleanupStorageKeySafely(newFileKey, "rollback");
            throw new ResourceConflictError(
                "Media record was modified concurrently; replacement aborted.",
                "MEDIA_CONCURRENT_MODIFICATION"
            );
        }

        if (oldFileKey !== newFileKey) {
            const remainingOldRefs =
                await this.mediaRepository.countByFileKey(oldFileKey);
            if (remainingOldRefs === 0) {
                await this.cleanupStorageKeySafely(oldFileKey, "old-object-cleanup");
            }
        }

        return await mapMediaToAdminResponse(updated, this.fileStorageService);
    }

    private async cleanupStorageKeySafely(
        fileKey: string,
        context: "rollback" | "old-object-cleanup"
    ): Promise<void> {
        try {
            await this.fileStorageService.delete(fileKey);
        } catch {
            console.warn("Promotional media S3 cleanup failed", {
                context,
                fileKey,
            });
        }
    }
}

