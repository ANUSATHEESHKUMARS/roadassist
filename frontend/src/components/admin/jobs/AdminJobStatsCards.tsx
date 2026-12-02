import React from "react";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Layers,
    XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { AdminJobOverviewStats } from "@/types/admin/adminJob";

interface AdminJobStatsCardsProps {
    stats: AdminJobOverviewStats | null;
    loading: boolean;
}

export const AdminJobStatsCards: React.FC<AdminJobStatsCardsProps> = ({
    stats,
    loading,
}) => {
    const cards = [
        {
            key: "total",
            label: "Total Jobs",
            value: stats?.totalJobs ?? 0,
            subtext: stats
                ? `${stats.emergencyJobs} Emergency • ${stats.scheduledJobs} Scheduled`
                : "All emergency & scheduled",
            icon: Layers,
            accent: "text-primary bg-primary/10 border-primary/20",
        },
        {
            key: "active",
            label: "Active In-Field",
            value: stats?.activeJobs ?? 0,
            subtext: "En-route, arrived, confirmed & in progress",
            icon: Activity,
            accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
        },
        {
            key: "awaiting",
            label: "Awaiting Assignment / Pending",
            value:
                (stats?.awaitingAssignmentJobs ?? 0) + (stats?.pendingJobs ?? 0),
            subtext: stats
                ? `${stats.awaitingAssignmentJobs} Unassigned SOS • ${stats.pendingJobs} Pending Bookings`
                : "Needs mechanic confirmation",
            icon: Clock,
            accent: "text-amber-400 bg-amber-500/10 border-amber-500/20",
        },
        {
            key: "completed",
            label: "Completed",
            value: stats?.completedJobs ?? 0,
            subtext: "Finished jobs & reports",
            icon: CheckCircle2,
            accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        },
        {
            key: "cancelled",
            label: "Cancelled / Expired",
            value: stats?.cancelledJobs ?? 0,
            subtext: "Cancelled, rejected or expired",
            icon: XCircle,
            accent: "text-muted-foreground bg-muted border-border",
        },
        {
            key: "attention",
            label: "Attention Required",
            value: stats?.attentionRequiredJobs ?? 0,
            subtext: stats
                ? `SOS >${stats.thresholds.emergencyUnassignedMinutes}m • Scheduled >${stats.thresholds.scheduledDelayedHours}h / overdue`
                : "Unassigned or delayed jobs",
            icon: AlertTriangle,
            accent:
                (stats?.attentionRequiredJobs ?? 0) > 0
                    ? "text-destructive bg-destructive/10 border-destructive/30"
                    : "text-muted-foreground bg-muted border-border",
        },
    ];

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {cards.map((card) => {
                const Icon = card.icon;
                return (
                    <Card
                        key={card.key}
                        className="border-border bg-card transition-colors hover:border-border/80"
                    >
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {card.label}
                                    </p>
                                    {loading ? (
                                        <div className="h-7 w-14 animate-pulse rounded bg-muted" />
                                    ) : (
                                        <p className="text-2xl font-bold tracking-tight text-foreground">
                                            {card.value}
                                        </p>
                                    )}
                                </div>
                                <div
                                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg border ${card.accent}`}
                                >
                                    <Icon className="size-4" />
                                </div>
                            </div>
                            <p className="mt-2 truncate text-[11px] text-muted-foreground">
                                {card.subtext}
                            </p>
                        </CardContent>
                    </Card>
                );
            })}
        </div>
    );
};

