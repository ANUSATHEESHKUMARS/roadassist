
import { Media } from "../../../domain/User/entities/Media.js";
import { UploadMediaDto } from "../../dtos/UploadMediaDto.js";
import { IFileStorageService } from "../../contracts/IFileStorageService.js";
import { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { IUploadMediaUseCase } from "../../interfaces/IUploadMediaUseCase.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";

const ALLOWED_MECHANIC_SECTIONS: ReadonlySet<string> = new Set([
    "mechanic_verification",
    "mechanic_profile",
]);

export class UploadMediaUseCase implements IUploadMediaUseCase {

    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(dto: UploadMediaDto): Promise<Media> {

        if (!dto.buffer || !dto.mimeType) {
            throw new BadRequest("Media file and MIME type are required", "INVALID_MEDIA_FILE");
        }

        const sanitizedSection = (dto.section || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");

        if (!sanitizedSection) {
            throw new BadRequest("Valid section identifier is required", "INVALID_MEDIA_SECTION");
        }

        const isPublicMedia = dto.isPublicMedia !== false;
        let folder: string;

        if (isPublicMedia) {
            folder = `landing/${sanitizedSection}`;
        } else {
            const sanitizedOwnerId = (dto.ownerUserId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
            if (!sanitizedOwnerId) {
                throw new BadRequest("Authenticated media owner is required", "MEDIA_OWNER_REQUIRED");
            }
            if (!ALLOWED_MECHANIC_SECTIONS.has(sanitizedSection)) {
                throw new BadRequest(
                    "Invalid section for mechanic media upload",
                    "INVALID_MECHANIC_MEDIA_SECTION"
                );
            }
            folder = `mechanics/${sanitizedOwnerId}/${sanitizedSection}`;
        }

        const fileKey = await this.fileStorageService.upload(
            dto.buffer,
            folder,
            dto.mimeType
        );

        try {

            const mediaType =
                dto.mimeType.startsWith("image/")
                    ? "image"
                    : "video";

            const media = new Media({
                originalName: dto.originalName,
                fileKey,
                mimeType: dto.mimeType,
                mediaType,
                size: dto.size,
                section: sanitizedSection,
            });

            if (!isPublicMedia) {
                return media;
            }

            const savedMedia =
                await this.mediaRepository.create(media);

            return savedMedia;

        } catch (error) {

            await this.fileStorageService.delete(fileKey);

            throw error;
        }
    }
}

