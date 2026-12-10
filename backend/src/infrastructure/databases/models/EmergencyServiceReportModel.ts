import { model, Schema, Types, Document } from "mongoose";
import type { EmergencyIssueCategory } from "../../../domain/User/entities/EmergencyRequest.js";
import type { EmergencyServiceReportProps } from "../../../domain/User/entities/EmergencyWorkflow.js";

export interface IEmergencyServiceReportDocument extends Document {
    reportReference: string;
    emergencyRequestId: Types.ObjectId;
    serviceDate: Date;
    completedAt: Date;
    issueCategory: EmergencyIssueCategory;
    issueTitle: string;
    issueDescription?: string;
    serviceAddress?: string;
    latitude: number;
    longitude: number;
    customer: EmergencyServiceReportProps["customer"];
    mechanic: EmergencyServiceReportProps["mechanic"];
    vehicle: EmergencyServiceReportProps["vehicle"];
    inspection: EmergencyServiceReportProps["inspection"];
    approvedEstimate: EmergencyServiceReportProps["approvedEstimate"];
    estimateHistoryCount: number;
    payment: EmergencyServiceReportProps["payment"];
    repair: EmergencyServiceReportProps["repair"];
    createdAt: Date;
    updatedAt: Date;
}

const emergencyServiceReportSchema =
    new Schema<IEmergencyServiceReportDocument>(
        {
            reportReference: {
                type: String,
                required: true,
                unique: true,
                trim: true,
            },
            emergencyRequestId: {
                type: Schema.Types.ObjectId,
                ref: "EmergencyRequest",
                required: true,
                unique: true,
                index: true,
            },
            serviceDate: { type: Date, required: true },
            completedAt: { type: Date, required: true },
            issueCategory: { type: String, required: true, trim: true },
            issueTitle: { type: String, required: true, trim: true },
            issueDescription: { type: String, trim: true },
            serviceAddress: { type: String, trim: true },
            latitude: { type: Number, required: true },
            longitude: { type: Number, required: true },
            customer: { type: Schema.Types.Mixed, required: true },
            mechanic: { type: Schema.Types.Mixed, required: true },
            vehicle: { type: Schema.Types.Mixed, required: true },
            inspection: { type: Schema.Types.Mixed, required: true },
            approvedEstimate: { type: Schema.Types.Mixed, required: true },
            estimateHistoryCount: { type: Number, required: true, min: 1 },
            payment: { type: Schema.Types.Mixed, required: true },
            repair: { type: Schema.Types.Mixed, required: true },
        },
        { timestamps: true, versionKey: false }
    );

emergencyServiceReportSchema.index({ "customer.userId": 1, createdAt: -1 });
emergencyServiceReportSchema.index({ "mechanic.mechanicId": 1, createdAt: -1 });

export const EmergencyServiceReportModel =
    model<IEmergencyServiceReportDocument>(
        "EmergencyServiceReport",
        emergencyServiceReportSchema
    );
