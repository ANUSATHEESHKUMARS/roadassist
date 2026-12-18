import type { MediaResponse } from "../../types/MediaResponse.js";

export interface ReplaceMediaFileInput {
    id: string;
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    size: number;
    uploadedBy: string;
    altText?: string | undefined;
    slotKey?: string | undefined;
}

export interface IReplaceMediaUseCase {
    execute(input: ReplaceMediaFileInput): Promise<MediaResponse>;
}

