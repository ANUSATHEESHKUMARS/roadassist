import mongoose, { Model, Schema, Types } from "mongoose";
import {
    ADMIN_SUBSCRIPTION_PAYMENT_STATUSES,
    ADMIN_SUBSCRIPTION_PURCHASE_TYPES,
    type AdminSubscriptionPaymentStatus,
    type AdminSubscriptionPurchaseType,
} from "../../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { AdminSubscriptionPlanSnapshot } from "../../../domain/adminSubscription/AdminSubscription.ts";

export interface AdminSubscriptionPaymentSchemaDoc {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    applicationId?: Types.ObjectId;
    subscriptionId?: Types.ObjectId;
    planId: Types.ObjectId;
    planSnapshot: AdminSubscriptionPlanSnapshot;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: "INR";
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    idempotencyKey: string;
    status: AdminSubscriptionPaymentStatus;
    checkoutExpiresAt: Date;
    failureReason?: string;
    paidAt?: Date;
    processedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

const PlanSnapshotSubSchema = new Schema<AdminSubscriptionPlanSnapshot>(
    {
        planId: { type: String, required: true, trim: true, immutable: true },
        code: { type: String, required: true, trim: true, immutable: true },
        name: { type: String, required: true, trim: true, immutable: true },
        pricePaise: { type: Number, required: true, min: 1, immutable: true },
        durationDays: { type: Number, required: true, min: 1, immutable: true },
        currency: {
            type: String,
            enum: ["INR"],
            required: true,
            default: "INR",
            immutable: true,
        },
    },
    { _id: false }
);

const AdminSubscriptionPaymentSchema =
    new Schema<AdminSubscriptionPaymentSchemaDoc>(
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
                immutable: true,
            },
            subscriptionId: {
                type: Schema.Types.ObjectId,
                ref: "AdminSubscription",
            },
            planId: {
                type: Schema.Types.ObjectId,
                ref: "AdminSubscriptionPlan",
                required: true,
                immutable: true,
            },
            planSnapshot: {
                type: PlanSnapshotSubSchema,
                required: true,
                immutable: true,
            },
            purchaseType: {
                type: String,
                enum: ADMIN_SUBSCRIPTION_PURCHASE_TYPES,
                required: true,
                immutable: true,
            },
            amountInPaise: {
                type: Number,
                required: true,
                min: 1,
                immutable: true,
            },
            currency: {
                type: String,
                enum: ["INR"],
                required: true,
                default: "INR",
                immutable: true,
            },
            razorpayOrderId: {
                type: String,
                required: true,
                trim: true,
                immutable: true,
            },
            razorpayPaymentId: {
                type: String,
                trim: true,
            },
            razorpaySignature: {
                type: String,
                trim: true,
            },
            idempotencyKey: {
                type: String,
                required: true,
                trim: true,
                immutable: true,
            },
            status: {
                type: String,
                enum: ADMIN_SUBSCRIPTION_PAYMENT_STATUSES,
                required: true,
                default: "created",
            },
            checkoutExpiresAt: {
                type: Date,
                required: true,
                immutable: true,
            },
            failureReason: {
                type: String,
                trim: true,
                maxlength: 500,
            },
            paidAt: {
                type: Date,
            },
            processedAt: {
                type: Date,
            },
        },
        {
            timestamps: true,
            collection: "adminsubscriptionpayments",
        }
    );

AdminSubscriptionPaymentSchema.index(
    { razorpayOrderId: 1 },
    { unique: true, name: "admin_sub_payment_order_unique" }
);

AdminSubscriptionPaymentSchema.index(
    { razorpayPaymentId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            razorpayPaymentId: { $type: "string" },
        },
        name: "admin_sub_payment_rzp_payment_unique",
    }
);

AdminSubscriptionPaymentSchema.index(
    { idempotencyKey: 1 },
    { unique: true, name: "admin_sub_payment_idempotency_unique" }
);

AdminSubscriptionPaymentSchema.index(
    { userId: 1, createdAt: -1 },
    { name: "admin_sub_payment_user_history_idx" }
);

AdminSubscriptionPaymentSchema.index(
    { userId: 1, planId: 1, status: 1, checkoutExpiresAt: -1 },
    { name: "admin_sub_payment_active_checkout_idx" }
);

AdminSubscriptionPaymentSchema.index(
    { status: 1, createdAt: -1, _id: -1 },
    { name: "admin_sub_payment_status_created_idx" }
);

AdminSubscriptionPaymentSchema.index(
    { createdAt: -1, _id: -1 },
    { name: "admin_sub_payment_created_idx" }
);

export const AdminSubscriptionPaymentModel: Model<AdminSubscriptionPaymentSchemaDoc> =
    (mongoose.models
        .AdminSubscriptionPayment as Model<AdminSubscriptionPaymentSchemaDoc>) ||
    mongoose.model<AdminSubscriptionPaymentSchemaDoc>(
        "AdminSubscriptionPayment",
        AdminSubscriptionPaymentSchema
    );

