
import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Car,
  AlertTriangle,
  CalendarCheck,
  CalendarPlus,
  LayoutDashboard,
  User,
  Settings,
  LogOut,
  Wrench,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Crown,
  X,
} from "lucide-react";
import { handleLogout } from "@/utils/logoutHandler";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const mainNavItems = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    path: "/user/dashboard",
  },
  {
    label: "My Vehicles",
    icon: Car,
    path: "/user/vehicles",
  },
  {
    label: "Emergency Assistance",
    icon: AlertTriangle,
    path: "/user/emergency",
  },
  {
    label: "Book Service",
    icon: CalendarPlus,
    path: "/user/book-service",
  },
  {
    label: "Bookings",
    icon: CalendarCheck,
    path: "/user/bookings",
  },
  {
    label: "My Complaints",
    icon: ShieldAlert,
    path: "/user/complaints",
  },
  {
    label: "Premium Membership",
    icon: Crown,
    path: "/user/subscription",
  },
  {
    label: "AI Assistant",
    icon: Sparkles,
    path: "/user/ai-assistant",
  },
  {
    label: "Become a Mechanic",
    icon: Wrench,
    path: "/mechanic/onboarding",
  },
  {
    label: "Admin Access & Subscription",
    icon: ShieldCheck,
    path: "/user/admin-application",
  },
];

const bottomNavItems = [
  {
    label: "Profile",
    icon: User,
    path: "/user/profile",
  },
  {
    label: "Settings",
    icon: Settings,
    path: "/user/settings",
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen = false,
  onClose,
}) => {
  const navigate = useNavigate();
  const { showToast } = useOptionalToast();

  const onConfirmLogout = async () => {
    try {
      await handleLogout();
      onClose?.();
      showToast("Logged out successfully", "success");
      navigate("/login", { replace: true });
    } catch {
      showToast("Unable to logout. Please try again.", "error");
    }
  };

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
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-card border-r border-border flex flex-col justify-between h-screen shrink-0 select-none transition-transform duration-200 ease-in-out md:sticky md:top-0 md:z-30 md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="User Navigation"
      >
        {/* Top Section */}
        <div>
          {/* Brand */}
          <div className="h-16 px-6 flex items-center justify-between border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground">
                <Wrench className="h-4 w-4" />
              </div>

              <div className="flex flex-col">
                <span className="text-sm font-bold tracking-tight text-foreground leading-tight">
                  RoadAssist
                </span>

                <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Enterprise
                </span>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Main Navigation */}
          <nav className="p-3 space-y-1">
            {mainNavItems.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => onClose?.()}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Navigation */}
        <div className="p-3 border-t border-border space-y-1">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => onClose?.()}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors ${isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {/* Logout */}
          <AlertDialog>
            <AlertDialogTrigger className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors text-left cursor-pointer">
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </AlertDialogTrigger>

            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Are you sure you want to logout?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  You will be signed out of your RoadAssist account and
                  redirected to the login page.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={onConfirmLogout}>
                  Logout
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </aside>
    </>
  );
};