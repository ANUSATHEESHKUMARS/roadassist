import { model, Schema, Types, type Document } from "mongoose";
import type {
    AllocationSettlementStatus,
    AllocationStatus,
} from "../../../domain/User/Types/BookingTypes.js";
import type { WalletCurrency } from "../../../domain/User/Types/WalletTypes.js";

export interface IEmergencyPaymentAllocationDocument extends Document {
    emergencyPaymentId: Types.ObjectId;
    emergencyRequestId: Types.ObjectId;
    estimateId: Types.ObjectId;
    mechanicId: Types.ObjectId;
    totalAmountPaise: number;
    mechanicSharePaise: number;
    platformSharePaise: number;
    adminSharePaise: number;
    currency: WalletCurrency;
    status: AllocationStatus;
    settlementStatus: AllocationSettlementStatus;
    allocatedAt?: Date;
    settledAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const emergencyPaymentAllocationSchema =
    new Schema<IEmergencyPaymentAllocationDocument>(
        {
            emergencyPaymentId: {
                type: Schema.Types.ObjectId,
                ref: "EmergencyPayment",
                required: true,
                unique: true,
            },
            emergencyRequestId: {
                type: Schema.Types.ObjectId,
                ref: "EmergencyRequest",
                required: true,
            },
            estimateId: {
                type: Schema.Types.ObjectId,
                ref: "EmergencyEstimate",
                required: true,
            },
            mechanicId: {
                type: Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            totalAmountPaise: {
                type: Number,
                required: true,
                min: 1,
                validate: {
                    validator: (value: number) =>
                        Number.isSafeInteger(value) && value > 0,
                    message: "totalAmountPaise must be a positive integer",
                },
            },
            mechanicSharePaise: {
                type: Number,
                required: true,
                min: 0,
                validate: {
                    validator: (value: number) =>
                        Number.isSafeInteger(value) && value >= 0,
                    message:
                        "mechanicSharePaise must be a non-negative integer",
                },
            },
            platformSharePaise: {
                type: Number,
                required: true,
                min: 0,
                validate: {
                    validator: (value: number) =>
                        Number.isSafeInteger(value) && value >= 0,
                    message:
                        "platformSharePaise must be a non-negative integer",
                },
            },
            adminSharePaise: {
                type: Number,
                required: true,
                default: 0,
                min: 0,
                validate: {
                    validator: (value: number) =>
                        Number.isSafeInteger(value) && value === 0,
                    message: "adminSharePaise must be 0 for emergency jobs",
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
            status: {
                type: String,
                enum: ["pending", "allocated", "reversed"],
                default: "allocated",
                required: true,
            },
            settlementStatus: {
                type: String,
                enum: [
                    "pending",
                    "pending_wallet_credited",
                    "processing",
                    "settled",
                    "failed",
                    "reversed",
                ],
                default: "pending",
                required: true,
            },
            allocatedAt: {
                type: Date,
                required: false,
            },
            settledAt: {
                type: Date,
                required: false,
            },
        },
        {
            timestamps: true,
            collection: "emergencypaymentallocations",
        }
    );

emergencyPaymentAllocationSchema.index({ emergencyRequestId: 1 });
emergencyPaymentAllocationSchema.index({ mechanicId: 1, settlementStatus: 1 });
emergencyPaymentAllocationSchema.index({ settlementStatus: 1, createdAt: -1 });

export const EmergencyPaymentAllocationModel =
    model<IEmergencyPaymentAllocationDocument>(
        "EmergencyPaymentAllocation",
        emergencyPaymentAllocationSchema
    );

