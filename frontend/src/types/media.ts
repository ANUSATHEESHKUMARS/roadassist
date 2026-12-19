import type {
    MediaPage,
    MediaSection,
    MediaSlotKey,
    MediaType,
} from "@/constants/mediaPlacements";

export type { MediaPage, MediaSection, MediaSlotKey, MediaType };

export interface MediaResponseData {
    id: string;
    originalName: string;
    fileKey: string;
    url: string;
    urlExpiresAt: string;
    urlExpiresInSeconds: number;
    mimeType: string;
    mediaType: MediaType;
    size: number;
    page?: MediaPage;
    section: MediaSection;
    slotKey?: MediaSlotKey;
    altText: string;
    isActive: boolean;
    uploadedBy?: string;
    legacyUnassigned: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface PublicMediaResponseData {
    id?: string;
    page: MediaPage;
    section: MediaSection;
    slotKey: MediaSlotKey;
    mediaType: MediaType;
    mimeType: string;
    url: string;
    urlExpiresAt: string;
    urlExpiresInSeconds: number;
    altText: string;
}

export interface MediaResponse {
    success: boolean;
    message: string;
    data: MediaResponseData[];
}

export interface PublicMediaListResponse {
    success: boolean;
    message: string;
    data: PublicMediaResponseData[];
}

export interface SingleMediaResponse {
    success: boolean;
    message: string;
    data: MediaResponseData;
}

export interface UploadPublicMediaPayload {
    file: File;
    page: MediaPage;
    section: MediaSection;
    slotKey: MediaSlotKey;
    altText?: string;
    onUploadProgress?: (percent: number) => void;
}

export interface UpdateMediaMetadataPayload {
    altText?: string;
    slotKey?: MediaSlotKey;
    isActive?: boolean;
}

export interface ReplaceMediaPayload {
    file: File;
    altText?: string;
    slotKey?: MediaSlotKey;
    onUploadProgress?: (percent: number) => void;
}
