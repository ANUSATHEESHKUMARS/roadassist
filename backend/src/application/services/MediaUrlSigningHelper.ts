import type { Media } from "../../domain/User/entities/Media.js";
import type {
    IFileStorageService,
    SignedUrlMetadataResult,
} from "../contracts/IFileStorageService.js";
import type {
    MediaResponse,
    PublicMediaResponse,
} from "../types/MediaResponse.js";

const FALLBACK_SIGNED_URL_TTL_SECONDS = 3600;

export async function resolveSignedMediaUrl(
    fileStorageService: IFileStorageService,
    fileKey: string,
    expiresInSeconds = FALLBACK_SIGNED_URL_TTL_SECONDS
): Promise<SignedUrlMetadataResult> {
    if (typeof fileStorageService.getSignedUrlWithMetadata === "function") {
        return await fileStorageService.getSignedUrlWithMetadata(
            fileKey,
            expiresInSeconds
        );
    }

    const url = await fileStorageService.getUrl(fileKey, expiresInSeconds);
    return {
        url,
        expiresInSeconds,
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    };
}

export async function mapMediaToAdminResponse(
    media: Media,
    fileStorageService: IFileStorageService
): Promise<MediaResponse> {
    let signed: SignedUrlMetadataResult = {
        url: "",
        expiresInSeconds: 0,
        expiresAt: new Date().toISOString(),
    };

    try {
        signed = await resolveSignedMediaUrl(fileStorageService, media.fileKey);
    } catch {
        // Keep metadata accessible to Admin even if URL signing transiently fails
    }

    return {
        id: media.id,
        originalName: media.originalName,
        fileKey: media.fileKey,
        url: signed.url,
        urlExpiresAt: signed.expiresAt,
        urlExpiresInSeconds: signed.expiresInSeconds,
        mimeType: media.mimeType,
        mediaType: media.mediaType,
        size: media.size,
        page: media.page,
        section: media.section,
        slotKey: media.slotKey,
        altText: media.altText,
        isActive: media.isActive,
        uploadedBy: media.uploadedBy,
        legacyUnassigned: media.isLegacyUnassigned,
        createdAt: media.createdAt,
        updatedAt: media.updatedAt,
    };
}

export async function mapMediaToPublicResponse(
    media: Media,
    fileStorageService: IFileStorageService
): Promise<PublicMediaResponse | null> {
    if (!media.page || !media.slotKey || !media.isActive) {
        return null;
    }

    try {
        const signed = await resolveSignedMediaUrl(
            fileStorageService,
            media.fileKey
        );
        if (!signed.url) {
            return null;
        }

        return {
            id: media.id,
            page: media.page,
            section: media.section,
            slotKey: media.slotKey,
            mediaType: media.mediaType,
            mimeType: media.mimeType,
            url: signed.url,
            urlExpiresAt: signed.expiresAt,
            urlExpiresInSeconds: signed.expiresInSeconds,
            altText: media.altText,
        };
    } catch {
        return null;
    }
}

