import { model, Schema, Types, type Document } from "mongoose";

export interface IUserBookingGuardDocument extends Document {
    userId: Types.ObjectId;
    seq: number;
    updatedAt: Date;
}

const userBookingGuardSchema = new Schema<IUserBookingGuardDocument>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        seq: {
            type: Number,
            required: true,
            default: 0,
        },
    },
    {
        timestamps: { createdAt: false, updatedAt: true },
        collection: "user_booking_guards",
    }
);

userBookingGuardSchema.index(
    { userId: 1 },
    { unique: true, name: "user_booking_guard_user_unique" }
);

export const UserBookingGuardModel = model<IUserBookingGuardDocument>(
    "UserBookingGuard",
    userBookingGuardSchema
);

