import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { AdminSidebar } from "@/components/admin/layout/AdminSidebar";
import { AdminHeader } from "@/components/admin/layout/AdminHeader";
import { AdminFooter } from "@/components/admin/layout/AdminFooter";
import RoleSwitchButton from "@/components/auth/RoleSwitchButton";
import { Card, CardContent } from "@/components/ui/card";
import { adminSubscriptionService } from "@/services/user/adminSubscriptionService";
import { useAuthStore } from "@/store/authStore";
import type { MyAdminSubscriptionStatusResponse } from "@/types/adminApplication";

export default function AdminLayout() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const user = useAuthStore((state) => state.user);
    const expectedKey =
        user && user.activeRole === "admin"
            ? `${user.userId}:${user.activeRole}`
            : null;
    const [entitlementState, setEntitlementState] = useState<{
        resolvedKey: string | null;
        status: MyAdminSubscriptionStatusResponse | null;
        error: string | null;
    }>({
        resolvedKey: null,
        status: null,
        error: null,
    });

    useEffect(() => {
        if (!expectedKey) {
            return;
        }

        let active = true;
        adminSubscriptionService
            .getMySubscriptionStatus()
            .then((status) => {
                if (!active) return;
                setEntitlementState({
                    resolvedKey: expectedKey,
                    status,
                    error: null,
                });
            })
            .catch((err) => {
                if (!active) return;
                setEntitlementState({
                    resolvedKey: expectedKey,
                    status: null,
                    error: getApiErrorMessage(err),
                });
            });

        return () => {
            active = false;
        };
    }, [expectedKey]);

    const checkingEntitlement =
        Boolean(expectedKey) && entitlementState.resolvedKey !== expectedKey;
    const subscriptionStatus =
        expectedKey && entitlementState.resolvedKey === expectedKey
            ? entitlementState.status
            : null;
    const entitlementError =
        expectedKey && entitlementState.resolvedKey === expectedKey
            ? entitlementState.error
            : null;

    const handleOpenSidebar = () => {
        setIsSidebarOpen(true);
    };

    const handleCloseSidebar = () => {
        setIsSidebarOpen(false);
    };

    const isEntitled =
        Boolean(subscriptionStatus?.canAccessAdmin) && !entitlementError;

    return (
        <div className="min-h-screen bg-background text-foreground">

            {/* Sidebar */}
            <AdminSidebar
                isOpen={isSidebarOpen}
                onClose={handleCloseSidebar}
            />

            {/* Main Content */}
            <div className="min-h-screen md:pl-64">

                {/* Header */}
                <AdminHeader
                    onMenuClick={handleOpenSidebar}
                />

                {/* Page Content */}
                <main className="min-h-[calc(100vh-120px)] p-4 md:p-6">
                    {checkingEntitlement ? (
                        <div className="flex min-h-[240px] items-center justify-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            <span>Verifying Admin subscription access...</span>
                        </div>
                    ) : !isEntitled ? (
                        <div className="mx-auto max-w-xl py-10">
                            <Card className="border-destructive/30 bg-card">
                                <CardContent className="p-6 space-y-4">
                                    <div className="flex items-start gap-3">
                                        <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                                        <div className="space-y-1">
                                            <h2 className="text-base font-semibold text-foreground">
                                                Admin Portal Access Unavailable
                                            </h2>
                                            <p className="text-xs text-muted-foreground">
                                                {entitlementError
                                                    ? entitlementError
                                                    : subscriptionStatus?.adminSuspended
                                                      ? "Your Admin privileges are currently suspended by Super Admin."
                                                      : subscriptionStatus?.status ===
                                                          "expired"
                                                        ? "Your Admin subscription has expired. Switch to the User Portal and open Admin Access & Subscription to renew without reapplying."
                                                        : "An active paid Admin subscription or grandfathered access is required to use the Admin portal."}
                                            </p>
                                        </div>
                                    </div>

                                    {user?.roles.includes("user") && (
                                        <div className="flex flex-wrap items-center gap-3 pt-1">
                                            <RoleSwitchButton
                                                targetRole="user"
                                                label="Switch to User Portal"
                                            />
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    ) : (
                        <Outlet />
                    )}
                </main>

                {/* Footer */}
                <AdminFooter />

            </div>

        </div>
    );
}