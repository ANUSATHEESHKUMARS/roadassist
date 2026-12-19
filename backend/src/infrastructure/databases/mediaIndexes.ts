import { MediaModel } from "./models/MediaModel.js";

export interface MediaIndexesStatus {
    uniqueActiveSlotIndexExists: boolean;
    publicQueryIndexExists: boolean;
    fileKeyIndexExists: boolean;
}

export async function ensureMediaIndexes(): Promise<MediaIndexesStatus> {
    await MediaModel.createCollection();
    const collection = MediaModel.collection;

    const existingIndexes = await collection.indexes();
    const existingNames = new Set(
        existingIndexes.map((idx) => idx.name).filter((n): n is string => Boolean(n))
    );

    if (!existingNames.has("unique_active_media_slot")) {
        await collection.createIndex(
            { slotKey: 1 },
            {
                unique: true,
                partialFilterExpression: {
                    isActive: true,
                    slotKey: { $type: "string" },
                },
                name: "unique_active_media_slot",
                background: true,
            }
        );
    }

    if (!existingNames.has("public_media_page_active_section_idx")) {
        await collection.createIndex(
            { page: 1, isActive: 1, section: 1 },
            {
                name: "public_media_page_active_section_idx",
                background: true,
            }
        );
    }

    if (!existingNames.has("media_file_key_idx")) {
        await collection.createIndex(
            { fileKey: 1 },
            {
                name: "media_file_key_idx",
                background: true,
            }
        );
    }

    const refreshed = await collection.indexes();
    const refreshedNames = new Set(
        refreshed.map((idx) => idx.name).filter((n): n is string => Boolean(n))
    );

    return {
        uniqueActiveSlotIndexExists: refreshedNames.has("unique_active_media_slot"),
        publicQueryIndexExists: refreshedNames.has("public_media_page_active_section_idx"),
        fileKeyIndexExists: refreshedNames.has("media_file_key_idx"),
    };
}

