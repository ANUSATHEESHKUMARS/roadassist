import { model, Schema, Types, type Document } from "mongoose";
import {
    USER_SUBSCRIPTION_PAYMENT_STATUSES,
    USER_SUBSCRIPTION_PURCHASE_TYPES,
    type UserSubscriptionPaymentStatus,
    type UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";
import type { UserSubscriptionPlanSnapshot } from "../../../domain/userSubscription/UserSubscription.js";
import type { UserSubscriptionCurrency } from "../../../domain/userSubscription/UserSubscriptionPlan.js";

export interface IUserSubscriptionPaymentDocument extends Document {
    userId: Types.ObjectId;
    subscriptionId?: Types.ObjectId;
    planId: Types.ObjectId;
    planSnapshot: UserSubscriptionPlanSnapshot;
    purchaseType: UserSubscriptionPurchaseType;
    amountInPaise: number;
    currency: UserSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    idempotencyKey: string;
    status: UserSubscriptionPaymentStatus;
    checkoutExpiresAt: Date;
    failureReason?: string;
    paidAt?: Date;
    processedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const UserPaymentPlanSnapshotSubSchema =
    new Schema<UserSubscriptionPlanSnapshot>(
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
                immutable: true,
            },
        },
        { _id: false }
    );

const userSubscriptionPaymentSchema =
    new Schema<IUserSubscriptionPaymentDocument>(
        {
            userId: {
                type: Schema.Types.ObjectId,
                ref: "User",
                required: true,
                immutable: true,
            },
            subscriptionId: {
                type: Schema.Types.ObjectId,
                ref: "UserSubscription",
                required: false,
            },
            planId: {
                type: Schema.Types.ObjectId,
                ref: "UserSubscriptionPlan",
                required: true,
                immutable: true,
            },
            planSnapshot: {
                type: UserPaymentPlanSnapshotSubSchema,
                required: true,
                immutable: true,
            },
            purchaseType: {
                type: String,
                enum: [...USER_SUBSCRIPTION_PURCHASE_TYPES],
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
                required: false,
                trim: true,
            },
            razorpaySignature: {
                type: String,
                required: false,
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
                enum: [...USER_SUBSCRIPTION_PAYMENT_STATUSES],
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
                required: false,
                trim: true,
            },
            paidAt: {
                type: Date,
                required: false,
            },
            processedAt: {
                type: Date,
                required: false,
            },
        },
        {
            timestamps: true,
            collection: "user_subscription_payments",
        }
    );

userSubscriptionPaymentSchema.index(
    { razorpayOrderId: 1 },
    { unique: true, name: "user_sub_payment_order_unique" }
);

userSubscriptionPaymentSchema.index(
    { razorpayPaymentId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            razorpayPaymentId: { $type: "string" },
        },
        name: "user_sub_payment_rzp_payment_unique",
    }
);

userSubscriptionPaymentSchema.index(
    { idempotencyKey: 1 },
    { unique: true, name: "user_sub_payment_idempotency_unique" }
);

userSubscriptionPaymentSchema.index(
    { userId: 1, createdAt: -1 },
    { name: "user_sub_payment_user_history_idx" }
);

userSubscriptionPaymentSchema.index(
    { userId: 1, planId: 1, status: 1, checkoutExpiresAt: -1 },
    { name: "user_sub_payment_active_checkout_idx" }
);

userSubscriptionPaymentSchema.index(
    { status: 1, createdAt: -1, _id: -1 },
    { name: "user_sub_payment_status_created_idx" }
);

export const UserSubscriptionPaymentModel =
    model<IUserSubscriptionPaymentDocument>(
        "UserSubscriptionPayment",
        userSubscriptionPaymentSchema
    );

