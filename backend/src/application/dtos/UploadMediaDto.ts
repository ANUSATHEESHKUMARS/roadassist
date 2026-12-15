export interface UploadMediaDto {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    size: number;
    section: string;
    ownerUserId?: string;
    isPublicMedia?: boolean;
}