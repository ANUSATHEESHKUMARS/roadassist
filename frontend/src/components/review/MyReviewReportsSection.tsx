import { useEffect, useState } from "react";
import { AlertTriangle, Flag, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReviewPaginationBar } from "@/components/review/ReviewPaginationBar";
import { reviewService } from "@/services/review/reviewService";
import type {
    MyReviewReportsResponse,
    ReviewReportStatus,
} from "@/types/review";
import {
    getReviewErrorMessage,
    isRequestAborted,
    REPORT_REASON_LABELS,
    REVIEW_REPORT_STATUS_META,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

interface MyReviewReportsSectionProps {
    refreshToken?: number;
}

const REPORT_LIMIT = 8;

const STATUS_FILTERS: Array<{ value: ReviewReportStatus | "all"; label: string }> = [
    { value: "all", label: "All Reports" },
    { value: "open", label: "Open" },
    { value: "dismissed", label: "Dismissed" },
    { value: "action_taken", label: "Action Taken" },
];

export function MyReviewReportsSection({
    refreshToken = 0,
}: MyReviewReportsSectionProps) {
    const [status, setStatus] = useState<ReviewReportStatus | "all">("all");
    const [page, setPage] = useState(1);
    const [reloadTick, setReloadTick] = useState(0);
    const [data, setData] = useState<MyReviewReportsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();

        async function loadReports() {
            try {
                const result = await reviewService.getMyReports(
                    {
                        page,
                        limit: REPORT_LIMIT,
                        status,
                    },
                    controller.signal
                );
                if (!cancelled) {
                    setData(result);
                    setError(null);
                }
            } catch (err) {
                if (cancelled || isRequestAborted(err)) return;
                setError(getReviewErrorMessage(err));
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadReports();

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [page, status, refreshToken, reloadTick]);

    const handleStatusChange = (nextStatus: ReviewReportStatus | "all") => {
        setLoading(true);
        setError(null);
        setStatus(nextStatus);
        setPage(1);
    };

    const handlePageChange = (nextPage: number) => {
        setLoading(true);
        setError(null);
        setPage(nextPage);
    };

    const handleRefresh = () => {
        setLoading(true);
        setError(null);
        setReloadTick((prev) => prev + 1);
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {STATUS_FILTERS.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleStatusChange(opt.value)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                status === opt.value
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={handleRefresh}
                >
                    <RefreshCw
                        className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`}
                    />
                    Refresh
                </Button>
            </div>

            {loading && (
                <div className="space-y-3" aria-busy="true">
                    {[1, 2, 3].map((idx) => (
                        <div
                            key={idx}
                            className="rounded-xl border border-border bg-card p-4 animate-pulse space-y-2"
                        >
                            <div className="h-4 w-48 rounded bg-muted" />
                            <div className="h-3 w-full rounded bg-muted" />
                        </div>
                    ))}
                </div>
            )}

            {!loading && error && (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                    <span className="flex items-center gap-2 text-xs text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        {error}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {!loading && !error && data && data.reports.length === 0 && (
                <Card className="border-border bg-card">
                    <CardContent className="p-8 text-center space-y-2">
                        <Flag className="h-6 w-6 text-muted-foreground mx-auto" />
                        <p className="text-sm font-semibold text-foreground">
                            No review reports found
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {status === "all"
                                ? "Reports you submit on reviews will appear here with their moderation status."
                                : "No reports match the selected status filter."}
                        </p>
                    </CardContent>
                </Card>
            )}

            {!loading && !error && data && data.reports.length > 0 && (
                <div className="space-y-3">
                    {data.reports.map((report) => {
                        const statusMeta = REVIEW_REPORT_STATUS_META[report.status];
                        return (
                            <Card key={report.reportId} className="border-border bg-card">
                                <CardContent className="p-4 space-y-2.5 text-xs">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-[11px] text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                                                    #{report.reportId.slice(-8).toUpperCase()}
                                                </span>
                                                <span className="font-semibold text-foreground">
                                                    {REPORT_REASON_LABELS[report.reason] ??
                                                        report.reason}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-muted-foreground">
                                                Review ref #{report.reviewId.slice(-8).toUpperCase()} ·
                                                Submitted {formatIndiaBookingDateTime(report.submittedAt)}
                                            </p>
                                        </div>

                                        <span
                                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                                        >
                                            {statusMeta.label}
                                        </span>
                                    </div>

                                    {report.details && (
                                        <p className="text-xs text-foreground/90 whitespace-pre-line break-words rounded-lg border border-border bg-secondary/30 p-2.5">
                                            {report.details}
                                        </p>
                                    )}

                                    {(report.resolvedAt || report.resolutionOutcome) && (
                                        <p className="text-[11px] text-muted-foreground">
                                            {report.resolvedAt && (
                                                <span>
                                                    Reviewed{" "}
                                                    {formatIndiaBookingDateTime(report.resolvedAt)}
                                                </span>
                                            )}
                                            {report.resolvedAt &&
                                                report.resolutionOutcome &&
                                                " · "}
                                            {report.resolutionOutcome && (
                                                <span>{report.resolutionOutcome}</span>
                                            )}
                                        </p>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })}

                    <ReviewPaginationBar
                        pagination={data.pagination}
                        itemLabel="reports"
                        disabled={loading}
                        onPageChange={handlePageChange}
                    />
                </div>
            )}
        </div>
    );
}
