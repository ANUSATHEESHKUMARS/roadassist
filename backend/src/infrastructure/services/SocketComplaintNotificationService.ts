import type { Server } from "socket.io";
import type { IComplaintNotificationService } from "../../application/interfaces/complaint/IComplaintNotificationService.js";
import type { Complaint } from "../../domain/complaint/Complaint.js";
import type {
    DisciplinaryAction,
    MechanicOperationalStatus,
} from "../../domain/complaint/ComplaintTypes.js";
import { ADMIN_MONITORING_ROOM } from "./SocketAdminJobMonitorNotifier.js";

export class SocketComplaintNotificationService
    implements IComplaintNotificationService
{
    constructor(private io?: Server) {}

    setServer(io: Server): void {
        this.io = io;
    }

    private emitComplaintEvent(
        complaint: Complaint,
        eventType: string,
        extra: Record<string, unknown> = {}
    ): void {
        if (!this.io || !complaint.id) {
            return;
        }

        const adminPayload = {
            complaintId: complaint.id,
            complaintRef: complaint.complaintRef,
            serviceType: complaint.serviceType,
            originalServiceId: complaint.originalServiceId,
            category: complaint.category,
            status: complaint.status,
            eventType,
            timestamp: new Date().toISOString(),
            ...extra,
        };

        // Never include private notes/evidence URLs in notifications; recipients fetch authoritative details via REST
        this.io
            .to(ADMIN_MONITORING_ROOM)
            .emit("admin_complaint_updated", adminPayload);

        this.io
            .to(`user:${complaint.customerId}`)
            .emit("customer_complaint_updated", {
                complaintId: complaint.id,
                complaintRef: complaint.complaintRef,
                status: complaint.status,
                eventType,
                timestamp: adminPayload.timestamp,
                ...(extra.disciplinaryAction !== undefined
                    ? { disciplinaryAction: extra.disciplinaryAction }
                    : {}),
            });

        this.io
            .to(`mechanic:${complaint.mechanicId}`)
            .emit("mechanic_complaint_updated", {
                complaintId: complaint.id,
                complaintRef: complaint.complaintRef,
                status: complaint.status,
                eventType,
                timestamp: adminPayload.timestamp,
                ...extra,
            });
    }

    async notifyComplaintSubmitted(complaint: Complaint): Promise<void> {
        this.emitComplaintEvent(complaint, "complaint_submitted");
    }

    async notifyInvestigationClaimed(complaint: Complaint): Promise<void> {
        this.emitComplaintEvent(complaint, "complaint_claimed");
    }

    async notifyMechanicResponseRequested(complaint: Complaint): Promise<void> {
        this.emitComplaintEvent(complaint, "mechanic_response_requested");
    }

    async notifyMechanicResponseSubmitted(complaint: Complaint): Promise<void> {
        this.emitComplaintEvent(complaint, "mechanic_response_submitted");
    }

    async notifyComplaintDismissed(complaint: Complaint): Promise<void> {
        this.emitComplaintEvent(complaint, "complaint_dismissed");
    }

    async notifyComplaintSubstantiatedAndDisciplinaryApplied(params: {
        complaint: Complaint;
        disciplinaryAction: DisciplinaryAction;
        violationNumber: number;
        operationalStatus: MechanicOperationalStatus;
        suspendedUntil?: Date;
    }): Promise<void> {
        this.emitComplaintEvent(
            params.complaint,
            "complaint_disciplinary_applied",
            {
                disciplinaryAction: params.disciplinaryAction,
                violationNumber: params.violationNumber,
                operationalStatus: params.operationalStatus,
                ...(params.suspendedUntil !== undefined
                    ? { suspendedUntil: params.suspendedUntil.toISOString() }
                    : {}),
            }
        );
    }
}

