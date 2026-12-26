import { Types } from "mongoose";
import { Media, type MediaType } from "../../domain/User/entities/Media.js";
import type {
    AdminMediaQueryFilter,
    GuardedMediaReplaceInput,
    GuardedMediaUpdateInput,
    IMediaRepository,
    PublicMediaQueryFilter,
} from "../../domain/repositories/IMediaRepository.js";
import {
    MEDIA_PLACEMENTS,
    isValidMediaPage,
    isValidMediaSlotKey,
    type MediaPage,
    type MediaSlotKey,
} from "../../application/constants/mediaPlacements.js";
import { MediaModel } from "../databases/models/MediaModel.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";

const VALID_ACTIVE_SLOT_KEYS: readonly MediaSlotKey[] = MEDIA_PLACEMENTS.map(
    (placement) => placement.slotKey
);

const VALID_ACTIVE_PAGES: readonly MediaPage[] = ["landing", "login", "register"];

interface MediaDocumentShape {
    _id: Types.ObjectId | string;
    originalName: string;
    fileKey: string;
    mimeType: string;
    mediaType: MediaType;
    size: number;
    section: string;
    page?: string;
    slotKey?: string;
    altText?: string;
    isActive?: boolean;
    uploadedBy?: string;
    version?: number;
    createdAt: Date;
    updatedAt: Date;
}

function isDuplicateKeyError(error: unknown): boolean {
    if (!error || typeof error !== "object") {
        return false;
    }
    const maybeErr = error as { code?: number; name?: string; message?: string };
    return (
        maybeErr.code === 11000 ||
        (maybeErr.name === "MongoServerError" &&
            typeof maybeErr.message === "string" &&
            maybeErr.message.includes("E11000"))
    );
}

function mapDocumentToEntity(document: MediaDocumentShape): Media {
    const validPage = isValidMediaPage(document.page) ? document.page : undefined;
    const validSlot = isValidMediaSlotKey(document.slotKey)
        ? document.slotKey
        : undefined;

    return new Media({
        id: document._id.toString(),
        originalName: document.originalName,
        fileKey: document.fileKey,
        mimeType: document.mimeType,
        mediaType: document.mediaType,
        size: document.size,
        section: document.section,
        page: validPage,
        slotKey: validSlot,
        altText: typeof document.altText === "string" ? document.altText : "",
        isActive: document.isActive === true,
        uploadedBy:
            typeof document.uploadedBy === "string" ? document.uploadedBy : undefined,
        version: typeof document.version === "number" ? document.version : 0,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
    });
}

