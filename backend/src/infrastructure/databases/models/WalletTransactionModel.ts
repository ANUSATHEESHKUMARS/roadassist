import { model, Schema, Types, type Document } from "mongoose";
import type {
    WalletBalanceBucket,
    WalletCurrency,
    WalletOwnerRole,
    WalletOwnerType,
    WalletReferenceType,
    WalletTransactionDirection,
    WalletTransactionStatus,
    WalletTransactionType,
} from "../../../domain/User/Types/WalletTypes.js";

export interface IWalletTransactionDocument extends Document {
    walletId: Types.ObjectId;
    ownerType: WalletOwnerType;
    ownerId?: Types.ObjectId;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    type: WalletTransactionType;
    direction: WalletTransactionDirection;
    balanceBucket: WalletBalanceBucket;
    amountPaise: number;
    currency: WalletCurrency;
    previousBalancePaise: number;
    newBalancePaise: number;
    status: WalletTransactionStatus;
    referenceType: WalletReferenceType;
    referenceId: string;
    bookingId?: Types.ObjectId;
    paymentId?: Types.ObjectId;
    allocationId?: Types.ObjectId;
    emergencyRequestId?: Types.ObjectId;
    emergencyPaymentId?: Types.ObjectId;
    emergencyAllocationId?: Types.ObjectId;
    withdrawalId?: Types.ObjectId;
    payoutId?: Types.ObjectId;
    reversedTransactionId?: Types.ObjectId;
    idempotencyKey: string;
    description: string;
    metadata?: Map<string, string>;
    createdAt: Date;
}

const TRANSACTION_TYPES: WalletTransactionType[] = [
    "BOOKING_EARNING_PENDING",
    "BOOKING_EARNING_RELEASED",
    "EMERGENCY_EARNING_PENDING",
    "EMERGENCY_EARNING_RELEASED",
    "PLATFORM_REVENUE_CREDITED",
    "EMERGENCY_PLATFORM_REVENUE_CREDITED",
    "WITHDRAWAL_REQUESTED",
    "WITHDRAWAL_RESERVED",
    "WITHDRAWAL_APPROVED",
    "WITHDRAWAL_REJECTED",
    "PAYOUT_SUCCESS",
    "PAYOUT_FAILED",
    "REFUND_ADJUSTMENT",
    "REVERSAL_ADJUSTMENT",
];

const walletTransactionSchema = new Schema<IWalletTransactionDocument>(
    {
        walletId: {
            type: Schema.Types.ObjectId,
            ref: "Wallet",
            required: true,
        },
        ownerType: {
            type: String,
            enum: ["user", "system"],
            required: true,
        },
        ownerId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: false,
        },
        ownerRole: {
            type: String,
            enum: ["mechanic", "admin", "platform_revenue"],
            required: true,
        },
        ownerKey: {
            type: String,
            required: true,
            trim: true,
        },
        type: {
            type: String,
            enum: TRANSACTION_TYPES,
            required: true,
        },
        direction: {
            type: String,
            enum: ["credit", "debit"],
            required: true,
        },
        balanceBucket: {
            type: String,
            enum: ["pending", "available", "reserved"],
            required: true,
        },
        amountPaise: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: (value: number) =>
                    Number.isSafeInteger(value) && value > 0,
                message: "Transaction amountPaise must be a positive integer",
            },
        },
        currency: {
            type: String,
            enum: ["INR"],
            default: "INR",
            required: true,
            uppercase: true,
            trim: true,
        },
        previousBalancePaise: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: (value: number) =>
                    Number.isSafeInteger(value) && value >= 0,
                message:
                    "previousBalancePaise must be a non-negative integer",
            },
        },
        newBalancePaise: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: (value: number) =>
                    Number.isSafeInteger(value) && value >= 0,
                message: "newBalancePaise must be a non-negative integer",
            },
        },
        status: {
            type: String,
            enum: ["posted", "reversed"],
            default: "posted",
            required: true,
        },
        referenceType: {
            type: String,
            enum: [
                "payment_allocation",
                "emergency_payment_allocation",
                "booking",
                "withdrawal_request",
                "payout",
                "manual_adjustment",
            ],
            required: true,
        },
        referenceId: {
            type: String,
            required: true,
            trim: true,
        },
        bookingId: {
            type: Schema.Types.ObjectId,
            ref: "Booking",
            required: false,
        },
        paymentId: {
            type: Schema.Types.ObjectId,
            ref: "Payment",
            required: false,
        },
        allocationId: {
            type: Schema.Types.ObjectId,
            ref: "PaymentAllocation",
            required: false,
        },
        emergencyRequestId: {
            type: Schema.Types.ObjectId,
            ref: "EmergencyRequest",
            required: false,
        },
        emergencyPaymentId: {
            type: Schema.Types.ObjectId,
            ref: "EmergencyPayment",
            required: false,
        },
        emergencyAllocationId: {
            type: Schema.Types.ObjectId,
            ref: "EmergencyPaymentAllocation",
            required: false,
        },
        withdrawalId: {
            type: Schema.Types.ObjectId,
            required: false,
        },
        payoutId: {
            type: Schema.Types.ObjectId,
            required: false,
        },
        reversedTransactionId: {
            type: Schema.Types.ObjectId,
            ref: "WalletTransaction",
            required: false,
        },
        idempotencyKey: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        description: {
            type: String,
            required: true,
            trim: true,
        },
        metadata: {
            type: Map,
            of: String,
            required: false,
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
        collection: "wallettransactions",
    }
);

walletTransactionSchema.index({ walletId: 1, createdAt: -1 });
walletTransactionSchema.index({ referenceType: 1, referenceId: 1, createdAt: -1 });
walletTransactionSchema.index({ bookingId: 1, createdAt: -1 }, { sparse: true });

function blockLedgerMutation(): never {
    throw new Error(
        "Wallet ledger entries are immutable; create a reversal or adjustment entry instead"
    );
}

walletTransactionSchema.pre(
    [
        "updateOne",
        "updateMany",
        "findOneAndUpdate",
        "replaceOne",
        "deleteOne",
        "deleteMany",
        "findOneAndDelete",
    ],
    function () {
        blockLedgerMutation();
    }
);

export const WalletTransactionModel = model<IWalletTransactionDocument>(
    "WalletTransaction",
    walletTransactionSchema
);

