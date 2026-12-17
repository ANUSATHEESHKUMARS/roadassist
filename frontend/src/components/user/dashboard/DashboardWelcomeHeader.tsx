import React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/authStore";

interface DashboardWelcomeHeaderProps {
  isRefreshing: boolean;
  onRefresh: () => void;
}

export const DashboardWelcomeHeader: React.FC<DashboardWelcomeHeaderProps> = ({
  isRefreshing,
  onRefresh,
}) => {
  const user = useAuthStore((state) => state.user);
  const fullName = user?.fullName?.trim() || "Driver";

  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  return (
    <section className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-bold text-foreground"
          aria-hidden="true"
        >
          {initials}
        </div>

        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Vehicle Assistance Portal
          </p>
          <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Welcome back, {fullName}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Monitor vehicles, active requests, upcoming appointments, and settled
            service expenses in one place.
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="self-start sm:self-auto"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
        />
        <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
      </Button>
    </section>
  );
};

