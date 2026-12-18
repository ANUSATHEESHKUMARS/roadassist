import type {
    AdminMediaQueryFilter,
    IMediaRepository,
} from "../../../domain/repositories/IMediaRepository.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type { IGetMediaUseCase } from "../../interfaces/admin/IGetMediaUseCase.js";
import { mapMediaToAdminResponse } from "../../services/MediaUrlSigningHelper.js";
import type { MediaResponse } from "../../types/MediaResponse.js";

export class GetMediaUseCase implements IGetMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(filter?: AdminMediaQueryFilter): Promise<MediaResponse[]> {
        const mediaList = await this.mediaRepository.findAll(filter);

        return await Promise.all(
            mediaList.map((media) =>
                mapMediaToAdminResponse(media, this.fileStorageService)
            )
        );
    }
}
