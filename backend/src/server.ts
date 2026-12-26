
import "dotenv/config"
import { createServer } from 'node:http';
import { Server } from 'socket.io';

import { connectRedis } from './infrastructure/redis.ts';
import { socketAuthMiddleware } from './presentation/middlewares/SocketAuthMiddleware.ts';
import { MechanicLocationSocketHandler } from './presentation/socket/MechanicLocationSocketHandler.ts';
import { CustomerTrackingSocketHandler } from './presentation/socket/CustomerTrackingSocketHandler.ts';
import { AdminTrackingSocketHandler } from './presentation/socket/AdminTrackingSocketHandler.ts';
import {
    ADMIN_MONITORING_ROOM,
    buildAdminSocketRoom,
    buildUserSocketRoom,
} from './infrastructure/services/SocketAdminJobMonitorNotifier.ts';
import { emergencyRequestRepository, mechanicLocationStore } from './di/container.ts';


const {
    adminJobMonitorNotifier,
    adminSubscriptionEntitlementService,
    corsAllowedOrigins,
    createEmergencyDependencies,
    identityDocumentVerificationService,
    tokenService,
    userRepository,
    updateMechanicLiveLocationUseCase,
    joinEmergencyTrackingUseCase,
    socketAllowRequest,
} = await import('./di/container.ts');

console.log(
    `[startup] Admin identity verification mode: ${identityDocumentVerificationService.reviewMode ?? "disabled"}`
);

const { connectDB } =
    await import('./infrastructure/databases/connections.ts');
const { parseStrictOrigin } =
    await import('./application/constants/securityConfig.ts');

await connectRedis();
await connectDB();

const io = new Server({
    cors: {
        origin: (origin, callback) => {
            if (!origin) {
                callback(null, false);
                return;
            }
            const parsedOrigin = parseStrictOrigin(origin);
            if (parsedOrigin && corsAllowedOrigins.has(parsedOrigin)) {
                callback(null, true);
                return;
            }
            callback(null, false);
        },
        credentials: true
    },
    allowRequest: socketAllowRequest,
});

io.use(
    socketAuthMiddleware(
        tokenService,
        userRepository,
        adminSubscriptionEntitlementService
    )
);

const mechanicLocationSocketHandler =
    new MechanicLocationSocketHandler(
        io,
        updateMechanicLiveLocationUseCase
    );

const customerTrackingSocketHandler = new CustomerTrackingSocketHandler(joinEmergencyTrackingUseCase, mechanicLocationStore)

const adminTrackingSocketHandler = new AdminTrackingSocketHandler(
    emergencyRequestRepository,
    userRepository,
    mechanicLocationStore,
    adminSubscriptionEntitlementService
);

io.on('connection', (socket) => {
    const userId = socket.data.userId;
    const activeRole = socket.data.activeRole;
    const roles = socket.data.roles;

    if (userId) {
        socket.join(buildUserSocketRoom(userId));
    }

    if (activeRole === "mechanic") {
        socket.join(`mechanic:${userId}`);
        socket.join("mechanics:online");

        console.log("Mechanic connected:", userId);

        mechanicLocationSocketHandler.register(socket);
        emergencyCallSocketHandler.register(socket);
    }

    if (activeRole === "user") {
        socket.join(`user:${userId}`);
        console.log("Customer connected:", userId);
        customerTrackingSocketHandler.register(socket);
        emergencyCallSocketHandler.register(socket);
    }

    if (
        activeRole === "admin" &&
        Array.isArray(roles) &&
        roles.includes("admin")
    ) {
        socket.join(buildAdminSocketRoom(userId));
        socket.join(ADMIN_MONITORING_ROOM);
        adminJobMonitorNotifier.registerAdminSession(
            userId,
            typeof socket.data.adminExpiresAtMs === "number"
                ? socket.data.adminExpiresAtMs
                : null
        );
        socket.use((_packet, next) => {
            adminTrackingSocketHandler
                .ensureAdminSocketEntitled(socket)
                .then((entitled) => {
                    if (!entitled) {
                        next(new Error("Admin subscription entitlement required"));
                        return;
                    }
                    next();
                })
                .catch((err) => {
                    next(
                        err instanceof Error
                            ? err
                            : new Error("Admin socket authorization failed")
                    );
                });
        });
        adminTrackingSocketHandler.register(socket);
    }

    socket.on("disconnect", () => {
        if (activeRole === "admin" && userId) {
            const remaining =
                io.sockets.adapter.rooms.get(buildAdminSocketRoom(userId))
                    ?.size ?? 0;
            if (remaining === 0) {
                adminJobMonitorNotifier.unregisterAdminSession(userId);
            }
        }
        console.log(`${activeRole} disconnected:`, userId);
    });
});
const { createEmergencyRequestController, emergencyCallSocketHandler } =
    createEmergencyDependencies(io);

const { createApp } = await import('./app.js');

const app = createApp(createEmergencyRequestController);

const httpServer = createServer(app);

io.attach(httpServer);

const port = Number(process.env.PORT) || 3000;

httpServer.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
