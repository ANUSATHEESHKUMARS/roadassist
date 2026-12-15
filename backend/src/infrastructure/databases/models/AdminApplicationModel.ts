import mongoose, { Model, Schema, Types } from "mongoose";
import {
    ADMIN_ADDRESS_MAX_LENGTH,
    ADMIN_ADDRESS_MIN_LENGTH,
    ADMIN_EXPERIENCE_MAX_LENGTH,
    ADMIN_MOTIVATION_MAX_LENGTH,
    ADMIN_MOTIVATION_MIN_LENGTH,
    ADMIN_OCCUPATION_MAX_LENGTH,
    ADMIN_OCCUPATION_MIN_LENGTH,
} from "../../../domain/adminApplication/AdminApplication.ts";
import {
    ADMIN_APPLICATION_STATUSES,
    ADMIN_IDENTITY_DOCUMENT_TYPES,
    type AdminApplicationStatus,
    type AdminIdentityDocumentType,
} from "../../../domain/adminApplication/AdminApplicationStatus.ts";

export interface AdminApplicationSchemaDoc {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    applicantFullName: string;
    applicantEmail: string;
    applicantPhoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: Types.ObjectId;
    identityDocumentType: AdminIdentityDocumentType;
    termsAccepted: true;
    termsAcceptedAt: Date;
    termsVersion: string;
    status: AdminApplicationStatus;
    rejectionReason?: string;
    reviewedBy?: Types.ObjectId;
    reviewedAt?: Date;
    approvalExpiresAt?: Date;
    withdrawnAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

const AdminApplicationSchema = new Schema<AdminApplicationSchemaDoc>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        applicantFullName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
            immutable: true,
        },
        applicantEmail: {
            type: String,
            required: true,
            trim: true,
            maxlength: 320,
            immutable: true,
        },
        applicantPhoneNumber: {
            type: String,
            required: true,
            trim: true,
            maxlength: 30,
            immutable: true,
        },
        address: {
            type: String,
            required: true,
            trim: true,
            minlength: ADMIN_ADDRESS_MIN_LENGTH,
            maxlength: ADMIN_ADDRESS_MAX_LENGTH,
            immutable: true,
        },
        occupation: {
            type: String,
            required: true,
            trim: true,
            minlength: ADMIN_OCCUPATION_MIN_LENGTH,
            maxlength: ADMIN_OCCUPATION_MAX_LENGTH,
            immutable: true,
        },
        managementExperience: {
            type: String,
            trim: true,
            maxlength: ADMIN_EXPERIENCE_MAX_LENGTH,
            immutable: true,
        },
        motivation: {
            type: String,
            required: true,
            trim: true,
            minlength: ADMIN_MOTIVATION_MIN_LENGTH,
            maxlength: ADMIN_MOTIVATION_MAX_LENGTH,
            immutable: true,
        },
        identityDocumentId: {
            type: Schema.Types.ObjectId,
            ref: "AdminIdentityDocument",
            required: true,
            immutable: true,
        },
        identityDocumentType: {
            type: String,
            enum: ADMIN_IDENTITY_DOCUMENT_TYPES,
            required: true,
            immutable: true,
        },
        termsAccepted: {
            type: Boolean,
            required: true,
            immutable: true,
            validate: {
                validator: (value: boolean): boolean => value === true,
                message: "termsAccepted must be true",
            },
        },
        termsAcceptedAt: {
            type: Date,
            required: true,
            immutable: true,
        },
        termsVersion: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
            immutable: true,
        },
        status: {
            type: String,
            enum: ADMIN_APPLICATION_STATUSES,
            required: true,
            default: "pending",
        },
        rejectionReason: {
            type: String,
            trim: true,
            maxlength: 1000,
        },
        reviewedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        reviewedAt: {
            type: Date,
        },
        approvalExpiresAt: {
            type: Date,
        },
        withdrawnAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
        collection: "adminapplications",
    }
);

AdminApplicationSchema.index(
    { userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ["pending", "approved"] },
        },
        name: "admin_application_active_user_unique",
    }
);

AdminApplicationSchema.index(
    { identityDocumentId: 1 },
    {
        unique: true,
        name: "admin_application_identity_doc_unique",
    }
);

AdminApplicationSchema.index(
    { userId: 1, createdAt: -1, _id: -1 },
    { name: "admin_application_user_history_idx" }
);

AdminApplicationSchema.index(
    { userId: 1, status: 1, reviewedAt: -1, updatedAt: -1 },
    { name: "admin_application_latest_rejected_idx" }
);

AdminApplicationSchema.index(
    { status: 1, createdAt: 1 },
    { name: "admin_application_review_queue_idx" }
);

AdminApplicationSchema.index(
    { status: 1, approvalExpiresAt: 1 },
    { name: "admin_application_status_expiry_idx" }
);

AdminApplicationSchema.index(
    { reviewedAt: -1, _id: -1 },
    { name: "admin_application_reviewed_at_idx" }
);

AdminApplicationSchema.index(
    { createdAt: -1, _id: -1 },
    { name: "admin_application_created_at_idx" }
);

export const AdminApplicationModel: Model<AdminApplicationSchemaDoc> =
    (mongoose.models.AdminApplication as Model<AdminApplicationSchemaDoc>) ||
    mongoose.model<AdminApplicationSchemaDoc>(
        "AdminApplication",
        AdminApplicationSchema
    );

