import React from "react";
import type { UserStatus, AuthProvider } from "@/types/admin/user";

export const UserStatusBadge: React.FC<{ status: UserStatus }> = ({ status }) => {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Active
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-destructive/10 text-primary border border-destructive/20">
      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
      Blocked
    </span>
  );
};

export const AuthProviderBadge: React.FC<{ provider: AuthProvider }> = ({ provider }) => {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          provider === "GOOGLE" ? "bg-blue-400" : "bg-neutral-500"
        }`}
      />
      {provider}
    </span>
  );
};