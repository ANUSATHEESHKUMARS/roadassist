import { useEffect, useRef, useState } from "react";
import { AlertTriangle, MessageSquare, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { RatingDistributionBars } from "@/components/review/RatingDistributionBars";
import { ReviewCard } from "@/components/review/ReviewCard";
import { ReviewPaginationBar } from "@/components/review/ReviewPaginationBar";
import { ReviewReportModal } from "@/components/review/ReviewReportModal";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import { reviewService } from "@/services/review/reviewService";
import {
    PUBLIC_REVIEW_SORT_OPTIONS,
    type PublicMechanicReview,
    type PublicReviewSortOption,
    type PublishedMechanicReviewsResponse,
    type ReviewServiceType,
    type StarValue,
} from "@/types/review";
import {
    EMPTY_RATING_DISTRIBUTION,
    getReviewErrorMessage,
    isRequestAborted,
    PUBLIC_REVIEW_SORT_LABELS,
} from "@/utils/reviewFormat";

interface MechanicReviewsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mechanicId: string | null;
    mechanicName?: string;
    workshopName?: string;
    allowReport?: boolean;
}

const DEFAULT_LIMIT = 5;

function MechanicReviewsDialogBody({
    mechanicId,
    mechanicName,
    workshopName,
    allowReport,
    onSelectReportTarget,
}: {
    mechanicId: string;
    mechanicName?: string;
    workshopName?: string;
    allowReport: boolean;
    onSelectReportTarget: (review: PublicMechanicReview) => void;
}) {
    const [page, setPage] = useState(1);
    const [ratingFilter, setRatingFilter] = useState<StarValue | undefined>(
        undefined
    );
    const [serviceTypeFilter, setServiceTypeFilter] = useState<
        ReviewServiceType | undefined
    >(undefined);
    const [sortBy, setSortBy] = useState<PublicReviewSortOption>("recent");
    const [reloadTick, setReloadTick] = useState(0);

    const [data, setData] = useState<PublishedMechanicReviewsResponse | null>(
        null
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const requestSeqRef = useRef(0);

    useEffect(() => {
        const requestId = ++requestSeqRef.current;
        const controller = new AbortController();

        async function loadReviews() {
            try {
                const result = await reviewService.getPublishedMechanicReviews(
                    mechanicId,
                    {
                        page,
                        limit: DEFAULT_LIMIT,
                        ...(ratingFilter !== undefined
                            ? { rating: ratingFilter }
                            : {}),
                        ...(serviceTypeFilter !== undefined
                            ? { serviceType: serviceTypeFilter }
                            : {}),
                        sortBy,
                    },
                    controller.signal
                );

                if (requestSeqRef.current === requestId) {
                    setData(result);
                    setError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (requestSeqRef.current === requestId) {
                    setError(getReviewErrorMessage(err));
                }
            } finally {
                if (requestSeqRef.current === requestId) {
                    setLoading(false);
                }
            }
        }

        void loadReviews();
        return () => controller.abort();
    }, [mechanicId, page, ratingFilter, serviceTypeFilter, sortBy, reloadTick]);

    const handleRatingChange = (next: string) => {
        setLoading(true);
        setError(null);
        setRatingFilter(next ? (Number(next) as StarValue) : undefined);
        setPage(1);
    };

    const handleServiceTypeChange = (next: string) => {
        setLoading(true);
        setError(null);
        setServiceTypeFilter(next ? (next as ReviewServiceType) : undefined);
        setPage(1);
    };

    const handleSortChange = (next: PublicReviewSortOption) => {
        setLoading(true);
        setError(null);
        setSortBy(next);
        setPage(1);
    };

    const handlePageChange = (nextPage: number) => {
        setLoading(true);
        setError(null);
        setPage(nextPage);
    };

    const handleRetry = () => {
        setLoading(true);
        setError(null);
        setReloadTick((prev) => prev + 1);
    };

    const resolvedName =
        data?.mechanic.workshopName ??
        workshopName ??
        data?.mechanic.fullName ??
        mechanicName ??
        "Mechanic";
    const resolvedFullName = data?.mechanic.fullName ?? mechanicName;
    const summary = data?.summary;
    const hasAnyFilters =
        ratingFilter !== undefined ||
        serviceTypeFilter !== undefined ||
        sortBy !== "recent";

    return (
        <>
            <DialogHeader>
                <DialogTitle>{resolvedName} — Customer Reviews</DialogTitle>
                <DialogDescription>
                    {resolvedFullName && resolvedFullName !== resolvedName
                        ? `Verified customer ratings and written feedback for ${resolvedFullName}.`
                        : "Verified published customer ratings and feedback."}
                </DialogDescription>
            </DialogHeader>

            {/* Overall summary remains independent of review list filters */}
            <div className="rounded-xl border border-border bg-secondary/30 p-4 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-center">
                <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                        Overall Rating
                    </p>
                    <div className="text-3xl font-bold text-foreground">
                        {summary?.hasRatings && summary.averageRating !== null
                            ? summary.averageRating.toFixed(1)
                            : "—"}
                    </div>
                    <StarRatingDisplay
                        averageRating={summary?.averageRating ?? null}
                        totalRatings={summary?.totalRatings ?? 0}
                        hasRatings={summary?.hasRatings ?? false}
                        size="sm"
                    />
                </div>

                <RatingDistributionBars
                    distribution={
                        summary?.ratingDistribution ?? EMPTY_RATING_DISTRIBUTION
                    }
                    totalRatings={summary?.totalRatings ?? 0}
                />
            </div>

            {/* Filter & Sort Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                    aria-label="Filter by star rating"
                    value={ratingFilter ?? ""}
                    onChange={(e) => handleRatingChange(e.target.value)}
                    className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                    <option value="">All Star Ratings</option>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
                </select>

                <select
                    aria-label="Filter by service type"
                    value={serviceTypeFilter ?? ""}
                    onChange={(e) => handleServiceTypeChange(e.target.value)}
                    className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                    <option value="">All Service Types</option>
                    <option value="scheduled">Scheduled Service</option>
                    <option value="emergency">Emergency Assistance</option>
                </select>

                <select
                    aria-label="Sort reviews"
                    value={sortBy}
                    onChange={(e) =>
                        handleSortChange(e.target.value as PublicReviewSortOption)
                    }
                    className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                    {PUBLIC_REVIEW_SORT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                            Sort: {PUBLIC_REVIEW_SORT_LABELS[opt]}
                        </option>
                    ))}
                </select>
            </div>

            {loading && (
                <div className="space-y-3" aria-busy="true">
                    {[1, 2, 3].map((idx) => (
                        <div
                            key={idx}
                            className="rounded-xl border border-border bg-secondary/20 p-4 animate-pulse space-y-2"
                        >
                            <div className="h-4 w-36 rounded bg-muted" />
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
                    <div className="flex items-center gap-2 text-xs text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                    </div>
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

            {!loading && !error && data && data.reviews.length === 0 && (
                <div className="rounded-xl border border-border bg-secondary/20 p-8 text-center space-y-2">
                    <MessageSquare className="h-6 w-6 text-muted-foreground mx-auto" />
                    <p className="text-sm font-semibold text-foreground">
                        {hasAnyFilters
                            ? "No matching reviews found"
                            : "No published reviews yet"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {hasAnyFilters
                            ? "Try clearing your filters to view other published customer reviews."
                            : "This mechanic has not received published customer reviews yet."}
                    </p>
                </div>
            )}

            {!loading && !error && data && data.reviews.length > 0 && (
                <div className="space-y-3">
                    {data.reviews.map((review) => (
                        <ReviewCard
                            key={review.id}
                            review={review}
                            onReport={
                                allowReport
                                    ? (target) => onSelectReportTarget(target)
                                    : undefined
                            }
                        />
                    ))}

                    <ReviewPaginationBar
                        pagination={data.pagination}
                        itemLabel="reviews"
                        disabled={loading}
                        onPageChange={handlePageChange}
                    />
                </div>
            )}
        </>
    );
}

export function MechanicReviewsDialog({
    open,
    onOpenChange,
    mechanicId,
    mechanicName,
    workshopName,
    allowReport = true,
}: MechanicReviewsDialogProps) {
    const [reportTarget, setReportTarget] = useState<PublicMechanicReview | null>(
        null
    );

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto border border-border bg-card text-foreground">
                    {open && mechanicId && (
                        <MechanicReviewsDialogBody
                            key={mechanicId}
                            mechanicId={mechanicId}
                            mechanicName={mechanicName}
                            workshopName={workshopName}
                            allowReport={allowReport}
                            onSelectReportTarget={(target) =>
                                setReportTarget(target)
                            }
                        />
                    )}
                </DialogContent>
            </Dialog>

            <ReviewReportModal
                open={reportTarget !== null}
                onOpenChange={(next) => {
                    if (!next) setReportTarget(null);
                }}
                review={reportTarget}
            />
        </>
    );
}
