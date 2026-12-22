import React from "react";

export const UserManagementHeader: React.FC = () => {
  return (
    <div className="flex flex-col gap-1 pb-3 border-b border-border/40">
      <h1 className="text-2xl font-bold tracking-tight text-foreground font-heading">
        Customer Management
      </h1>
      <p className="text-xs text-muted-foreground">
        Manage registered customer accounts, account status and platform access.
      </p>
    </div>
  );
};