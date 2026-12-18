import mongoose, { Schema, model, type Model } from "mongoose";

const mediaSchema = new Schema(
    {
        originalName: {
            type: String,
            required: true,
        },

        fileKey: {
            type: String,
            required: true,
        },

        mimeType: {
            type: String,
            required: true,
        },

        mediaType: {
            type: String,
            enum: ["image", "video"],
            required: true,
        },

        size: {
            type: Number,
            required: true,
        },

        section: {
            type: String,
            required: true,
            index: true,
        },

        page: {
            type: String,
            enum: ["landing", "login", "register"],
            required: false,
            default: undefined,
        },

        slotKey: {
            type: String,
            required: false,
            default: undefined,
        },

        altText: {
            type: String,
            required: false,
            default: "",
        },

        isActive: {
            type: Boolean,
            required: true,
            default: false,
        },

        uploadedBy: {
            type: String,
            required: false,
            default: undefined,
        },

        version: {
            type: Number,
            required: true,
            default: 0,
        },
    },
    {
        timestamps: true,
    }
);

mediaSchema.index({ section: 1, createdAt: -1 });
mediaSchema.index(
    { page: 1, isActive: 1, section: 1 },
    { name: "public_media_page_active_section_idx" }
);
mediaSchema.index(
    { fileKey: 1 },
    { name: "media_file_key_idx" }
);
mediaSchema.index(
    { slotKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isActive: true,
            slotKey: { $type: "string" },
        },
        name: "unique_active_media_slot",
    }
);

export const MediaModel =
    (mongoose.models.Media as Model<Record<string, unknown>>) ||
    model("Media", mediaSchema);
