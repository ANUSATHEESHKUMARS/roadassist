import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { UserPagination } from "@/components/admin/user/UserPagination";
import type { AdminReviewActionRequest } from "@/components/admin/reviews/AdminReviewModerationModal";
import {
    REVIEW_REPORT_REASONS,
    type AdminReviewReportListResponse,
    type ReviewReportReason,
    type ReviewReportReporterRole,
    type ReviewReportStatus,
} from "@/types/review";
import {
    isValidObjectIdFormat,
    REPORT_REASON_LABELS,
    REVIEW_REPORT_STATUS_META,
    REVIEW_STATUS_META,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

export interface AdminReportFiltersState {
    status: ReviewReportStatus | "all";
    reason: ReviewReportReason | "all";
    reporterRole: ReviewReportReporterRole | "all";
    mechanicIdInput: string;
    reviewIdInput: string;
    fromDate: string;
    toDate: string;
}

interface AdminReviewReportsTableSectionProps {
    filters: AdminReportFiltersState;
    limit: number;
    data: AdminReviewReportListResponse | null;
    loading: boolean;
    error: string | null;
    onFilterChange: (patch: Partial<AdminReportFiltersState>) => void;
    onResetFilters: () => void;
    onPageChange: (page: number) => void;
    onLimitChange: (limit: number) => void;
    onRetry: () => void;
    onInspectReview: (reviewId: string) => void;
    onRequestAction: (action: AdminReviewActionRequest) => void;
}

export function AdminReviewReportsTableSection({
    filters,
    limit,
    data,
    loading,
    error,
    onFilterChange,
    onResetFilters,
    onPageChange,
    onLimitChange,
    onRetry,
    onInspectReview,
    onRequestAction,
}: AdminReviewReportsTableSectionProps) {
    const mechanicIdInvalid =
        filters.mechanicIdInput.trim().length > 0 &&
        !isValidObjectIdFormat(filters.mechanicIdInput);
    const reviewIdInvalid =
        filters.reviewIdInput.trim().length > 0 &&
        !isValidObjectIdFormat(filters.reviewIdInput);

    return (
        <div className="space-y-4">
            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <select
                            aria-label="Filter reports by status"
                            value={filters.status}
                            onChange={(e) =>
                                onFilterChange({
                                    status: e.target.value as
                                        | ReviewReportStatus
                                        | "all",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Report Statuses</option>
                            <option value="open">Open</option>
                            <option value="dismissed">Dismissed</option>
                            <option value="action_taken">Action Taken</option>
                        </select>

                        <select
                            aria-label="Filter reports by reason"
                            value={filters.reason}
                            onChange={(e) =>
                                onFilterChange({
                                    reason: e.target.value as
                                        | ReviewReportReason
                                        | "all",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Reasons</option>
                            {REVIEW_REPORT_REASONS.map((r) => (
                                <option key={r} value={r}>
                                    {REPORT_REASON_LABELS[r]}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter reports by reporter role"
                            value={filters.reporterRole}
                            onChange={(e) =>
                                onFilterChange({
                                    reporterRole: e.target.value as
                                        | ReviewReportReporterRole
                                        | "all",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Reporter Roles</option>
                            <option value="user">Customer</option>
                            <option value="mechanic">Mechanic</option>
                        </select>

                        <div>
                            <Input
                                aria-label="Filter reports by mechanic ID"
                                placeholder="Mechanic ID (24-hex ObjectId)"
                                value={filters.mechanicIdInput}
                                onChange={(e) =>
                                    onFilterChange({
                                        mechanicIdInput: e.target.value,
                                    })
                                }
                                className="h-9 text-xs font-mono"
                            />
                            {mechanicIdInvalid && (
                                <p className="text-[11px] text-amber-400 mt-1">
                                    Enter a valid 24-character hex Mechanic ID
                                </p>
                            )}
                        </div>

                        <div>
                            <Input
                                aria-label="Filter reports by review ID"
                                placeholder="Review ID (24-hex ObjectId)"
                                value={filters.reviewIdInput}
                                onChange={(e) =>
                                    onFilterChange({ reviewIdInput: e.target.value })
                                }
                                className="h-9 text-xs font-mono"
                            />
                            {reviewIdInvalid && (
                                <p className="text-[11px] text-amber-400 mt-1">
                                    Enter a valid 24-character hex Review ID
                                </p>
                            )}
                        </div>

                        <input
                            aria-label="Report from date"
                            type="date"
                            value={filters.fromDate}
                            onChange={(e) =>
                                onFilterChange({ fromDate: e.target.value })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        />

                        <input
                            aria-label="Report to date"
                            type="date"
                            value={filters.toDate}
                            onChange={(e) =>
                                onFilterChange({ toDate: e.target.value })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        />

                        <div className="flex items-center justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full sm:w-auto"
                                onClick={onResetFilters}
                            >
                                Reset Filters
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
                >
                    <span>{error}</span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                    >
                        Retry
                    </Button>
                </div>
            )}

            <Card className="border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-border">
                                <TableHead className="text-xs">Report</TableHead>
                                <TableHead className="text-xs">Reported Review</TableHead>
                                <TableHead className="text-xs">Reporter &amp; Mechanic</TableHead>
                                <TableHead className="text-xs">Report Status</TableHead>
                                <TableHead className="text-xs">Submitted</TableHead>
                                <TableHead className="text-xs text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={6}
                                        className="text-center py-8 text-xs text-muted-foreground"
                                    >
                                        Loading review reports...
                                    </TableCell>
                                </TableRow>
                            ) : !data || data.reports.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={6}
                                        className="text-center py-8 text-xs text-muted-foreground"
                                    >
                                        No review reports match the selected filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                data.reports.map((report) => {
                                    const repStatusMeta =
                                        REVIEW_REPORT_STATUS_META[report.status];
                                    const revStatusMeta = report.reviewStatus
                                        ? REVIEW_STATUS_META[report.reviewStatus]
                                        : null;

                                    return (
                                        <TableRow
                                            key={report.reportId}
                                            className="border-border text-xs"
                                        >
                                            <TableCell className="max-w-xs">
                                                <p className="font-semibold text-foreground">
                                                    {REPORT_REASON_LABELS[report.reason] ??
                                                        report.reason}
                                                </p>
                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    #{report.reportId.slice(-8).toUpperCase()}
                                                </p>
                                                {report.details && (
                                                    <p className="text-muted-foreground line-clamp-2 break-words mt-1">
                                                        {report.details}
                                                    </p>
                                                )}
                                            </TableCell>

                                            <TableCell className="max-w-xs">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {revStatusMeta && (
                                                        <span
                                                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${revStatusMeta.badgeClass}`}
                                                        >
                                                            {revStatusMeta.label}
                                                        </span>
                                                    )}
                                                    {report.reviewRating !== undefined && (
                                                        <span className="font-semibold text-amber-400">
                                                            {report.reviewRating}★
                                                        </span>
                                                    )}
                                                </div>
                                                {report.reviewComment && (
                                                    <p className="text-muted-foreground line-clamp-2 break-words mt-1">
                                                        {report.reviewComment}
                                                    </p>
                                                )}
                                            </TableCell>

                                            <TableCell>
                                                <p className="font-medium text-foreground">
                                                    {report.reporter.fullName}{" "}
                                                    <span className="text-[11px] text-muted-foreground capitalize">
                                                        ({report.reporter.role})
                                                    </span>
                                                </p>
                                                <p className="text-[11px] text-muted-foreground">
                                                    Mechanic: {report.mechanic.fullName}
                                                </p>
                                            </TableCell>

                                            <TableCell>
                                                <span
                                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${repStatusMeta.badgeClass}`}
                                                >
                                                    {repStatusMeta.label}
                                                </span>
                                            </TableCell>

                                            <TableCell className="text-muted-foreground whitespace-nowrap">
                                                {formatIndiaBookingDateTime(
                                                    report.submittedAt
                                                )}
                                            </TableCell>

                                            <TableCell className="text-right">
                                                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            onInspectReview(
                                                                report.reviewId
                                                            )
                                                        }
                                                    >
                                                        <Eye className="h-3.5 w-3.5 mr-1" />
                                                        Inspect
                                                    </Button>

                                                    {report.status === "open" && (
                                                        <>
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    onRequestAction({
                                                                        kind: "dismiss_report",
                                                                        reportId:
                                                                            report.reportId,
                                                                        reviewId:
                                                                            report.reviewId,
                                                                    })
                                                                }
                                                            >
                                                                Dismiss
                                                            </Button>

                                                            {report.reviewStatus ===
                                                            "published" ? (
                                                                <Button
                                                                    type="button"
                                                                    variant="destructive"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        onRequestAction({
                                                                            kind: "hide",
                                                                            reviewId:
                                                                                report.reviewId,
                                                                            rating: report.reviewRating,
                                                                            mechanicName:
                                                                                report
                                                                                    .mechanic
                                                                                    .fullName,
                                                                            associatedReportId:
                                                                                report.reportId,
                                                                        })
                                                                    }
                                                                >
                                                                    <EyeOff className="h-3.5 w-3.5 mr-1" />
                                                                    Hide Review
                                                                </Button>
                                                            ) : (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        onRequestAction({
                                                                            kind: "resolve_report",
                                                                            reportId:
                                                                                report.reportId,
                                                                            reviewId:
                                                                                report.reviewId,
                                                                        })
                                                                    }
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                                                    Resolve
                                                                </Button>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {data && (
                    <div className="px-4 py-2">
                        <UserPagination
                            currentPage={data.pagination.page}
                            totalPages={Math.max(1, data.pagination.totalPages)}
                            totalRecords={data.pagination.total}
                            pageSize={limit}
                            itemLabel="reports"
                            disabled={loading}
                            onPageChange={onPageChange}
                            onPageSizeChange={onLimitChange}
                        />
                    </div>
                )}
            </Card>
        </div>
    );
}

