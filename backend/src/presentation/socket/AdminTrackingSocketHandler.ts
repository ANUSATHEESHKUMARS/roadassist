import type { Socket } from "socket.io";
import type { IMechanicLocationStore } from "../../application/interfaces/mechanic/IMechanicLocationStore.js";
import type { IEmergencyRequestRepository } from "../../domain/repositories/IEmergencyRequestRepository.js";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export class AdminTrackingSocketHandler {
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicLocationStore: IMechanicLocationStore
    ) {}

    register(socket: Socket): void {
        socket.on(
            "join_admin_emergency_tracking",
            async (data: { requestId?: string }) => {
                try {
                    const userId = String(socket.data.userId ?? "");
                    const activeRole = socket.data.activeRole;
                    const roles = socket.data.roles;

                    if (
                        activeRole !== "admin" ||
                        !Array.isArray(roles) ||
                        !roles.includes("admin")
                    ) {
                        throw new Error("Active admin role required");
                    }

                    const user = userId
                        ? await this.userRepository.findById(userId)
                        : null;
                    if (
                        !user ||
                        user.status !== "active" ||
                        !user.roles.includes("admin") ||
                        user.activeRole !== "admin"
                    ) {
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

