import mongoose, { Model, Schema, Types } from "mongoose";
import {
    ADMIN_IDENTITY_DOCUMENT_TYPES,
    ADMIN_IDENTITY_SCAN_STATUSES,
    ADMIN_IDENTITY_UPLOAD_STATUSES,
    ADMIN_IDENTITY_VERIFICATION_STATUSES,
    type AdminIdentityDocumentType,
    type AdminIdentityScanStatus,
    type AdminIdentityUploadStatus,
    type AdminIdentityVerificationStatus,
} from "../../../domain/adminApplication/AdminApplicationStatus.ts";
import {
    ADMIN_IDENTITY_ALLOWED_MIME_TYPES,
    ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
    ADMIN_IDENTITY_ORIGINAL_FILENAME_MAX_LENGTH,
    type AdminIdentityAllowedMimeType,
} from "../../../domain/adminApplication/AdminIdentityDocument.ts";

export interface AdminIdentityDocumentSchemaDoc {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    documentType: AdminIdentityDocumentType;
    storageKey: string;
    originalFileName: string;
    verifiedMimeType: AdminIdentityAllowedMimeType;
    fileSizeBytes: number;
    uploadStatus: AdminIdentityUploadStatus;
    attachedApplicationId: Types.ObjectId | null;
    uploadedAt: Date;
    scanStatus?: AdminIdentityScanStatus;
    scanProvider?: string;
    scanReference?: string;
    scanFailureReason?: string;
    scannedAt?: Date;
    objectVersionId?: string;
    objectETag?: string;
    identityVerificationStatus?: AdminIdentityVerificationStatus;
    identityVerifiedBy?: Types.ObjectId;
    identityVerifiedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

const AdminIdentityDocumentSchema = new Schema<AdminIdentityDocumentSchemaDoc>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            immutable: true,
        },
        documentType: {
            type: String,
            enum: ADMIN_IDENTITY_DOCUMENT_TYPES,
            required: true,
            immutable: true,
        },
        storageKey: {
            type: String,
            required: true,
            trim: true,
            immutable: true,
        },
        originalFileName: {
            type: String,
            required: true,
            trim: true,
            maxlength: ADMIN_IDENTITY_ORIGINAL_FILENAME_MAX_LENGTH,
            immutable: true,
        },
        verifiedMimeType: {
            type: String,
            enum: ADMIN_IDENTITY_ALLOWED_MIME_TYPES,
            required: true,
            immutable: true,
        },
        fileSizeBytes: {
            type: Number,
            required: true,
            min: 1,
            max: ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
            immutable: true,
            validate: {
                validator: (value: number): boolean =>
                    Number.isSafeInteger(value) &&
                    value > 0 &&
                    value <= ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
                message: `fileSizeBytes must be between 1 and ${ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES}`,
            },
        },
        uploadStatus: {
            type: String,
            enum: ADMIN_IDENTITY_UPLOAD_STATUSES,
            required: true,
            default: "uploaded",
        },
        attachedApplicationId: {
            type: Schema.Types.ObjectId,
            ref: "AdminApplication",
            default: null,
        },
        uploadedAt: {
            type: Date,
            required: true,
            immutable: true,
        },
        scanStatus: {
            type: String,
            enum: ADMIN_IDENTITY_SCAN_STATUSES,
            required: true,
            default: "pending",
        },
        scanProvider: {
            type: String,
            trim: true,
            maxlength: 64,
        },
        scanReference: {
            type: String,
            trim: true,
            maxlength: 256,
        },
        scanFailureReason: {
            type: String,
            trim: true,
            maxlength: 500,
        },
        scannedAt: {
            type: Date,
        },
        objectVersionId: {
            type: String,
            trim: true,
            maxlength: 256,
        },
        objectETag: {
            type: String,
            trim: true,
            maxlength: 256,
        },
        identityVerificationStatus: {
            type: String,
            enum: ADMIN_IDENTITY_VERIFICATION_STATUSES,
            required: true,
            default: "pending",
        },
        identityVerifiedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        identityVerifiedAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
        collection: "adminidentitydocuments",
    }
);

AdminIdentityDocumentSchema.index(
    { storageKey: 1 },
    { unique: true, name: "admin_identity_doc_storage_key_unique" }
);

AdminIdentityDocumentSchema.index(
    { attachedApplicationId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            attachedApplicationId: { $type: "objectId" },
        },
        name: "admin_identity_doc_attached_app_unique",
    }
);

AdminIdentityDocumentSchema.index(
    { userId: 1, uploadStatus: 1, uploadedAt: -1 },
    { name: "admin_identity_doc_owner_state_idx" }
);

AdminIdentityDocumentSchema.index(
    { scanStatus: 1, identityVerificationStatus: 1 },
    { name: "admin_identity_doc_security_state_idx" }
);

export const AdminIdentityDocumentModel: Model<AdminIdentityDocumentSchemaDoc> =
    (mongoose.models
        .AdminIdentityDocument as Model<AdminIdentityDocumentSchemaDoc>) ||
    mongoose.model<AdminIdentityDocumentSchemaDoc>(
        "AdminIdentityDocument",
        AdminIdentityDocumentSchema
    );

