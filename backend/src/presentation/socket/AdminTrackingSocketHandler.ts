import type { Socket } from "socket.io";
import type { IAdminSubscriptionEntitlementService } from "../../application/interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import type { IMechanicLocationStore } from "../../application/interfaces/mechanic/IMechanicLocationStore.js";
import type { IEmergencyRequestRepository } from "../../domain/repositories/IEmergencyRequestRepository.js";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";
import { ADMIN_MONITORING_ROOM } from "../../infrastructure/services/SocketAdminJobMonitorNotifier.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export class AdminTrackingSocketHandler {
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicLocationStore: IMechanicLocationStore,
        private readonly adminEntitlementService?: IAdminSubscriptionEntitlementService
    ) {}

    async ensureAdminSocketEntitled(socket: Socket): Promise<boolean> {
        const userId = String(socket.data.userId ?? "");
        const activeRole = socket.data.activeRole;
        const roles = socket.data.roles;

        if (
            activeRole !== "admin" ||
            !Array.isArray(roles) ||
            !roles.includes("admin")
        ) {
            return false;
        }

        const user = userId ? await this.userRepository.findById(userId) : null;
        const entitlement =
            user && this.adminEntitlementService
                ? await this.adminEntitlementService.evaluateEntitlement(user)
                : { entitled: true };

        if (
            !user ||
            user.status !== "active" ||
            !user.roles.includes("admin") ||
            user.activeRole !== "admin" ||
            !entitlement.entitled
        ) {
            await socket.leave(ADMIN_MONITORING_ROOM);
            if (socket.rooms instanceof Set) {
                for (const joinedRoom of socket.rooms) {
                    if (joinedRoom.startsWith("emergency-tracking:")) {
                        await socket.leave(joinedRoom);
                    }
                }
            }
            if (typeof socket.disconnect === "function") {
                socket.disconnect(true);
            }
            return false;
        }

        return true;
    }

    register(socket: Socket): void {
        socket.on(
            "join_admin_emergency_tracking",
            async (data: { requestId?: string }) => {
                try {
                    const entitled = await this.ensureAdminSocketEntitled(socket);
                    if (!entitled) {
                        throw new Error("Admin account is not authorized");
                    }

                    const requestId =
                        data && typeof data.requestId === "string"
                            ? data.requestId.trim()
                            : "";
                    if (!OBJECT_ID_REGEX.test(requestId)) {
                        throw new Error("Valid emergency request ID is required");
                    }

                    const request =
                        await this.emergencyRequestRepository.findById(
                            requestId
                        );
                    if (!request) {
                        throw new Error("Emergency request not found");
                    }

                    if (
                        request.status !== "on_the_way" ||
                        !request.assignedMechanicId
                    ) {
                        throw new Error(
                            "Live location tracking is only available while the mechanic is on the way"
                        );
                    }

                    const room = `emergency-tracking:${requestId}`;
                    await socket.join(room);

                    socket.emit("admin_emergency_tracking_joined", {
                        requestId,
                        message: "Admin joined live emergency tracking",
                    });

                    const latestLocation =
                        await this.mechanicLocationStore.get(requestId);
                    if (latestLocation) {
                        socket.emit("mechanic_location_updated", {
                            requestId: latestLocation.requestId,
                            mechanicId: latestLocation.mechanicId,
                            latitude: latestLocation.latitude,
                            longitude: latestLocation.longitude,
                            accuracy: latestLocation.accuracy,
                            heading: latestLocation.heading,
                            speed: latestLocation.speed,
                            updatedAt: latestLocation.updatedAt,
                        });
                    }
                } catch (error) {
                    socket.emit("admin_emergency_tracking_error", {
                        requestId: data?.requestId,
                        message:
                            error instanceof Error
                                ? error.message
                                : "Unable to join admin emergency tracking",
                    });
                }
            }
        );

        socket.on(
            "leave_admin_emergency_tracking",
            async (data: { requestId?: string }) => {
                const requestId =
                    data && typeof data.requestId === "string"
                        ? data.requestId.trim()
                        : "";
                if (!OBJECT_ID_REGEX.test(requestId)) {
                    return;
                }
                await socket.leave(`emergency-tracking:${requestId}`);
            }
        );
    }
}

