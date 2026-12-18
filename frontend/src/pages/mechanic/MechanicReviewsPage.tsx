import { useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Flag,
    MessageSquare,
    RefreshCw,
    Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MyReviewReportsSection } from "@/components/review/MyReviewReportsSection";
import { RatingDistributionBars } from "@/components/review/RatingDistributionBars";
import { ReviewCard } from "@/components/review/ReviewCard";
import { ReviewPaginationBar } from "@/components/review/ReviewPaginationBar";
import { ReviewReportModal } from "@/components/review/ReviewReportModal";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import { reviewService } from "@/services/review/reviewService";
import { useAuthStore } from "@/store/authStore";
import {
    PUBLIC_REVIEW_SORT_OPTIONS,
    type MechanicOwnReviewsResponse,
    type MechanicReviewDashboard,
    type PublicMechanicReview,
    type PublicReviewSortOption,
    type ReviewServiceType,
    type StarValue,
} from "@/types/review";
import {
    EMPTY_RATING_DISTRIBUTION,
    formatRatingCountLabel,
    getReviewErrorMessage,
    isRequestAborted,
    PUBLIC_REVIEW_SORT_LABELS,
} from "@/utils/reviewFormat";

type MechanicReviewsTab = "reviews" | "reports";

const REVIEWS_PER_PAGE = 8;

