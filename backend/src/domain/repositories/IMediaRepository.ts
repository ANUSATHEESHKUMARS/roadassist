import type {
    MediaPage,
    MediaSlotKey,
} from "../../application/constants/mediaPlacements.js";
import type { Media, MediaType } from "../User/entities/Media.js";

export interface AdminMediaQueryFilter {
    page?: MediaPage | undefined;
    section?: string | undefined;
    slotKey?: MediaSlotKey | undefined;
    status?: "active" | "inactive" | "legacy" | undefined;
}

export interface PublicMediaQueryFilter {
    page?: MediaPage | undefined;
    section?: string | undefined;
}

export interface GuardedMediaUpdateInput {
    id: string;
    expectedVersion: number;
    page?: MediaPage | undefined;
    section?: string | undefined;
    slotKey?: MediaSlotKey | undefined;
    altText?: string | undefined;
    isActive?: boolean | undefined;
}

export interface GuardedMediaReplaceInput {
    id: string;
    expectedVersion: number;
    originalName: string;
    fileKey: string;
    mimeType: string;
    mediaType: MediaType;
    size: number;
    uploadedBy: string;
    altText?: string | undefined;
    page?: MediaPage | undefined;
    section?: string | undefined;
    slotKey?: MediaSlotKey | undefined;
}

export interface IMediaRepository {
    create(media: Media): Promise<Media>;
    findById(id: string): Promise<Media | null>;
    findAll(filter?: AdminMediaQueryFilter): Promise<Media[]>;
    findActivePublic(filter?: PublicMediaQueryFilter): Promise<Media[]>;
    findActiveBySlot(slotKey: MediaSlotKey): Promise<Media | null>;
    updateWithVersion(input: GuardedMediaUpdateInput): Promise<Media | null>;
    replaceFileWithVersion(input: GuardedMediaReplaceInput): Promise<Media | null>;
    countByFileKey(fileKey: string): Promise<number>;
    delete(id: string): Promise<void>;
}
