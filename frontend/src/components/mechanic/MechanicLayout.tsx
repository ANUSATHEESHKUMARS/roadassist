
import React, { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { MechanicSidebar } from "@/components/mechanic/MechanicSidebar";
import { MechanicHeader } from "@/components/mechanic/MechanicHeader";
import { socket } from "@/services/socket/socket";
import { EmergencyVideoCallProvider } from "@/context/EmergencyVideoCallContext";
import { useAuthStore } from "@/store/authStore";

export const MechanicLayout: React.FC = () => {
    const [newRequestCount, setNewRequestCount] = useState(0);
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const notifiedRequestIds = useRef(new Set<string>());
    const userId = useAuthStore((state) => state.user?.userId);
    const activeRole = useAuthStore((state) => state.user?.activeRole);

    const location = useLocation();

    const isServiceRequestsPage = location.pathname.startsWith(
        "/mechanic/service-requests"
    );

    // Single owner of the shared mechanic Socket.IO connection; reconnects cleanly on role/user changes.
    useEffect(() => {
        if (!userId || activeRole !== "mechanic") {
            if (socket.connected) {
                socket.disconnect();
            }
            return;
        }

        const handleConnect = () => {
            console.log("SOCKET CONNECTED:", socket.id);
        };

        const handleConnectError = (error: Error) => {
            console.error("SOCKET CONNECTION ERROR:", error.message);
        };

        const handleDisconnect = (reason: string) => {
            console.log("SOCKET DISCONNECTED:", reason);
        };

        socket.on("connect", handleConnect);
        socket.on("connect_error", handleConnectError);
        socket.on("disconnect", handleDisconnect);

        if (socket.connected) {
            socket.disconnect();
        }
        socket.connect();

        return () => {
            socket.off("connect", handleConnect);
            socket.off("connect_error", handleConnectError);
            socket.off("disconnect", handleDisconnect);

            if (socket.connected) {
                socket.disconnect();
            }
        };
    }, [userId, activeRole]);

    // Listen for new emergency requests
    useEffect(() => {
        const handleNewEmergencyRequest = (
            request: { id?: string; _id?: string }
        ) => {
            console.log("NEW EMERGENCY REQUEST RECEIVED:", request);

            const requestId = request.id ?? request._id;

            if (!requestId) {
                console.warn("Request ID missing in socket payload");
                return;
            }

            if (notifiedRequestIds.current.has(requestId)) {
                return;
            }

            notifiedRequestIds.current.add(requestId);

            if (!isServiceRequestsPage) {
                setNewRequestCount(prev => prev + 1);
            }
        };

        socket.on("new_emergency_request", handleNewEmergencyRequest);

        let resetTimer: ReturnType<typeof setTimeout> | undefined;
        if (isServiceRequestsPage) {
            resetTimer = setTimeout(() => {
                setNewRequestCount(0);
            }, 0);
        }

        return () => {
            if (resetTimer !== undefined) {
                clearTimeout(resetTimer);
            }
            socket.off("new_emergency_request", handleNewEmergencyRequest);
        };
    }, [isServiceRequestsPage]);

    return (
        <EmergencyVideoCallProvider role="mechanic">
            <div className="min-h-screen bg-background text-foreground">
                <div className="flex min-h-screen">
                    <MechanicSidebar
                        newRequestCount={newRequestCount}
                        isOpen={sidebarOpen}
                        onClose={() => setSidebarOpen(false)}
                    />

                    <div className="flex min-w-0 flex-1 flex-col">
                        <MechanicHeader
                            onOpenMenu={() => setSidebarOpen(true)}
                        />

                        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
                            <Outlet />
                        </main>
                    </div>
                </div>
            </div>
        </EmergencyVideoCallProvider>
    );
};
