import type { PublicMediaResponse } from "../types/MediaResponse.js";

export interface GetPublicMediaInput {
    page?: string | undefined;
    section?: string | undefined;
}

export interface IGetPublicMediaUseCase {
    execute(input?: GetPublicMediaInput): Promise<PublicMediaResponse[]>;
}
