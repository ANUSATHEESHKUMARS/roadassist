import mongoose, { Schema, Types, Model } from "mongoose";
import {
    PLAN_CODE_MAX_LENGTH,
    PLAN_CODE_MIN_LENGTH,
    PLAN_CODE_REGEX,
    PLAN_DESCRIPTION_MAX_LENGTH,
    PLAN_MAX_DURATION_DAYS,
    PLAN_NAME_MAX_LENGTH,
    PLAN_NAME_MIN_LENGTH,
    type SubscriptionPlanCurrency,
} from "../../../domain/adminSubscription/AdminSubscriptionPlan.js";

export interface AdminSubscriptionPlanDocument {
    _id: Types.ObjectId;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: SubscriptionPlanCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: Types.ObjectId | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const AdminSubscriptionPlanSchema = new Schema<AdminSubscriptionPlanDocument>(
    {
        code: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            immutable: true,
            minlength: PLAN_CODE_MIN_LENGTH,
            maxlength: PLAN_CODE_MAX_LENGTH,
            match: PLAN_CODE_REGEX,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: PLAN_NAME_MIN_LENGTH,
            maxlength: PLAN_NAME_MAX_LENGTH,
        },
        description: {
            type: String,
            trim: true,
            maxlength: PLAN_DESCRIPTION_MAX_LENGTH,
        },
        pricePaise: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: (value: number): boolean =>
                    Number.isSafeInteger(value) && value > 0,
                message: "pricePaise must be a positive safe integer in paise",
            },
        },
        currency: {
            type: String,
            required: true,
            enum: ["INR"],
            default: "INR",
            immutable: true,
        },
        durationDays: {
            type: Number,
            required: true,
            min: 1,
            max: PLAN_MAX_DURATION_DAYS,
            validate: {
                validator: (value: number): boolean =>
                    Number.isSafeInteger(value) &&
                    value > 0 &&
                    value <= PLAN_MAX_DURATION_DAYS,
                message: `durationDays must be a whole number between 1 and ${PLAN_MAX_DURATION_DAYS}`,
            },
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
    }
);

AdminSubscriptionPlanSchema.index(
    { code: 1 },
    { unique: true, name: "admin_subscription_plan_code_unique" }
);

AdminSubscriptionPlanSchema.index(
    { isActive: 1, durationDays: 1, createdAt: 1 },
    { name: "admin_subscription_plan_active_sort" }
);

export const AdminSubscriptionPlanModel: Model<AdminSubscriptionPlanDocument> =
    (mongoose.models
        .AdminSubscriptionPlan as Model<AdminSubscriptionPlanDocument>) ||
    mongoose.model<AdminSubscriptionPlanDocument>(
        "AdminSubscriptionPlan",
        AdminSubscriptionPlanSchema
    );

