import type { MediaType } from "../../domain/User/entities/Media.js";
import type {
    MediaPage,
    MediaSlotKey,
} from "../constants/mediaPlacements.js";

export interface MediaResponse {
    id: string | undefined;
    originalName: string;
    fileKey: string;
    url: string;
    urlExpiresAt: string;
    urlExpiresInSeconds: number;
    mimeType: string;
    mediaType: MediaType;
    size: number;
    page?: MediaPage | undefined;
    section: string;
    slotKey?: MediaSlotKey | undefined;
    altText: string;
    isActive: boolean;
    uploadedBy?: string | undefined;
    legacyUnassigned: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface PublicMediaResponse {
    id: string | undefined;
    page: MediaPage;
    section: string;
    slotKey: MediaSlotKey;
    mediaType: MediaType;
    mimeType: string;
    url: string;
    urlExpiresAt: string;
    urlExpiresInSeconds: number;
    altText: string;
}