export class MediaRepository implements IMediaRepository {
    async create(media: Media): Promise<Media> {
        try {
            const document = await MediaModel.create({
                originalName: media.originalName,
                fileKey: media.fileKey,
                mimeType: media.mimeType,
                mediaType: media.mediaType,
                size: media.size,
                section: media.section,
                ...(media.page ? { page: media.page } : {}),
                ...(media.slotKey ? { slotKey: media.slotKey } : {}),
                altText: media.altText,
                isActive: media.isActive,
                ...(media.uploadedBy ? { uploadedBy: media.uploadedBy } : {}),
                version: media.version,
            });

            return mapDocumentToEntity(document as unknown as MediaDocumentShape);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "An active media item already exists for this placement. Replace or deactivate it first.",
                    "MEDIA_SLOT_ALREADY_ACTIVE"
                );
            }
            throw error;
        }
    }

    async findById(id: string): Promise<Media | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const document = await MediaModel.findById(id);
        if (!document) {
            return null;
        }

        return mapDocumentToEntity(document as unknown as MediaDocumentShape);
    }

    async findAll(filter?: AdminMediaQueryFilter): Promise<Media[]> {
        const query: Record<string, unknown> = {};

        if (filter?.page) {
            query.page = filter.page;
        }
        if (filter?.section) {
            query.section = filter.section;
        }
        if (filter?.slotKey) {
            query.slotKey = filter.slotKey;
        }
        if (filter?.status === "active") {
            query.isActive = true;
            query.slotKey = { $in: VALID_ACTIVE_SLOT_KEYS };
        } else if (filter?.status === "inactive") {
            query.isActive = { $ne: true };
            query.slotKey = { $in: VALID_ACTIVE_SLOT_KEYS };
        } else if (filter?.status === "legacy") {
            query.$or = [
                { slotKey: { $exists: false } },
                { slotKey: null },
                { slotKey: "" },
                { slotKey: { $nin: [...VALID_ACTIVE_SLOT_KEYS] } },
                { page: { $exists: false } },
                { page: null },
                { page: { $nin: [...VALID_ACTIVE_PAGES] } },
            ];
        }

        const documents = await MediaModel.find(query).sort({ createdAt: -1 });
        return documents.map((document) =>
            mapDocumentToEntity(document as unknown as MediaDocumentShape)
        );
    }

    async findActivePublic(filter?: PublicMediaQueryFilter): Promise<Media[]> {
        const query: Record<string, unknown> = {
            isActive: true,
            page: filter?.page ? filter.page : { $in: VALID_ACTIVE_PAGES },
            slotKey: { $in: VALID_ACTIVE_SLOT_KEYS },
        };

        if (filter?.section) {
            query.section = filter.section;
        }

        const documents = await MediaModel.find(query).sort({ createdAt: -1 });
        return documents.map((document) =>
            mapDocumentToEntity(document as unknown as MediaDocumentShape)
        );
    }

    async findActiveBySlot(slotKey: MediaSlotKey): Promise<Media | null> {
        const document = await MediaModel.findOne({
            slotKey,
            isActive: true,
        });

        if (!document) {
            return null;
        }

        return mapDocumentToEntity(document as unknown as MediaDocumentShape);
    }

    async updateWithVersion(input: GuardedMediaUpdateInput): Promise<Media | null> {
        if (!Types.ObjectId.isValid(input.id)) {
            return null;
        }

        const setFields: Record<string, unknown> = {};
        if (input.page !== undefined) {
            setFields.page = input.page;
        }
        if (input.section !== undefined) {
            setFields.section = input.section;
        }
        if (input.slotKey !== undefined) {
            setFields.slotKey = input.slotKey;
        }
        if (input.altText !== undefined) {
            setFields.altText = input.altText;
        }
        if (input.isActive !== undefined) {
            setFields.isActive = input.isActive;
        }

        const filterQuery =
            input.expectedVersion === 0
                ? {
                      _id: input.id,
                      $or: [{ version: 0 }, { version: { $exists: false } }],
                  }
                : { _id: input.id, version: input.expectedVersion };

        try {
            const document = await MediaModel.findOneAndUpdate(
                filterQuery,
                {
                    $set: setFields,
                    $inc: { version: 1 },
                },
                { returnDocument: "after", runValidators: true }
            );

            if (!document) {
                return null;
            }

            return mapDocumentToEntity(document as unknown as MediaDocumentShape);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "An active media item already exists for this placement. Replace or deactivate it first.",
                    "MEDIA_SLOT_ALREADY_ACTIVE"
                );
            }
            throw error;
        }
    }

    async replaceFileWithVersion(
        input: GuardedMediaReplaceInput
    ): Promise<Media | null> {
        if (!Types.ObjectId.isValid(input.id)) {
            return null;
        }

        const setFields: Record<string, unknown> = {
            originalName: input.originalName,
            fileKey: input.fileKey,
            mimeType: input.mimeType,
            mediaType: input.mediaType,
            size: input.size,
            uploadedBy: input.uploadedBy,
        };

        if (input.altText !== undefined) {
            setFields.altText = input.altText;
        }
        if (input.page !== undefined) {
            setFields.page = input.page;
        }
        if (input.section !== undefined) {
            setFields.section = input.section;
        }
        if (input.slotKey !== undefined) {
            setFields.slotKey = input.slotKey;
        }

        const filterQuery =
            input.expectedVersion === 0
                ? {
                      _id: input.id,
                      $or: [{ version: 0 }, { version: { $exists: false } }],
                  }
                : { _id: input.id, version: input.expectedVersion };

        try {
            const document = await MediaModel.findOneAndUpdate(
                filterQuery,
                {
                    $set: setFields,
                    $inc: { version: 1 },
                },
                { returnDocument: "after", runValidators: true }
            );

            if (!document) {
                return null;
            }

            return mapDocumentToEntity(document as unknown as MediaDocumentShape);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "An active media item already exists for this placement. Replace or deactivate it first.",
                    "MEDIA_SLOT_ALREADY_ACTIVE"
                );
            }
            throw error;
        }
    }

    async countByFileKey(fileKey: string): Promise<number> {
        return MediaModel.countDocuments({ fileKey });
    }

    async delete(id: string): Promise<void> {
        if (!Types.ObjectId.isValid(id)) {
            return;
        }

        await MediaModel.findByIdAndDelete(id);
    }
}
