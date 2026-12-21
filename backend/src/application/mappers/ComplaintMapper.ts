import { Types } from "mongoose";
import { Complaint, type ComplaintProps } from "../../domain/complaint/Complaint.js";
import type { IComplaintDocument } from "../../infrastructure/databases/models/ComplaintModel.js";

export class ComplaintMapper {
    static toDomain(document: IComplaintDocument): Complaint {
        const props: ComplaintProps = {
            id: document._id.toString(),
            complaintRef: document.complaintRef,
            customerId: document.customerId.toString(),
            mechanicId: document.mechanicId.toString(),
            originalServiceId: document.originalServiceId.toString(),
            serviceType: document.serviceType,
            category: document.category,
            description: document.description,
            evidenceAttachments: (document.evidenceAttachments ?? []).map((item) => ({
                storageKey: item.storageKey,
                originalName: item.originalName,
                mimeType: item.mimeType,
                sizeBytes: item.sizeBytes,
                uploadedByRole: item.uploadedByRole,
                uploadedAt: item.uploadedAt,
            })),
            status: document.status,
            ...(document.assignedAdminId
                ? { assignedAdminId: document.assignedAdminId.toString() }
                : {}),
            ...(document.claimedAt !== undefined
                ? { claimedAt: document.claimedAt }
                : {}),
            ...(document.responseRequestedAt !== undefined
                ? { responseRequestedAt: document.responseRequestedAt }
                : {}),
            ...(document.responseRequestedBy
                ? { responseRequestedBy: document.responseRequestedBy.toString() }
                : {}),
            ...(document.responseRequestNote !== undefined
                ? { responseRequestNote: document.responseRequestNote }
                : {}),
            ...(document.mechanicResponse !== undefined
                ? { mechanicResponse: document.mechanicResponse }
                : {}),
            mechanicResponseEvidence: (document.mechanicResponseEvidence ?? []).map(
                (item) => ({
                    storageKey: item.storageKey,
                    originalName: item.originalName,
                    mimeType: item.mimeType,
                    sizeBytes: item.sizeBytes,
                    uploadedByRole: item.uploadedByRole,
                    uploadedAt: item.uploadedAt,
                })
            ),
            ...(document.mechanicRespondedAt !== undefined
                ? { mechanicRespondedAt: document.mechanicRespondedAt }
                : {}),
            ...(document.disciplinaryAction !== undefined
                ? { disciplinaryAction: document.disciplinaryAction }
                : {}),
            ...(document.violationNumber !== undefined
                ? { violationNumber: document.violationNumber }
                : {}),
            ...(document.suspensionStartedAt !== undefined
                ? { suspensionStartedAt: document.suspensionStartedAt }
                : {}),
            ...(document.suspensionEndsAt !== undefined
                ? { suspensionEndsAt: document.suspensionEndsAt }
                : {}),
            ...(document.investigationDecisionReason !== undefined
                ? {
                      investigationDecisionReason:
                          document.investigationDecisionReason,
                  }
                : {}),
            ...(document.reviewingAdminId
                ? { reviewingAdminId: document.reviewingAdminId.toString() }
                : {}),
            ...(document.reviewedAt !== undefined
                ? { reviewedAt: document.reviewedAt }
                : {}),
            investigationHistory: (document.investigationHistory ?? []).map(
                (entry) => ({
                    action: entry.action,
                    actorId: entry.actorId.toString(),
                    actorRole: entry.actorRole,
                    ...(entry.note !== undefined ? { note: entry.note } : {}),
                    timestamp: entry.timestamp,
                })
            ),
            ...(document.createdAt !== undefined
                ? { createdAt: document.createdAt }
                : {}),
            ...(document.updatedAt !== undefined
                ? { updatedAt: document.updatedAt }
                : {}),
        };

        return Complaint.create(props);
    }

    static toPersistence(complaint: Complaint): Record<string, unknown> {
        return {
            ...(complaint.complaintRef
                ? { complaintRef: complaint.complaintRef }
                : {}),
            customerId: new Types.ObjectId(complaint.customerId),
            mechanicId: new Types.ObjectId(complaint.mechanicId),
            originalServiceId: new Types.ObjectId(complaint.originalServiceId),
            serviceType: complaint.serviceType,
            category: complaint.category,
            description: complaint.description,
            evidenceAttachments: complaint.evidenceAttachments,
            status: complaint.status,
            ...(complaint.assignedAdminId
                ? {
                      assignedAdminId: new Types.ObjectId(
                          complaint.assignedAdminId
                      ),
                  }
                : {}),
            ...(complaint.claimedAt !== undefined
                ? { claimedAt: complaint.claimedAt }
                : {}),
            ...(complaint.responseRequestedAt !== undefined
                ? { responseRequestedAt: complaint.responseRequestedAt }
                : {}),
            ...(complaint.responseRequestedBy
                ? {
                      responseRequestedBy: new Types.ObjectId(
                          complaint.responseRequestedBy
                      ),
                  }
                : {}),
            ...(complaint.responseRequestNote !== undefined
                ? { responseRequestNote: complaint.responseRequestNote }
                : {}),
            ...(complaint.mechanicResponse !== undefined
                ? { mechanicResponse: complaint.mechanicResponse }
                : {}),
            mechanicResponseEvidence: complaint.mechanicResponseEvidence,
            ...(complaint.mechanicRespondedAt !== undefined
                ? { mechanicRespondedAt: complaint.mechanicRespondedAt }
                : {}),
            ...(complaint.disciplinaryAction !== undefined
                ? { disciplinaryAction: complaint.disciplinaryAction }
                : {}),
            ...(complaint.violationNumber !== undefined
                ? { violationNumber: complaint.violationNumber }
                : {}),
            ...(complaint.suspensionStartedAt !== undefined
                ? { suspensionStartedAt: complaint.suspensionStartedAt }
                : {}),
            ...(complaint.suspensionEndsAt !== undefined
                ? { suspensionEndsAt: complaint.suspensionEndsAt }
                : {}),
            ...(complaint.investigationDecisionReason !== undefined
                ? {
                      investigationDecisionReason:
                          complaint.investigationDecisionReason,
                  }
                : {}),
            ...(complaint.reviewingAdminId
                ? {
                      reviewingAdminId: new Types.ObjectId(
                          complaint.reviewingAdminId
                      ),
                  }
                : {}),
            ...(complaint.reviewedAt !== undefined
                ? { reviewedAt: complaint.reviewedAt }
                : {}),
            investigationHistory: complaint.investigationHistory.map((entry) => ({
                action: entry.action,
                actorId: new Types.ObjectId(entry.actorId),
                actorRole: entry.actorRole,
                ...(entry.note !== undefined ? { note: entry.note } : {}),
                timestamp: entry.timestamp,
            })),
        };
    }
}

