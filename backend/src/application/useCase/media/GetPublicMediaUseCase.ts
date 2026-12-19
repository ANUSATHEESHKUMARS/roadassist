import type { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import {
    isValidMediaPage,
    isValidMediaSlotKey,
} from "../../constants/mediaPlacements.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    GetPublicMediaInput,
    IGetPublicMediaUseCase,
} from "../../interfaces/IGetPublicMediaUseCase.js";
import { mapMediaToPublicResponse } from "../../services/MediaUrlSigningHelper.js";
import type { PublicMediaResponse } from "../../types/MediaResponse.js";

export class GetPublicMediaUseCase implements IGetPublicMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(
        input?: GetPublicMediaInput
    ): Promise<PublicMediaResponse[]> {
        let validatedPage: "landing" | "login" | "register" | undefined;
        if (input?.page !== undefined && input.page.trim() !== "") {
            const candidate = input.page.trim();
            if (!isValidMediaPage(candidate)) {
                throw new BadRequest(
                    "Invalid public media page filter",
                    "INVALID_MEDIA_PAGE"
                );
            }
            validatedPage = candidate;
        }

        const sanitizedSection = input?.section?.trim() || undefined;

        const mediaList = await this.mediaRepository.findActivePublic({
            page: validatedPage,
            section: sanitizedSection,
        });

        const validActiveList = mediaList.filter(
            (media) =>
                media.isActive &&
                isValidMediaPage(media.page) &&
                isValidMediaSlotKey(media.slotKey)
        );

        const mapped = await Promise.all(
            validActiveList.map((media) =>
                mapMediaToPublicResponse(media, this.fileStorageService)
            )
        );

        return mapped.filter(
            (item): item is PublicMediaResponse => item !== null
        );
    }
}

