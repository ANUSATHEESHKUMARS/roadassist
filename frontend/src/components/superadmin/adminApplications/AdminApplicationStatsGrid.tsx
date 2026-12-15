import React from "react";
import {
    AlertCircle,
    Ban,
    CheckCircle2,
    Clock,
    FileStack,
    XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { SuperAdminApplicationStats } from "@/types/adminApplication";

interface AdminApplicationStatsGridProps {
    stats: SuperAdminApplicationStats;
    loading?: boolean;
}

export const AdminApplicationStatsGrid: React.FC<
    AdminApplicationStatsGridProps
> = ({ stats, loading = false }) => {
    const cards: Array<{
        label: string;
        value: number;
        description: string;
        icon: React.ReactNode;
        iconWrapperClass: string;
    }> = [
        {
            label: "Total Applications",
            value: stats.total,
            description: "All recorded submissions",
            icon: <FileStack className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-muted text-muted-foreground",
        },
        {
            label: "Pending Review",
            value: stats.pending,
            description: "Awaiting Super Admin review",
            icon: <Clock className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-amber-500/10 text-amber-400",
        },
        {
            label: "Active Approved",
            value: stats.approved,
            description: "Within 30-day purchase window",
            icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-emerald-500/10 text-emerald-400",
        },
        {
            label: "Rejected",
            value: stats.rejected,
            description: "Subject to 7-day cooldown",
            icon: <XCircle className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-destructive/10 text-destructive",
        },
        {
            label: "Withdrawn",
            value: stats.withdrawn,
            description: "Cancelled by applicant",
            icon: <Ban className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-muted text-muted-foreground",
        },
        {
            label: "Expired Approvals",
            value: stats.expired,
            description: "30-day window elapsed",
            icon: <AlertCircle className="h-4 w-4" aria-hidden="true" />,
            iconWrapperClass: "bg-orange-500/10 text-orange-400",
        },
    ];

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {cards.map((item) => (
                <Card key={item.label} className="border-border bg-card">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                {item.label}
                            </span>
                            <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${item.iconWrapperClass}`}
                            >
                                {item.icon}
                            </div>
                        </div>

                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {loading ? "—" : item.value}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {item.description}
                            </p>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
};

