import type { AdminMediaQueryFilter } from "../../../domain/repositories/IMediaRepository.js";
import type { MediaResponse } from "../../types/MediaResponse.js";

export interface IGetMediaUseCase {
    execute(filter?: AdminMediaQueryFilter): Promise<MediaResponse[]>;
}
