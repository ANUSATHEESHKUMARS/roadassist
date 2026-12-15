
import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useAuthStore } from "@/store/authStore";
import { socket } from "@/services/socket/socket";
import { EmergencyVideoCallProvider } from "@/context/EmergencyVideoCallContext";

export const UserLayout: React.FC = () => {
  const { pathname } = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const userId = useAuthStore((state) => state.user?.userId);
  const activeRole = useAuthStore((state) => state.user?.activeRole);

  const isLandingPage =
    pathname === "/" || pathname === "/user";

  useEffect(() => {
    if (!isAuthenticated || !userId || activeRole !== "user") {
      if (socket.connected) {
        socket.disconnect();
      }
      return;
    }

    if (socket.connected) {
      socket.disconnect();
    }
    socket.connect();

    return () => {
      if (socket.connected) {
        socket.disconnect();
      }
    };
  }, [isAuthenticated, userId, activeRole]);

  return (
    <EmergencyVideoCallProvider role="user">
      <div className="min-h-screen bg-background text-foreground">
        {isLandingPage ? (
          <main className="min-h-screen">
            <Outlet />
          </main>
        ) : (
          // User Dashboard Layout
          <div className="flex min-h-screen">
            <Sidebar
              isOpen={isSidebarOpen}
              onClose={() => setIsSidebarOpen(false)}
            />

            <div className="flex min-w-0 flex-1 flex-col">
              <Header onMenuClick={() => setIsSidebarOpen(true)} />

              <main className="flex-1 p-4 sm:p-6 lg:p-8">
                <Outlet />
              </main>
            </div>
          </div>
        )}
      </div>
    </EmergencyVideoCallProvider>
  );
};
