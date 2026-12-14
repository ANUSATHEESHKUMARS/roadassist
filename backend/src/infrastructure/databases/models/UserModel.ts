import { Schema, model, Document, Types } from 'mongoose';

export interface IUserDocuments extends Document {

    fullName: string,
    email: string,
    phoneNumber: string,
    password: string,
    roles: UserRole[],
    googleId?: string,
    authProvider: AuthProvider,
    status: UserStatus,
    activeRole: UserRole,
    isGrandfatheredAdmin?: boolean,
    adminGrandfatheredAt?: Date,
    adminSuspended?: boolean,
    adminSuspensionReason?: string,
    adminSuspendedAt?: Date,
    adminSuspendedBy?: Types.ObjectId | string,
    adminRestorationReason?: string,
    adminRestoredAt?: Date,
    adminRestoredBy?: Types.ObjectId | string

}

const userSchema = new Schema<IUserDocuments>({
    fullName: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    phoneNumber: {
        type: String,
        required: false
    },
    password: {
        type: String,
        required: false
    },
    roles: {
        type: [{
            type: String,
            enum: ["user", "mechanic", "admin", "superadmin"]
        }],
        required: true,
        default: ["user"]
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    authProvider: {
        type: String,
        enum: ["LOCAL", "GOOGLE"],
        default: "LOCAL"
    },
    status: {
        type: String,
        required: true,
        enum: ["active", "blocked"],
        default: "active"
    },
    activeRole: {
        type: String,
        required: true,
        enum: ["user", "mechanic", "admin", "superadmin"],
        default: "user"
    },
    isGrandfatheredAdmin: {
        type: Boolean,
        required: true,
        default: false
    },
    adminGrandfatheredAt: {
        type: Date,
        required: false
    },
    adminSuspended: {
        type: Boolean,
        required: true,
        default: false
    },
    adminSuspensionReason: {
        type: String,
        trim: true,
        maxlength: 500,
        required: false
    },
    adminSuspendedAt: {
        type: Date,
        required: false
    },
    adminSuspendedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: false
    },
    adminRestorationReason: {
        type: String,
        trim: true,
        maxlength: 500,
        required: false
    },
    adminRestoredAt: {
        type: Date,
        required: false
    },
    adminRestoredBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: false
    }



})

userSchema.index({ roles: 1, _id: -1 }, { name: "user_roles_id_idx" })
export type UserRole =
    | "user"
    | "mechanic"
    | "admin"
    | "superadmin"

export type AuthProvider =
    | "LOCAL"
    | "GOOGLE"


export type UserStatus =
    | "active"
    | "blocked"

export const UserModel = model<IUserDocuments>("User", userSchema)
