import type { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../../shared/errors/ResourceConflictError.js";
import {
    getMediaPlacement,
    isMediaTypeAllowedForPlacement,
    type MediaPage,
    type MediaSlotKey,
} from "../../constants/mediaPlacements.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    IUpdateMediaUseCase,
    UpdateMediaMetadataInput,
} from "../../interfaces/admin/IUpdateMediaUseCase.js";
import { mapMediaToAdminResponse } from "../../services/MediaUrlSigningHelper.js";
import {
    normalizeMediaAltText,
    validatePublicMediaPlacement,
} from "../../services/PublicMediaValidationService.js";
import type { MediaResponse } from "../../types/MediaResponse.js";

export class UpdateMediaUseCase implements IUpdateMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(input: UpdateMediaMetadataInput): Promise<MediaResponse> {
        if (
            input.altText === undefined &&
            input.slotKey === undefined &&
            input.isActive === undefined
        ) {
            throw new BadRequest(
                "Provide at least one field to update (altText, slotKey, or isActive)",
                "EMPTY_MEDIA_UPDATE"
            );
        }

        const existing = await this.mediaRepository.findById(input.id);
        if (!existing) {
            throw new NotfoundError("Media not found", "MEDIA_NOT_FOUND");
        }

        if (existing.fileKey.startsWith("mechanics/")) {
            throw new BadRequest(
                "Private mechanic media cannot be modified via promotional media endpoints",
                "INVALID_MEDIA_TARGET"
            );
        }

        let targetPage: MediaPage | undefined = existing.page;
        let targetSection: string | undefined = existing.section;
        let targetSlotKey: MediaSlotKey | undefined = existing.slotKey;

        if (input.slotKey !== undefined) {
            const targetPlacement = validatePublicMediaPlacement(input.slotKey);
            if (!isMediaTypeAllowedForPlacement(targetPlacement, existing.mediaType)) {
                throw new BadRequest(
                    `Placement '${targetPlacement.label}' only allows image media`,
                    "MEDIA_TYPE_NOT_ALLOWED_FOR_PLACEMENT"
                );
            }
            targetPage = targetPlacement.page;
            targetSection = targetPlacement.section;
            targetSlotKey = targetPlacement.slotKey;
        } else if (existing.slotKey) {
            const currentPlacement = getMediaPlacement(existing.slotKey);
            if (currentPlacement) {
                targetPage = currentPlacement.page;
                targetSection = currentPlacement.section;
            }
        }

        const targetIsActive =
            input.isActive !== undefined ? input.isActive : existing.isActive;

        if (targetIsActive) {
            if (!targetSlotKey || !targetPage) {
                throw new BadRequest(
                    "Assign a valid page and placement before activating legacy media",
                    "INVALID_MEDIA_PLACEMENT"
                );
            }

            const existingActive = await this.mediaRepository.findActiveBySlot(
                targetSlotKey
            );
            if (existingActive && existingActive.id !== existing.id) {
                throw new ResourceConflictError(
                    "An active media item already exists for this placement. Replace or deactivate it first.",
                    "MEDIA_SLOT_ALREADY_ACTIVE"
                );
            }
        }

        const normalizedAltText =
            input.altText !== undefined
                ? normalizeMediaAltText(input.altText)
                : undefined;

        const updated = await this.mediaRepository.updateWithVersion({
            id: input.id,
            expectedVersion: existing.version,
            ...(targetPage !== undefined ? { page: targetPage } : {}),
            ...(targetSection !== undefined ? { section: targetSection } : {}),
            ...(targetSlotKey !== undefined ? { slotKey: targetSlotKey } : {}),
            ...(normalizedAltText !== undefined
                ? { altText: normalizedAltText }
                : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        });

        if (!updated) {
            throw new ResourceConflictError(
                "Media record was modified concurrently; please refresh and retry.",
                "MEDIA_CONCURRENT_MODIFICATION"
            );
        }

        return await mapMediaToAdminResponse(updated, this.fileStorageService);
    }
}

