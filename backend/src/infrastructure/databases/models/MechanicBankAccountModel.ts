import { model, Schema, Types, type Document } from "mongoose";
import type { BankVerificationStatus } from "../../../domain/User/entities/MechanicBankAccount.js";

export interface BankVerificationHistorySubdocument {
    mechanicId: Types.ObjectId;
    adminId?: Types.ObjectId;
    previousStatus: BankVerificationStatus | null;
    newStatus: BankVerificationStatus;
    reason?: string;
    timestamp: Date;
}

export interface MechanicBankAccountDocument extends Document {
    mechanicId: Types.ObjectId;
    accountHolderName: string;
    bankName: string;
    encryptedAccountNumber: string;
    accountLast4: string;
    maskedAccountNumber: string;
    ifscCode: string;
    upiId?: string;
    status: BankVerificationStatus;
    rejectionReason?: string;
    reviewedBy?: Types.ObjectId;
    reviewedAt?: Date;
    verificationHistory: BankVerificationHistorySubdocument[];
    createdAt: Date;
    updatedAt: Date;
}

const BANK_STATUS_VALUES: BankVerificationStatus[] = [
    "pending",
    "approved",
    "rejected",
    "changes_requested",
];

const verificationHistoryEntrySchema =
    new Schema<BankVerificationHistorySubdocument>(
        {
            mechanicId: {
                type: Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            adminId: {
                type: Schema.Types.ObjectId,
                ref: "User",
            },
            previousStatus: {
                type: String,
                enum: [...BANK_STATUS_VALUES, null],
                default: null,
            },
            newStatus: {
                type: String,
                enum: BANK_STATUS_VALUES,
                required: true,
            },
            reason: {
                type: String,
                trim: true,
            },
            timestamp: {
                type: Date,
                required: true,
                default: Date.now,
            },
        },
        { _id: false }
    );

const mechanicBankAccountSchema = new Schema<MechanicBankAccountDocument>(
    {
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true,
        },
        accountHolderName: {
            type: String,
            required: true,
            trim: true,
        },
        bankName: {
            type: String,
            required: true,
            trim: true,
        },
        encryptedAccountNumber: {
            type: String,
            required: true,
        },
        accountLast4: {
            type: String,
            required: true,
        },
        maskedAccountNumber: {
            type: String,
            required: true,
        },
        ifscCode: {
            type: String,
            required: true,
            uppercase: true,
            trim: true,
        },
        upiId: {
            type: String,
            trim: true,
        },
        status: {
            type: String,
            enum: BANK_STATUS_VALUES,
            default: "pending",
            required: true,
            index: true,
        },
        rejectionReason: {
            type: String,
            trim: true,
        },
        reviewedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        reviewedAt: {
            type: Date,
        },
        verificationHistory: {
            type: [verificationHistoryEntrySchema],
            default: [],
        },
    },
    {
        timestamps: true,
        collection: "mechanicbankaccounts",
    }
);

mechanicBankAccountSchema.index({ status: 1, updatedAt: -1 });

export const MechanicBankAccountModel = model<MechanicBankAccountDocument>(
    "MechanicBankAccount",
    mechanicBankAccountSchema
);

