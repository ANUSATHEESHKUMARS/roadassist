import React from "react";
import {
    AlertCircle,
    Ban,
    CheckCircle2,
    Clock,
    XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdminApplicationStatus } from "@/types/adminApplication";
import { ADMIN_APPLICATION_STATUS_META } from "@/utils/adminApplicationFormat";

interface AdminApplicationStatusBadgeProps {
    status: AdminApplicationStatus;
    className?: string;
}

const STATUS_ICON_MAP: Record<AdminApplicationStatus, React.ReactNode> = {
    pending: <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />,
    approved: (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
    ),
    rejected: <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />,
    withdrawn: <Ban className="h-3 w-3 shrink-0" aria-hidden="true" />,
    expired: <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />,
};

export const AdminApplicationStatusBadge: React.FC<
    AdminApplicationStatusBadgeProps
> = ({ status, className }) => {
    const meta = ADMIN_APPLICATION_STATUS_META[status] ?? {
        label: status,
        badgeClassName: "bg-muted text-muted-foreground border border-border",
    };

    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                meta.badgeClassName,
                className
            )}
        >
            {STATUS_ICON_MAP[status]}
            <span>{meta.label}</span>
        </span>
    );
};

