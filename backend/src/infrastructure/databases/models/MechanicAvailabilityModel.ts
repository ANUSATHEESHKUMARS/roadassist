import { Schema, Types, model, Document } from "mongoose";

export interface IMechanicAvailabilityDocument extends Document {
    _id: Types.ObjectId;
    mechanicId: Types.ObjectId;
    isAvailable: boolean;
    geoLocation: {
        type: "Point";
        coordinates: [number, number];
    };
    updatedAt: Date;
    createdAt: Date;
}

const mechanicAvailabilitySchema = new Schema<IMechanicAvailabilityDocument>(
    {
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true,
        },
        isAvailable: {
            type: Boolean,
            default: false,
            required: true,
        },
        geoLocation: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point",
                required: true,
            },
            coordinates: {
                type: [Number],
                required: true,
                validate: {
                    validator: (coords: number[]) => {
                        if (!Array.isArray(coords) || coords.length !== 2) {
                            return false;
                        }
                        const [longitude, latitude] = coords;
                        return (
                            typeof longitude === "number" &&
                            typeof latitude === "number" &&
                            Number.isFinite(longitude) &&
                            Number.isFinite(latitude) &&
                            longitude >= -180 &&
                            longitude <= 180 &&
                            latitude >= -90 &&
                            latitude <= 90
                        );
                    },
                    message:
                        "geoLocation.coordinates must be a valid [longitude, latitude] pair",
                },
            },
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

mechanicAvailabilitySchema.index({ geoLocation: "2dsphere" });

export const MechanicAvailabilityModel = model<IMechanicAvailabilityDocument>(
    "MechanicAvailability",
    mechanicAvailabilitySchema
);

