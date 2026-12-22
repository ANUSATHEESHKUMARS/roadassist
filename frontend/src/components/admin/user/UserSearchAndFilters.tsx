import React from "react";
import { Search, RotateCcw, RefreshCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { AuthProvider, UserStatus } from "@/types/admin/user";

interface UserSearchAndFiltersProps {
  onSearch: (search: string) => void;
  onStatusChange: (status: "all" | UserStatus) => void;
  onProviderChange: (provider: "all" | AuthProvider) => void;
  onReset: () => void;
  onRefresh: () => void;
  searchQuery?: string;
  statusFilter?: "all" | UserStatus;
  providerFilter?: "all" | AuthProvider;
  isLoading?: boolean;
}

export const UserSearchAndFilters: React.FC<UserSearchAndFiltersProps> = ({
  onSearch,
  onStatusChange,
  onProviderChange,
  onReset,
  onRefresh,
  searchQuery = "",
  statusFilter = "all",
  providerFilter = "all",
  isLoading = false,
}) => {
  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    providerFilter !== "all";

  return (
    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-card border border-border/80 rounded-xl p-3 shadow-xs">
      {/* Search Input */}
      <div className="relative flex-1 min-w-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        <Input
          type="text"
          value={searchQuery}
          placeholder="Search by name, ID, email, or phone number..."
          onChange={(e) => onSearch(e.target.value)}
          className="pl-9 h-9 bg-input border-border text-xs text-foreground placeholder:text-muted-foreground rounded-lg focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary w-full"
        />
      </div>

      {/* Filter & Refresh Controls */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {/* Status Filter */}
        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value as "all" | UserStatus)}
          className="h-9 px-3 rounded-lg border border-border bg-input text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
        >
          <option value="all">Status: All</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>

        {/* Auth Provider Filter */}
        <select
          aria-label="Filter by authentication provider"
          value={providerFilter}
          onChange={(e) =>
            onProviderChange(e.target.value as "all" | AuthProvider)
          }
          className="h-9 px-3 rounded-lg border border-border bg-input text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
        >
          <option value="all">Provider: All</option>
          <option value="LOCAL">Local</option>
          <option value="GOOGLE">Google</option>
        </select>

        {/* Reset Action */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title="Reset Filters"
          aria-label="Reset Filters"
          disabled={!hasActiveFilters || isLoading}
          onClick={onReset}
          className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg shrink-0 cursor-pointer disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>

        {/* Refresh Action */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading}
          onClick={onRefresh}
          className="h-9 px-3 text-xs border-border bg-background hover:bg-muted text-foreground rounded-lg shrink-0 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
          />
          <span>Refresh</span>
        </Button>
      </div>
    </div>
  );
};