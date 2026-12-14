import mongoose, { Model, Schema, Types } from "mongoose";
import type { AdminSubscriptionPlanSnapshot } from "../../../domain/adminSubscription/AdminSubscription.ts";

export interface AdminSubscriptionSchemaDoc {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    applicationId: Types.ObjectId;
    planId: Types.ObjectId;
    planSnapshot: {
        planId: string;
        code: string;
        name: string;
        pricePaise: number;
        durationDays: number;
        currency: "INR";
    };
    startsAt: Date;
    expiresAt: Date;
    latestPaymentId?: Types.ObjectId;
    createdAt?: Date;
    updatedAt?: Date;
}

const PlanSnapshotSubSchema = new Schema<AdminSubscriptionPlanSnapshot>(
    {
        planId: { type: String, required: true, trim: true },
        code: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        pricePaise: { type: Number, required: true, min: 1 },
        durationDays: { type: Number, required: true, min: 1 },
        currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    },
    { _id: false }
);

const AdminSubscriptionSchema = new Schema<AdminSubscriptionSchemaDoc>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        applicationId: {
            type: Schema.Types.ObjectId,
            ref: "AdminApplication",
            required: true,
            immutable: true,
        },
        planId: {
            type: Schema.Types.ObjectId,
            ref: "AdminSubscriptionPlan",
            required: true,
        },
        planSnapshot: {
            type: PlanSnapshotSubSchema,
            required: true,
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
        latestPaymentId: {
            type: Schema.Types.ObjectId,
            ref: "AdminSubscriptionPayment",
        },
    },
    {
        timestamps: true,
        collection: "adminsubscriptions",
    }
);

// One current subscription record per paid Admin; history lives in adminsubscriptionpayments
AdminSubscriptionSchema.index(
    { userId: 1 },
    { unique: true, name: "admin_subscription_user_unique" }
);

AdminSubscriptionSchema.index(
    { applicationId: 1 },
    { unique: true, name: "admin_subscription_application_unique" }
);

AdminSubscriptionSchema.index(
    { expiresAt: 1 },
    { name: "admin_subscription_expires_at_idx" }
);

export const AdminSubscriptionModel: Model<AdminSubscriptionSchemaDoc> =
    (mongoose.models
        .AdminSubscription as Model<AdminSubscriptionSchemaDoc>) ||
    mongoose.model<AdminSubscriptionSchemaDoc>(
        "AdminSubscription",
        AdminSubscriptionSchema
    );

