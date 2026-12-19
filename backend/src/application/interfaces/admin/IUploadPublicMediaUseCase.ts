import type { MediaResponse } from "../../types/MediaResponse.js";

export interface UploadPublicMediaInput {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    size: number;
    slotKey: string;
    page?: string | undefined;
    section?: string | undefined;
    altText?: string | undefined;
    uploadedBy: string;
}

export interface IUploadPublicMediaUseCase {
    execute(input: UploadPublicMediaInput): Promise<MediaResponse>;
}

