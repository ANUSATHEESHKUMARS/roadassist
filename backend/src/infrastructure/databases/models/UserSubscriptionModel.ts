import { model, Schema, Types, type Document } from "mongoose";
import type { UserSubscriptionPlanSnapshot } from "../../../domain/userSubscription/UserSubscription.js";

export interface IUserSubscriptionDocument extends Document {
    userId: Types.ObjectId;
    planId: Types.ObjectId;
    planSnapshot: UserSubscriptionPlanSnapshot;
    latestPaymentId?: Types.ObjectId;
    startsAt: Date;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

const UserPlanSnapshotSubSchema = new Schema<UserSubscriptionPlanSnapshot>(
    {
        planId: { type: String, required: true, trim: true },
        code: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        pricePaise: { type: Number, required: true, min: 1 },
        durationDays: { type: Number, required: true, min: 1 },
        currency: { type: String, enum: ["INR"], required: true },
    },
    { _id: false }
);

const userSubscriptionSchema = new Schema<IUserSubscriptionDocument>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        planId: {
            type: Schema.Types.ObjectId,
            ref: "UserSubscriptionPlan",
            required: true,
        },
        planSnapshot: {
            type: UserPlanSnapshotSubSchema,
            required: true,
        },
        latestPaymentId: {
            type: Schema.Types.ObjectId,
            ref: "UserSubscriptionPayment",
            required: false,
        },
        startsAt: {
            type: Date,
            required: true,
            immutable: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    {
        timestamps: true,
        collection: "user_subscriptions",
    }
);

userSubscriptionSchema.index(
    { userId: 1 },
    { unique: true, name: "user_subscription_user_unique" }
);

userSubscriptionSchema.index(
    { expiresAt: 1, createdAt: -1 },
    { name: "user_subscription_expires_at_idx" }
);

export const UserSubscriptionModel = model<IUserSubscriptionDocument>(
    "UserSubscription",
    userSubscriptionSchema
);

