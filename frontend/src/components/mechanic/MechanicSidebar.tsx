
import React from "react";
import { NavLink } from "react-router-dom";
import {
    Activity,
    BriefcaseBusiness,
    CalendarDays,
    Landmark,
    ShieldAlert,
    Star,
    UserRound,
    Settings,
    Wrench,
    CalendarClock,
    Wallet,
    X,
} from "lucide-react";

interface MechanicSidebarProps {
    newRequestCount: number;
    isOpen?: boolean;
    onClose?: () => void;
}
const mainNavItems = [
    {
        label: "Dashboard",
        icon: Activity,
        path: "/mechanic/dashboard",
    },
    {
        label: "Service Requests",
        icon: BriefcaseBusiness,
        path: "/mechanic/service-requests",
    },
    {
        label: "Bookings",
        icon: CalendarDays,
        path: "/mechanic/bookings",
    },
    {
        label: "Ratings & Reviews",
        icon: Star,
        path: "/mechanic/reviews",
    },
    {
        label: "Complaints & Warnings",
        icon: ShieldAlert,
        path: "/mechanic/complaints",
    },
    {
        label: "My Schedule",
        icon: CalendarClock,
        path: "/mechanic/schedule",
    },
    {
        label: "Wallet",
        icon: Wallet,
        path: "/mechanic/wallet",
    },

];

const bottomNavItems = [
    {
        label: "Bank Details",
        icon: Landmark,
        path: "/mechanic/bank-details",
    },
    {
        label: "My Profile",
        icon: UserRound,
        path: "/mechanic/profile",
    },
    {
        label: "Settings",
        icon: Settings,
        path: "/mechanic/settings",
    },
];

export const MechanicSidebar: React.FC<MechanicSidebarProps> = ({
    isOpen = false,
    onClose,
}) => {
    return (
        <>
            {isOpen && (
                <div
                    onClick={onClose}
                    className="fixed inset-0 z-40 bg-background/80 backdrop-blur-xs md:hidden"
                    aria-hidden="true"
                />
            )}

            <aside
                aria-label="Mechanic Navigation"
                className={`fixed top-0 bottom-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col justify-between border-r border-border bg-card transition-transform duration-200 ease-in-out md:sticky md:top-0 md:z-auto md:translate-x-0 ${
                    isOpen ? "translate-x-0" : "-translate-x-full"
                }`}
            >

                {/* Top Section */}
                <div>
                    {/* Brand */}
                    <div className="flex h-16 items-center justify-between border-b border-border px-5">
                        <div className="flex items-center gap-3">
                            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                                <Wrench className="size-5" />
                            </div>

                            <div>
                                <p className="text-sm font-bold">
                                    RoadAssist
                                </p>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Mechanic Portal
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
                            aria-label="Close navigation"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {/* Main Navigation */}
                    <nav className="space-y-1 p-3">
                        {mainNavItems.map((item) => {
                            const Icon = item.icon;

                            return (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    end={item.path === "/mechanic/dashboard"}
                                    onClick={onClose}
                                    className={({ isActive }) =>
                                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                                            isActive
                                                ? "bg-primary text-primary-foreground"
                                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                        }`
                                    }
                                >
                                    <Icon className="size-4 shrink-0" />
                                    <span>{item.label}</span>
                                </NavLink>
                            );
                        })}
                    </nav>
                </div>

                {/* Bottom Navigation */}
                <nav className="space-y-1 border-t border-border p-3">
                    {bottomNavItems.map((item) => {
                        const Icon = item.icon;

                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                onClick={onClose}
                                className={({ isActive }) =>
                                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                                        isActive
                                            ? "bg-primary text-primary-foreground"
                                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                    }`
                                }
                            >
                                <Icon className="size-4 shrink-0" />
                                <span>{item.label}</span>
                            </NavLink>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
};
