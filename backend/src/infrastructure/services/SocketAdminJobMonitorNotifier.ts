import type { Server } from "socket.io";
import type {
    AdminJobUpdatedEventPayload,
    IAdminJobMonitorNotifier,
} from "../../application/interfaces/admin/IAdminJobMonitorNotifier.js";

export const ADMIN_MONITORING_ROOM = "admin:monitoring";

export class SocketAdminJobMonitorNotifier
    implements IAdminJobMonitorNotifier
{
    constructor(private io?: Server) {}

    setServer(io: Server): void {
        this.io = io;
    }

    notifyJobUpdated(
        payload: Omit<AdminJobUpdatedEventPayload, "updatedAt"> & {
            updatedAt?: string;
        }
    ): void {
        if (!this.io || !payload.jobId) {
            return;
        }

        const sanitized: AdminJobUpdatedEventPayload = {
            jobType: payload.jobType,
            jobId: payload.jobId,
            ...(payload.status !== undefined ? { status: payload.status } : {}),
            ...(payload.event !== undefined ? { event: payload.event } : {}),
            updatedAt: payload.updatedAt ?? new Date().toISOString(),
        };

        this.io.to(ADMIN_MONITORING_ROOM).emit("admin_job_updated", sanitized);
    }
}

