import type { MediaResponse } from "../../types/MediaResponse.js";

export interface UpdateMediaMetadataInput {
    id: string;
    altText?: string | undefined;
    slotKey?: string | undefined;
    isActive?: boolean | undefined;
}

export interface IUpdateMediaUseCase {
    execute(input: UpdateMediaMetadataInput): Promise<MediaResponse>;
}

