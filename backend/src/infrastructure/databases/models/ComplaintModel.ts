import mongoose, { Document, Model, Schema, Types } from "mongoose";
import {
    COMPLAINT_CATEGORIES,
    COMPLAINT_SERVICE_TYPES,
    COMPLAINT_STATUSES,
    DISCIPLINARY_ACTIONS,
    OPEN_COMPLAINT_STATUSES,
    type ComplaintAuditAction,
    type ComplaintCategory,
    type ComplaintServiceType,
    type ComplaintStatus,
    type DisciplinaryAction,
} from "../../../domain/complaint/ComplaintTypes.js";

export interface IComplaintEvidenceSubdoc {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedByRole: "customer" | "mechanic";
    uploadedAt: Date;
}

export interface IComplaintAuditSubdoc {
    action: ComplaintAuditAction;
    actorId: Types.ObjectId;
    actorRole: "user" | "mechanic" | "admin";
    note?: string;
    timestamp: Date;
}

export interface IComplaintDocument extends Document {
    complaintRef: string;
    customerId: Types.ObjectId;
    mechanicId: Types.ObjectId;
    originalServiceId: Types.ObjectId;
    serviceType: ComplaintServiceType;
    category: ComplaintCategory;
    description: string;
    evidenceAttachments: IComplaintEvidenceSubdoc[];
    status: ComplaintStatus;

    assignedAdminId?: Types.ObjectId;
    claimedAt?: Date;
    responseRequestedAt?: Date;
    responseRequestedBy?: Types.ObjectId;
    responseRequestNote?: string;

    mechanicResponse?: string;
    mechanicResponseEvidence: IComplaintEvidenceSubdoc[];
    mechanicRespondedAt?: Date;

    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    investigationDecisionReason?: string;
    reviewingAdminId?: Types.ObjectId;
    reviewedAt?: Date;

    investigationHistory: IComplaintAuditSubdoc[];

    createdAt: Date;
    updatedAt: Date;
}

const EvidenceAttachmentSchema = new Schema<IComplaintEvidenceSubdoc>(
    {
        storageKey: { type: String, required: true, trim: true },
        originalName: { type: String, required: true, trim: true },
        mimeType: { type: String, required: true, trim: true },
        sizeBytes: { type: Number, required: true, min: 1 },
        uploadedByRole: {
            type: String,
            enum: ["customer", "mechanic"],
            required: true,
        },
        uploadedAt: { type: Date, required: true, default: Date.now },
    },
    { _id: false }
);

const AuditEntrySchema = new Schema<IComplaintAuditSubdoc>(
    {
        action: {
            type: String,
            enum: [
                "submitted",
                "claimed",
                "reassigned",
                "response_requested",
                "mechanic_responded",
                "substantiated",
                "dismissed",
            ],
            required: true,
        },
        actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        actorRole: {
            type: String,
            enum: ["user", "mechanic", "admin"],
            required: true,
        },
        note: { type: String, trim: true },
        timestamp: { type: Date, required: true, default: Date.now },
    },
    { _id: false }
);

const ComplaintSchema = new Schema<IComplaintDocument>(
    {
        complaintRef: {
            type: String,
            required: true,
            trim: true,
        },
        customerId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        mechanicId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        originalServiceId: {
            type: Schema.Types.ObjectId,
            required: true,
        },
        serviceType: {
            type: String,
            enum: [...COMPLAINT_SERVICE_TYPES],
            required: true,
        },
        category: {
            type: String,
            enum: [...COMPLAINT_CATEGORIES],
            required: true,
        },
        description: {
            type: String,
            required: true,
            trim: true,
        },
        evidenceAttachments: {
            type: [EvidenceAttachmentSchema],
            default: [],
        },
        status: {
            type: String,
            enum: [...COMPLAINT_STATUSES],
            required: true,
            default: "pending",
        },
        assignedAdminId: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        claimedAt: { type: Date },
        responseRequestedAt: { type: Date },
        responseRequestedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        responseRequestNote: { type: String, trim: true },
        mechanicResponse: { type: String, trim: true },
        mechanicResponseEvidence: {
            type: [EvidenceAttachmentSchema],
            default: [],
        },
        mechanicRespondedAt: { type: Date },
        disciplinaryAction: {
            type: String,
            enum: [...DISCIPLINARY_ACTIONS],
        },
        violationNumber: { type: Number, min: 1 },
        suspensionStartedAt: { type: Date },
        suspensionEndsAt: { type: Date },
        investigationDecisionReason: { type: String, trim: true },
        reviewingAdminId: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
        reviewedAt: { type: Date },
        investigationHistory: {
            type: [AuditEntrySchema],
            default: [],
        },
    },
    { timestamps: true }
);

// Atomic guarantee: at most one open complaint for the same service and mechanic
ComplaintSchema.index(
    { serviceType: 1, originalServiceId: 1, mechanicId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: [...OPEN_COMPLAINT_STATUSES] },
        },
        name: "unique_open_complaint_per_service_mechanic",
    }
);

// Atomic guarantee: at most one verified strike per service and mechanic
ComplaintSchema.index(
    { serviceType: 1, originalServiceId: 1, mechanicId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: "substantiated",
        },
        name: "unique_substantiated_complaint_per_service_mechanic",
    }
);

ComplaintSchema.index({ complaintRef: 1 }, { unique: true, name: "unique_complaint_ref" });
ComplaintSchema.index({ customerId: 1, createdAt: -1 }, { name: "customer_complaints_idx" });
ComplaintSchema.index({ mechanicId: 1, status: 1, createdAt: -1 }, { name: "mechanic_complaints_idx" });
ComplaintSchema.index({ status: 1, createdAt: -1 }, { name: "admin_status_complaints_idx" });
ComplaintSchema.index({ assignedAdminId: 1, status: 1, createdAt: -1 }, { name: "admin_assigned_complaints_idx" });

export const ComplaintModel: Model<IComplaintDocument> =
    (mongoose.models.Complaint as Model<IComplaintDocument>) ||
    mongoose.model<IComplaintDocument>("Complaint", ComplaintSchema);

