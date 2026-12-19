import { model, Schema, Types, type Document } from "mongoose";
import type { UserSubscriptionCurrency } from "../../../domain/userSubscription/UserSubscriptionPlan.js";

export interface IUserSubscriptionPlanDocument extends Document {
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: UserSubscriptionCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: Types.ObjectId | null;
    createdAt: Date;
    updatedAt: Date;
}

const userSubscriptionPlanSchema = new Schema<IUserSubscriptionPlanDocument>(
    {
        code: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            immutable: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
            required: false,
            trim: true,
        },
        pricePaise: {
            type: Number,
            required: true,
            min: 1,
        },
        currency: {
            type: String,
            enum: ["INR"],
            default: "INR",
            required: true,
            immutable: true,
        },
        durationDays: {
            type: Number,
            required: true,
            min: 1,
        },
        isActive: {
            type: Boolean,
            required: true,
            default: true,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
            immutable: true,
        },
    },
    {
        timestamps: true,
        collection: "user_subscription_plans",
    }
);

userSubscriptionPlanSchema.index(
    { code: 1 },
    { unique: true, name: "user_subscription_plan_code_unique" }
);

userSubscriptionPlanSchema.index(
    { isActive: 1, durationDays: 1, createdAt: 1 },
    { name: "user_subscription_plan_active_sort" }
);

export const UserSubscriptionPlanModel = model<IUserSubscriptionPlanDocument>(
    "UserSubscriptionPlan",
    userSubscriptionPlanSchema
);