function MechanicReviewsContent() {
    const [activeTab, setActiveTab] = useState<MechanicReviewsTab>("reviews");
    const [dashboard, setDashboard] = useState<MechanicReviewDashboard | null>(
        null
    );
    const [dashboardLoading, setDashboardLoading] = useState(true);
    const [dashboardError, setDashboardError] = useState<string | null>(null);
    const [dashboardReloadTick, setDashboardReloadTick] = useState(0);

    const [page, setPage] = useState(1);
    const [ratingFilter, setRatingFilter] = useState<StarValue | undefined>(
        undefined
    );
    const [serviceTypeFilter, setServiceTypeFilter] = useState<
        ReviewServiceType | undefined
    >(undefined);
    const [writtenOnly, setWrittenOnly] = useState(false);
    const [sortBy, setSortBy] = useState<PublicReviewSortOption>("recent");
    const [reviewsReloadTick, setReviewsReloadTick] = useState(0);

    const [reviewsData, setReviewsData] =
        useState<MechanicOwnReviewsResponse | null>(null);
    const [reviewsLoading, setReviewsLoading] = useState(true);
    const [reviewsError, setReviewsError] = useState<string | null>(null);

    const [reportTarget, setReportTarget] = useState<PublicMechanicReview | null>(
        null
    );
    const [reportRefreshTick, setReportRefreshTick] = useState(0);

    const dashboardSeqRef = useRef(0);
    const reviewsSeqRef = useRef(0);

    useEffect(() => {
        const reqId = ++dashboardSeqRef.current;
        const controller = new AbortController();

        async function loadDashboard() {
            try {
                const result = await reviewService.getMechanicDashboard(
                    controller.signal
                );
                if (dashboardSeqRef.current === reqId) {
                    setDashboard(result);
                    setDashboardError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (dashboardSeqRef.current === reqId) {
                    setDashboardError(getReviewErrorMessage(err));
                }
            } finally {
                if (dashboardSeqRef.current === reqId) {
                    setDashboardLoading(false);
                }
            }
        }

        void loadDashboard();
        return () => controller.abort();
    }, [dashboardReloadTick]);

    useEffect(() => {
        if (activeTab !== "reviews") return;
        const reqId = ++reviewsSeqRef.current;
        const controller = new AbortController();

        async function loadOwnReviews() {
            try {
                const result = await reviewService.getMechanicOwnReviews(
                    {
                        page,
                        limit: REVIEWS_PER_PAGE,
                        ...(ratingFilter !== undefined
                            ? { rating: ratingFilter }
                            : {}),
                        ...(serviceTypeFilter !== undefined
                            ? { serviceType: serviceTypeFilter }
                            : {}),
                        ...(writtenOnly ? { writtenOnly: true } : {}),
                        sortBy,
                    },
                    controller.signal
                );
                if (reviewsSeqRef.current === reqId) {
                    setReviewsData(result);
                    setReviewsError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (reviewsSeqRef.current === reqId) {
                    setReviewsError(getReviewErrorMessage(err));
                }
            } finally {
                if (reviewsSeqRef.current === reqId) {
                    setReviewsLoading(false);
                }
            }
        }

        void loadOwnReviews();
        return () => controller.abort();
    }, [
        activeTab,
        page,
        ratingFilter,
        serviceTypeFilter,
        writtenOnly,
        sortBy,
        reviewsReloadTick,
    ]);

    const refreshDashboard = () => {
        setDashboardLoading(true);
        setDashboardError(null);
        setDashboardReloadTick((prev) => prev + 1);
    };

    const refreshReviews = () => {
        setReviewsLoading(true);
        setReviewsError(null);
        setReviewsReloadTick((prev) => prev + 1);
    };

    const handleReportSubmitted = () => {
        setReportRefreshTick((prev) => prev + 1);
        refreshDashboard();
    };

    const hasReviewsFilter =
        ratingFilter !== undefined ||
        serviceTypeFilter !== undefined ||
        writtenOnly ||
        sortBy !== "recent";

    return (
        <div className="min-h-full bg-background text-foreground space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Ratings &amp; Reviews
                    </h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        Monitor your verified customer rating summary, review breakdown,
                        and reports you have submitted for moderation.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={dashboardLoading || reviewsLoading}
                    onClick={() => {
                        refreshDashboard();
                        if (activeTab === "reviews") {
                            refreshReviews();
                        } else {
                            setReportRefreshTick((prev) => prev + 1);
                        }
                    }}
                >
                    <RefreshCw
                        className={`h-3.5 w-3.5 mr-1.5 ${
                            dashboardLoading || reviewsLoading ? "animate-spin" : ""
                        }`}
                    />
                    Refresh
                </Button>
            </div>

            {dashboardError && (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                    <span className="flex items-center gap-2 text-xs text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        {dashboardError}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={refreshDashboard}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {/* Dashboard Statistics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-border bg-card">
                    <CardContent className="p-4 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Average Rating
                        </p>
                        {dashboard?.hasRatings && dashboard.averageRating !== null ? (
                            <p className="text-2xl font-bold text-foreground">
                                {dashboard.averageRating.toFixed(1)}
                                <span className="text-xs font-normal text-muted-foreground ml-1">
                                    / 5.0
                                </span>
                            </p>
                        ) : (
                            <p className="text-lg font-semibold text-muted-foreground">
                                No ratings yet
                            </p>
                        )}
                        <StarRatingDisplay
                            averageRating={dashboard?.averageRating ?? null}
                            totalRatings={dashboard?.totalRatings ?? 0}
                            hasRatings={dashboard?.hasRatings ?? false}
                            showCount={false}
                            size="sm"
                        />
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Published Ratings
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                            {dashboard?.totalRatings ?? 0}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {formatRatingCountLabel(dashboard?.totalRatings ?? 0)}
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Written Reviews
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                            {dashboard?.totalPublishedWrittenReviews ?? 0}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            Published reviews with comments
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            My Submitted Reports
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                            {dashboard?.submittedReportsCount ?? 0}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {dashboard?.openReportsCount ?? 0} currently open (flagged by you)
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Rating Distribution */}
            <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Star className="h-4 w-4 text-primary" />
                        Rating Distribution
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <RatingDistributionBars
                        distribution={
                            dashboard?.ratingDistribution ?? EMPTY_RATING_DISTRIBUTION
                        }
                        totalRatings={dashboard?.totalRatings ?? 0}
                    />
                    {dashboard && !dashboard.hasRatings && (
                        <p className="text-xs text-muted-foreground">
                            You have not received any published customer ratings yet. Once
                            customers review your completed services, your live rating
                            breakdown will appear here.
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* Navigation Tabs: Customer Reviews vs My Submitted Reports */}
            <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                <button
                    type="button"
                    onClick={() => {
                        if (activeTab !== "reviews") {
                            setReviewsLoading(true);
                            setActiveTab("reviews");
                        }
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        activeTab === "reviews"
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Customer Reviews ({dashboard?.totalRatings ?? 0})
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab("reports")}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        activeTab === "reports"
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                >
                    <Flag className="h-3.5 w-3.5" />
                    My Reports ({dashboard?.submittedReportsCount ?? 0})
                </button>
            </div>

            {activeTab === "reviews" && (
                <div className="space-y-4">
                    {/* Filter & Sort Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <select
                            aria-label="Filter reviews by rating"
                            value={ratingFilter ?? ""}
                            onChange={(e) => {
                                setReviewsLoading(true);
                                setRatingFilter(
                                    e.target.value
                                        ? (Number(e.target.value) as StarValue)
                                        : undefined
                                );
                                setPage(1);
                            }}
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
                            aria-label="Filter reviews by service type"
                            value={serviceTypeFilter ?? ""}
                            onChange={(e) => {
                                setReviewsLoading(true);
                                setServiceTypeFilter(
                                    e.target.value
                                        ? (e.target.value as ReviewServiceType)
                                        : undefined
                                );
                                setPage(1);
                            }}
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                            <option value="">All Service Types</option>
                            <option value="scheduled">Scheduled Service</option>
                            <option value="emergency">Emergency Assistance</option>
                        </select>

                        <select
                            aria-label="Sort reviews"
                            value={sortBy}
                            onChange={(e) => {
                                setReviewsLoading(true);
                                setSortBy(e.target.value as PublicReviewSortOption);
                                setPage(1);
                            }}
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                            {PUBLIC_REVIEW_SORT_OPTIONS.map((option) => (
                                <option key={option} value={option}>
                                    Sort: {PUBLIC_REVIEW_SORT_LABELS[option]}
                                </option>
                            ))}
                        </select>

                        <label className="flex h-9 items-center gap-2 rounded-lg border border-border bg-input px-3 text-xs text-foreground cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={writtenOnly}
                                onChange={(e) => {
                                    setReviewsLoading(true);
                                    setWrittenOnly(e.target.checked);
                                    setPage(1);
                                }}
                                className="rounded border-border accent-primary cursor-pointer"
                            />
                            <span>Written comments only</span>
                        </label>
                    </div>

                    {reviewsLoading && (
                        <div className="space-y-3" aria-busy="true">
                            {[1, 2, 3].map((idx) => (
                                <div
                                    key={idx}
                                    className="rounded-xl border border-border bg-card p-4 animate-pulse space-y-2"
                                >
                                    <div className="h-4 w-44 rounded bg-muted" />
                                    <div className="h-3 w-full rounded bg-muted" />
                                </div>
                            ))}
                        </div>
                    )}

                    {!reviewsLoading && reviewsError && (
                        <div
                            role="alert"
                            className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                            <span className="flex items-center gap-2 text-xs text-destructive">
                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                {reviewsError}
                            </span>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={refreshReviews}
                            >
                                Retry
                            </Button>
                        </div>
                    )}

                    {!reviewsLoading &&
                        !reviewsError &&
                        reviewsData &&
                        reviewsData.reviews.length === 0 && (
                            <Card className="border-border bg-card">
                                <CardContent className="p-8 text-center space-y-2">
                                    <MessageSquare className="h-6 w-6 text-muted-foreground mx-auto" />
                                    <p className="text-sm font-semibold text-foreground">
                                        {hasReviewsFilter
                                            ? "No reviews match these filters"
                                            : "No published customer reviews yet"}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {hasReviewsFilter
                                            ? "Adjust or clear filters to see other customer reviews."
                                            : "Completed services reviewed by customers will appear here."}
                                    </p>
                                </CardContent>
                            </Card>
                        )}

                    {!reviewsLoading &&
                        !reviewsError &&
                        reviewsData &&
                        reviewsData.reviews.length > 0 && (
                            <div className="space-y-3">
                                {reviewsData.reviews.map((review) => (
                                    <ReviewCard
                                        key={review.id}
                                        review={review}
                                        onReport={(target) => setReportTarget(target)}
                                    />
                                ))}

                                <ReviewPaginationBar
                                    pagination={reviewsData.pagination}
                                    itemLabel="reviews"
                                    disabled={reviewsLoading}
                                    onPageChange={(nextPage) => {
                                        setReviewsLoading(true);
                                        setPage(nextPage);
                                    }}
                                />
                            </div>
                        )}
                </div>
            )}

            {activeTab === "reports" && (
                <MyReviewReportsSection refreshToken={reportRefreshTick} />
            )}

            <ReviewReportModal
                open={reportTarget !== null}
                onOpenChange={(next) => {
                    if (!next) setReportTarget(null);
                }}
                review={reportTarget}
                onSuccess={handleReportSubmitted}
            />
        </div>
    );
}

export default function MechanicReviewsPage() {
    const authIdentityKey = useAuthStore(
        (s) => `${s.user?.userId ?? ""}:${s.user?.activeRole ?? ""}`
    );

    return <MechanicReviewsContent key={authIdentityKey} />;
}
