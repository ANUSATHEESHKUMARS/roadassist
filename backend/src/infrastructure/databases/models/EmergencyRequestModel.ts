import { model, Schema, Types, Document } from "mongoose";
import type { EmergencyIssueCategory, EmergencyRequestStatus} from "../../../domain/User/entities/EmergencyRequest.js";



export interface IEmergencyRequestDocument extends Document {
    userId: Types.ObjectId;
    vehicleId: Types.ObjectId

    location: {
        latitude: number;
        longitude: number;
        address?: string
    }
    geoLocation: {
        type: "Point";
        coordinates: [number, number];
    }
    emergencyIssueCategory: EmergencyIssueCategory;
    issueTitle: string;
    issueDescription: string;
    issueImages: string[];
    status: EmergencyRequestStatus;
    assignedMechanicId: Types.ObjectId | null;
    rejectedByMechanicIds: Types.ObjectId[];
    acceptedAt?: Date;
    travelStartedAt?: Date;
    arrivedAt?: Date;
    completedAt?: Date;
    cancelledAt?: Date;
    cancellationReason?: string;

    createdAt: Date;
    updatedAt: Date
}


const emergencyRequestSchema = new Schema<IEmergencyRequestDocument>({
    userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    vehicleId: {
        type: Schema.Types.ObjectId,
        ref: "Vehicle",
        required: true
    },
    location: {
        latitude: {
            type: Number,
            required: true,
            min: -90,
            max: 90
        },
        longitude: {
            type: Number,
            required: true,
            min: -180,
            max: 180
        },
        address: {
            type: String,
            trim: true
        }
    },
    geoLocation: {
        type: {
            type: String,
            enum: ["Point"],
            default: "Point",
            required: true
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
                    "geoLocation.coordinates must be a valid [longitude, latitude] pair"
            }
        }
    },
    emergencyIssueCategory: {
        type: String,
        enum: [
            "battery",
            "flat_tyre",
            "engine",
            "brake",
            "electrical",
            "fuel",
            "accident",
            "overheating",
            "noise",
            "other",
        ],
        required: true

    },
    issueTitle: {
        type: String,
        required: true,
        trim: true,
        minLength: 3,
        maxlength: 150
    },

    issueDescription: {
        type: String,
        required: true,
        trim: true,
        minLength: 3,
        maxLength: 1000
    },
    issueImages: {
        type: [String],
        default: [],
        validate: {
            validator: (images: string[]) => images.length <= 5,
            message: "A maximum of 5 images is allowed"
        },
    },
    status: {
        type: String,
        enum: [
            "pending",
            "searching",
            "assigned",
            "on_the_way",
            "arrived",
            "cancelled",
            "completed"
        ],
        default: "pending",
        required: true
    },
    assignedMechanicId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    rejectedByMechanicIds: [{
        type: Schema.Types.ObjectId,
        ref: "User"
    }],
    acceptedAt: {
        type: Date
    },
    travelStartedAt: {
        type: Date
    },
    arrivedAt: {
        type: Date
    },
    completedAt: {
        type: Date
    },
    cancelledAt: {
        type: Date
    },
    cancellationReason: {
        type: String,
        trim: true,
        maxlength: 500
    }
}, {
    timestamps: true,
    versionKey: false
})


emergencyRequestSchema.index({ geoLocation: "2dsphere" });
emergencyRequestSchema.index({ status: 1, createdAt: -1 });
emergencyRequestSchema.index({ createdAt: -1 });
emergencyRequestSchema.index({ userId: 1, createdAt: -1 });
emergencyRequestSchema.index({ userId: 1, status: 1, createdAt: -1 });
emergencyRequestSchema.index(
    { userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: {
                $in: [
                    "pending",
                    "searching",
                    "assigned",
                    "on_the_way",
                    "arrived"
                ]
            }
        },
        name: "unique_active_emergency_request_per_user"
    }
);

export const EmergencyRequestModel = model<IEmergencyRequestDocument>("EmergencyRequest", emergencyRequestSchema)