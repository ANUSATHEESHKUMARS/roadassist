import { model, Schema, Types, type Document } from "mongoose";
import type {
    WalletCurrency,
    WalletOwnerRole,
    WalletOwnerType,
} from "../../../domain/User/Types/WalletTypes.js";

export interface IWalletDocument extends Document {
    ownerType: WalletOwnerType;
    ownerId?: Types.ObjectId;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    currency: WalletCurrency;
    isWithdrawable: boolean;
    pendingBalancePaise: number;
    availableBalancePaise: number;
    reservedBalancePaise: number;
    totalWithdrawnPaise: number;
    totalEarningsPaise: number;
    createdAt: Date;
    updatedAt: Date;
}

const integerPaiseField = {
    type: Number,
    required: true,
    default: 0,
    min: 0,
    validate: {
        validator: (value: number) => Number.isSafeInteger(value) && value >= 0,
        message: "Wallet balance fields must be non-negative integers in paise",
    },
};

const walletSchema = new Schema<IWalletDocument>(
    {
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
        currency: {
            type: String,
            enum: ["INR"],
            default: "INR",
            required: true,
            uppercase: true,
            trim: true,
        },
        isWithdrawable: {
            type: Boolean,
            required: true,
            default: true,
        },
        pendingBalancePaise: integerPaiseField,
        availableBalancePaise: integerPaiseField,
        reservedBalancePaise: integerPaiseField,
        totalWithdrawnPaise: integerPaiseField,
        totalEarningsPaise: integerPaiseField,
    },
    {
        timestamps: true,
        collection: "wallets",
    }
);

walletSchema.index({ ownerRole: 1, ownerKey: 1 }, { unique: true });
walletSchema.index({ ownerId: 1, ownerRole: 1 }, { sparse: true });

export const WalletModel = model<IWalletDocument>("Wallet", walletSchema);

