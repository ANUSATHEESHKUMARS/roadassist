import { model, Schema, Types, type Document } from "mongoose";
import type { RatingDistribution } from "../../../domain/User/Types/ReviewTypes.js";

export interface IMechanicRatingSummaryDocument extends Document {
    mechanicId: Types.ObjectId;
    ratingSum: number;
    totalRatings: number;
    averageRating: number;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const ratingDistributionSchema = new Schema<RatingDistribution>(
    {
        1: { type: Number, required: true, min: 0, default: 0 },
        2: { type: Number, required: true, min: 0, default: 0 },
        3: { type: Number, required: true, min: 0, default: 0 },
        4: { type: Number, required: true, min: 0, default: 0 },
        5: { type: Number, required: true, min: 0, default: 0 },
    },
    {
        _id: false,
    }
);

const mechanicRatingSummarySchema = new Schema<IMechanicRatingSummaryDocument>(
    {
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        ratingSum: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
        },
        totalRatings: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
        },
        averageRating: {
            type: Number,
            required: true,
            min: 0,
            max: 5,
            default: 0,
        },
        ratingDistribution: {
            type: ratingDistributionSchema,
            required: true,
            default: () => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }),
        },
        lastReviewAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

mechanicRatingSummarySchema.index(
    { mechanicId: 1 },
    { unique: true, name: "unique_rating_summary_per_mechanic" }
);

export const MechanicRatingSummaryModel = model<IMechanicRatingSummaryDocument>(
    "MechanicRatingSummary",
    mechanicRatingSummarySchema,
    "mechanicratingsummaries"
);

