import { useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    EyeOff,
    Flag,
    History,
    RefreshCw,
    RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { ReviewPaginationBar } from "@/components/review/ReviewPaginationBar";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import type { AdminReviewActionRequest } from "@/components/admin/reviews/AdminReviewModerationModal";
import { adminReviewService } from "@/services/admin/adminReviewService";
import type {
    AdminReviewDetails,
    ReviewModerationHistoryResponse,
} from "@/types/review";
import {
    FEEDBACK_TAG_LABELS,
    getReviewErrorMessage,
    isRequestAborted,
    MODERATION_ACTION_META,
    REPORT_REASON_LABELS,
    REVIEW_REPORT_STATUS_META,
    REVIEW_SERVICE_TYPE_LABELS,
    REVIEW_STATUS_META,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

interface AdminReviewDetailsDialogProps {
    reviewId: string | null;
    refreshToken: number;
    onClose: () => void;
    onRequestAction: (action: AdminReviewActionRequest) => void;
}

const HISTORY_PAGE_LIMIT = 5;

function AdminReviewDetailsBody({
    reviewId,
    refreshToken,
    onRequestAction,
}: {
    reviewId: string;
    refreshToken: number;
    onRequestAction: (action: AdminReviewActionRequest) => void;
}) {
    const [details, setDetails] = useState<AdminReviewDetails | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [retryTick, setRetryTick] = useState(0);

    const [historyPage, setHistoryPage] = useState(1);
    const [historyData, setHistoryData] =
        useState<ReviewModerationHistoryResponse | null>(null);
    const [historyLoading, setHistoryLoading] = useState(true);
    const [historyError, setHistoryError] = useState<string | null>(null);

    const detailsSeqRef = useRef(0);
    const historySeqRef = useRef(0);

    useEffect(() => {
        const reqId = ++detailsSeqRef.current;
        const controller = new AbortController();

        async function loadDetails() {
            try {
                const result = await adminReviewService.getReviewDetails(
                    reviewId,
                    controller.signal
                );
                if (detailsSeqRef.current === reqId) {
                    setDetails(result);
                    setError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (detailsSeqRef.current === reqId) {
                    setError(getReviewErrorMessage(err));
                }
            } finally {
                if (detailsSeqRef.current === reqId) {
                    setLoading(false);
                }
            }
        }

        void loadDetails();
        return () => controller.abort();
    }, [reviewId, refreshToken, retryTick]);

    useEffect(() => {
        const reqId = ++historySeqRef.current;
        const controller = new AbortController();

        async function loadHistory() {
            try {
                const result = await adminReviewService.getModerationHistory(
                    reviewId,
                    { page: historyPage, limit: HISTORY_PAGE_LIMIT },
                    controller.signal
                );
                if (historySeqRef.current === reqId) {
                    setHistoryData(result);
                    setHistoryError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (historySeqRef.current === reqId) {
                    setHistoryError(getReviewErrorMessage(err));
                }
            } finally {
                if (historySeqRef.current === reqId) {
                    setHistoryLoading(false);
                }
            }
        }

        void loadHistory();
        return () => controller.abort();
    }, [reviewId, historyPage, refreshToken, retryTick]);

    const handleRetry = () => {
        setLoading(true);
        setHistoryLoading(true);
        setError(null);
        setHistoryError(null);
        setRetryTick((prev) => prev + 1);
    };

    const handleHistoryPageChange = (nextPage: number) => {
        setHistoryLoading(true);
        setHistoryError(null);
        setHistoryPage(nextPage);
    };

    const statusMeta = details ? REVIEW_STATUS_META[details.status] : null;

    return (
        <>
            <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                    <span>Review Moderation Details</span>
                    <span className="font-mono text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                        #{reviewId.slice(-8).toUpperCase()}
                    </span>
                    {statusMeta && (
                        <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                            {statusMeta.label}
                        </span>
                    )}
                </DialogTitle>
                <DialogDescription>
                    Review content, linked customer reports, and immutable moderation audit
                    log.
                </DialogDescription>
            </DialogHeader>

            {loading && !details && (
                <div className="space-y-3 py-4" aria-busy="true">
                    <div className="h-24 rounded-xl bg-muted animate-pulse" />
                    <div className="h-32 rounded-xl bg-muted animate-pulse" />
                </div>
            )}

            {error && !details && (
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
                        onClick={handleRetry}
                    >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        Retry
                    </Button>
                </div>
            )}

            {details && (
                <div className="space-y-5 text-xs">
                    {/* Identity & Service Overview */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border bg-secondary/30 p-4">
                        <div className="space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Mechanic
                            </p>
                            <p className="text-sm font-bold text-foreground">
                                {details.mechanic.workshopName ??
                                    details.mechanic.fullName}
                            </p>
                            {details.mechanic.workshopName && (
                                <p className="text-muted-foreground">
                                    {details.mechanic.fullName}
                                </p>
                            )}
                            <p className="font-mono text-[11px] text-muted-foreground">
                                ID: {details.mechanic.userId}
                            </p>
                        </div>

                        <div className="space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Customer &amp; Service
                            </p>
                            <p className="text-sm font-bold text-foreground">
                                {details.customer.fullName}
                            </p>
                            <p className="text-muted-foreground">
                                {REVIEW_SERVICE_TYPE_LABELS[details.serviceType]} · Ref #
                                {details.serviceId.slice(-8).toUpperCase()}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                                Created {formatIndiaBookingDateTime(details.createdAt)}
                                {details.isEdited && details.editedAt
                                    ? ` · Edited ${formatIndiaBookingDateTime(details.editedAt)}`
                                    : ""}
                            </p>
                        </div>
                    </div>

                    {/* Rating, Written Review & Primary Moderation Trigger */}
                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <StarRatingDisplay
                                averageRating={details.rating}
                                totalRatings={1}
                                hasRatings={true}
                                showCount={false}
                                size="md"
                            />

                            {details.status === "published" ? (
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    onClick={() =>
                                        onRequestAction({
                                            kind: "hide",
                                            reviewId: details.id,
                                            rating: details.rating,
                                            mechanicName:
                                                details.mechanic.workshopName ??
                                                details.mechanic.fullName,
                                        })
                                    }
                                >
                                    <EyeOff className="h-3.5 w-3.5 mr-1.5" />
                                    Hide Review
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        onRequestAction({
                                            kind: "restore",
                                            reviewId: details.id,
                                            rating: details.rating,
                                            mechanicName:
                                                details.mechanic.workshopName ??
                                                details.mechanic.fullName,
                                        })
                                    }
                                >
                                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                                    Restore Review
                                </Button>
                            )}
                        </div>

                        {details.comment ? (
                            <p className="rounded-lg border border-border bg-secondary/30 p-3 text-foreground whitespace-pre-line break-words">
                                {details.comment}
                            </p>
                        ) : (
                            <p className="text-muted-foreground italic">
                                Rating-only review (no written comment).
                            </p>
                        )}

                        {details.feedbackTags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {details.feedbackTags.map((tag) => (
                                    <span
                                        key={tag}
                                        className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                                    >
                                        {FEEDBACK_TAG_LABELS[tag] ?? tag}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Associated Reports Summary */}
                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                            <div className="flex items-center gap-2">
                                <Flag className="h-4 w-4 text-primary" />
                                <h3 className="text-sm font-bold text-foreground">
                                    Associated Reports ({details.reportsSummary.totalShown})
                                </h3>
                            </div>
                            <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                                {details.reportsSummary.openCount} Open
                            </span>
                        </div>

                        {details.reportsSummary.items.length === 0 ? (
                            <p className="text-muted-foreground">
                                No customer or mechanic reports have been submitted for this
                                review.
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {details.reportsSummary.items.map((rep) => {
                                    const repMeta =
                                        REVIEW_REPORT_STATUS_META[rep.status];
                                    return (
                                        <div
                                            key={rep.reportId}
                                            className="rounded-lg border border-border bg-secondary/20 p-3 space-y-2"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono text-[11px] text-muted-foreground">
                                                            #{rep.reportId.slice(-8).toUpperCase()}
                                                        </span>
                                                        <span className="font-semibold text-foreground">
                                                            {REPORT_REASON_LABELS[rep.reason] ??
                                                                rep.reason}
                                                        </span>
                                                        <span className="text-[11px] text-muted-foreground">
                                                            by {rep.reporterName} ({rep.reporterRole})
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                                        Submitted{" "}
                                                        {formatIndiaBookingDateTime(
                                                            rep.submittedAt
                                                        )}
                                                    </p>
                                                </div>

                                                <span
                                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${repMeta.badgeClass}`}
                                                >
                                                    {repMeta.label}
                                                </span>
                                            </div>

                                            {rep.details && (
                                                <p className="text-foreground/90 whitespace-pre-line break-words">
                                                    {rep.details}
                                                </p>
                                            )}

                                            {rep.resolutionNote && (
                                                <p className="text-[11px] text-muted-foreground">
                                                    Resolution note: {rep.resolutionNote}
                                                </p>
                                            )}

                                            {rep.status === "open" && (
                                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            onRequestAction({
                                                                kind: "dismiss_report",
                                                                reportId: rep.reportId,
                                                                reviewId: details.id,
                                                            })
                                                        }
                                                    >
                                                        Dismiss Report
                                                    </Button>

                                                    {details.status === "published" ? (
                                                        <Button
                                                            type="button"
                                                            variant="destructive"
                                                            size="sm"
                                                            onClick={() =>
                                                                onRequestAction({
                                                                    kind: "hide",
                                                                    reviewId: details.id,
                                                                    rating: details.rating,
                                                                    mechanicName:
                                                                        details.mechanic
                                                                            .workshopName ??
                                                                        details.mechanic
                                                                            .fullName,
                                                                    associatedReportId:
                                                                        rep.reportId,
                                                                })
                                                            }
                                                        >
                                                            <EyeOff className="h-3.5 w-3.5 mr-1" />
                                                            Hide Review &amp; Resolve
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={() =>
                                                                onRequestAction({
                                                                    kind: "resolve_report",
                                                                    reportId: rep.reportId,
                                                                    reviewId: details.id,
                                                                })
                                                            }
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                                            Resolve (Already Hidden)
                                                        </Button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Paginated Moderation History (immutable) */}
                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                            <div className="flex items-center gap-2">
                                <History className="h-4 w-4 text-primary" />
                                <h3 className="text-sm font-bold text-foreground">
                                    Moderation Audit History
                                </h3>
                            </div>
                            {historyData && (
                                <span className="text-[11px] text-muted-foreground">
                                    {historyData.pagination.total} recorded{" "}
                                    {historyData.pagination.total === 1
                                        ? "entry"
                                        : "entries"}
                                </span>
                            )}
                        </div>

                        {historyLoading && !historyData && (
                            <p className="text-muted-foreground">
                                Loading audit history...
                            </p>
                        )}

                        {historyError && (
                            <p className="text-destructive">{historyError}</p>
                        )}

                        {historyData && historyData.history.length === 0 && (
                            <p className="text-muted-foreground">
                                No moderation actions have been taken on this review.
                            </p>
                        )}

                        {historyData && historyData.history.length > 0 && (
                            <div className="space-y-2.5">
                                {historyData.history.map((entry, idx) => {
                                    const actionMeta =
                                        MODERATION_ACTION_META[entry.action];
                                    return (
                                        <div
                                            key={`${entry.moderatedAt}-${entry.action}-${idx}`}
                                            className="rounded-lg border border-border bg-secondary/20 p-3 space-y-1.5"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${actionMeta.badgeClass}`}
                                                    >
                                                        {actionMeta.label}
                                                    </span>
                                                    <span className="text-muted-foreground">
                                                        {entry.previousStatus} → {entry.newStatus}
                                                    </span>
                                                    <span className="font-medium text-foreground">
                                                        by{" "}
                                                        {entry.moderatedByName ??
                                                            entry.moderatedBy}
                                                    </span>
                                                </div>

                                                <span className="text-[11px] text-muted-foreground">
                                                    {formatIndiaBookingDateTime(
                                                        entry.moderatedAt
                                                    )}
                                                </span>
                                            </div>

                                            <p className="text-foreground/90 whitespace-pre-line break-words">
                                                {entry.reason}
                                            </p>

                                            {entry.associatedReportId && (
                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    Linked report #
                                                    {entry.associatedReportId
                                                        .slice(-8)
                                                        .toUpperCase()}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}

                                <ReviewPaginationBar
                                    pagination={historyData.pagination}
                                    itemLabel="history entries"
                                    disabled={historyLoading}
                                    onPageChange={handleHistoryPageChange}
                                />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}

export function AdminReviewDetailsDialog({
    reviewId,
    refreshToken,
    onClose,
    onRequestAction,
}: AdminReviewDetailsDialogProps) {
    if (!reviewId) {
        return null;
    }

    return (
        <Dialog open={true} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto border border-border bg-card text-foreground">
                <AdminReviewDetailsBody
                    key={reviewId}
                    reviewId={reviewId}
                    refreshToken={refreshToken}
                    onRequestAction={onRequestAction}
                />
            </DialogContent>
        </Dialog>
    );
}
