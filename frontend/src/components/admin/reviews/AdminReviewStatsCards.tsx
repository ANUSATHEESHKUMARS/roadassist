import { Card, CardContent } from "@/components/ui/card";
import type { AdminReviewStatistics } from "@/types/review";

interface AdminReviewStatsCardsProps {
    stats: AdminReviewStatistics | null;
    loading: boolean;
}

export function AdminReviewStatsCards({
    stats,
    loading,
}: AdminReviewStatsCardsProps) {
    if (loading && !stats) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((idx) => (
                    <Card key={idx} className="border-border bg-card animate-pulse">
                        <CardContent className="p-4 space-y-2">
                            <div className="h-3 w-24 rounded bg-muted" />
                            <div className="h-7 w-16 rounded bg-muted" />
                            <div className="h-3 w-36 rounded bg-muted" />
                        </CardContent>
                    </Card>
                ))}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Total Reviews
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                        {stats?.totalReviews ?? 0}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {stats?.publishedReviews ?? 0} published ·{" "}
                        {stats?.hiddenReviews ?? 0} hidden
                    </p>
                </CardContent>
            </Card>

            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Total Reports
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                        {stats?.totalReports ?? 0}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        Customer &amp; mechanic flags submitted
                    </p>
                </CardContent>
            </Card>

            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Open Reports Queue
                    </p>
                    <p
                        className={`text-2xl font-bold ${
                            (stats?.openReports ?? 0) > 0
                                ? "text-amber-400"
                                : "text-foreground"
                        }`}
                    >
                        {stats?.openReports ?? 0}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        Pending administrative review
                    </p>
                </CardContent>
            </Card>

            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Resolved Reports
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                        {(stats?.dismissedReports ?? 0) +
                            (stats?.actionTakenReports ?? 0)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {stats?.dismissedReports ?? 0} dismissed ·{" "}
                        {stats?.actionTakenReports ?? 0} action taken
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}

