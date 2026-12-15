import type { Server } from "socket.io";
import type {
    AdminJobUpdatedEventPayload,
    IAdminJobMonitorNotifier,
} from "../../application/interfaces/admin/IAdminJobMonitorNotifier.js";
import type { ISocketSessionInvalidator } from "../../application/interfaces/ISocketSessionInvalidator.js";

export const ADMIN_MONITORING_ROOM = "admin:monitoring";
export const buildUserSocketRoom = (userId: string): string =>
    `user-socket:${userId}`;
export const buildAdminSocketRoom = (userId: string): string =>
    `admin-socket:${userId}`;

export class SocketAdminJobMonitorNotifier
    implements IAdminJobMonitorNotifier, ISocketSessionInvalidator
{
    private readonly adminSessionExpiries = new Map<string, number | null>();

    constructor(
        private io?: Server,
        private readonly clock: () => Date = () => new Date()
    ) {}

    setServer(io: Server): void {
        this.io = io;
    }

    registerAdminSession(userId: string, expiresAtMs: number | null): void {
        if (!userId) {
            return;
        }
        this.adminSessionExpiries.set(userId, expiresAtMs);
    }

    unregisterAdminSession(userId: string): void {
        if (!userId) {
            return;
        }
        this.adminSessionExpiries.delete(userId);
    }

    private evictExpiredAdminSessions(): void {
        const nowMs = this.clock().getTime();
        for (const [userId, expiresAtMs] of this.adminSessionExpiries.entries()) {
            if (expiresAtMs !== null && expiresAtMs <= nowMs) {
                this.revokeAdminAccess(userId);
            }
        }
    }

    notifyJobUpdated(
        payload: Omit<AdminJobUpdatedEventPayload, "updatedAt"> & {
            updatedAt?: string;
        }
    ): void {
        if (!this.io || !payload.jobId) {
            return;
        }

        this.evictExpiredAdminSessions();

        const sanitized: AdminJobUpdatedEventPayload = {
            jobType: payload.jobType,
            jobId: payload.jobId,
            ...(payload.status !== undefined ? { status: payload.status } : {}),
            ...(payload.event !== undefined ? { event: payload.event } : {}),
            updatedAt: payload.updatedAt ?? new Date().toISOString(),
        };

        this.io.to(ADMIN_MONITORING_ROOM).emit("admin_job_updated", sanitized);
    }

    disconnectUser(userId: string): void {
        if (!this.io || !userId) {
            return;
        }

        this.adminSessionExpiries.delete(userId);
        const userRoom = buildUserSocketRoom(userId);
        const adminRoom = buildAdminSocketRoom(userId);
        this.io.in(adminRoom).socketsLeave?.(ADMIN_MONITORING_ROOM);
        this.io.in(userRoom).disconnectSockets?.(true);
        this.io.in(adminRoom).disconnectSockets?.(true);
    }

    revokeAdminAccess(userId: string): void {
        if (!this.io || !userId) {
            return;
        }

        this.adminSessionExpiries.delete(userId);
        const adminRoom = buildAdminSocketRoom(userId);
        this.io.in(adminRoom).socketsLeave?.(ADMIN_MONITORING_ROOM);
        this.io.in(adminRoom).disconnectSockets?.(true);
    }
}
