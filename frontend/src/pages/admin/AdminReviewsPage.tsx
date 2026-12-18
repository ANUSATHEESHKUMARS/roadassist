import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Flag, RefreshCw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminReviewDetailsDialog } from "@/components/admin/reviews/AdminReviewDetailsDialog";
import {
    AdminReviewModerationModal,
    type AdminReviewActionRequest,
} from "@/components/admin/reviews/AdminReviewModerationModal";
import {
    AdminReviewReportsTableSection,
    type AdminReportFiltersState,
} from "@/components/admin/reviews/AdminReviewReportsTableSection";
import { AdminReviewStatsCards } from "@/components/admin/reviews/AdminReviewStatsCards";
import {
    AdminReviewsTableSection,
    type AdminReviewsFiltersState,
} from "@/components/admin/reviews/AdminReviewsTableSection";
import { adminReviewService } from "@/services/admin/adminReviewService";
import { useAuthStore } from "@/store/authStore";
import type {
    AdminReviewListResponse,
    AdminReviewReportListResponse,
    AdminReviewStatistics,
} from "@/types/review";
import {
    getReviewErrorMessage,
    isRequestAborted,
    isValidObjectIdFormat,
} from "@/utils/reviewFormat";

type AdminReviewsTab = "reviews" | "reports";

const DEFAULT_REVIEW_FILTERS: AdminReviewsFiltersState = {
    searchInput: "",
    mechanicIdInput: "",
    customerIdInput: "",
    rating: "",
    serviceType: "all",
    status: "all",
    hasOpenReports: "all",
    fromDate: "",
    toDate: "",
    sortBy: "newest",
};

const DEFAULT_REPORT_FILTERS: AdminReportFiltersState = {
    status: "all",
    reason: "all",
    reporterRole: "all",
    mechanicIdInput: "",
    reviewIdInput: "",
    fromDate: "",
    toDate: "",
};

function AdminReviewsContent() {
    const [activeTab, setActiveTab] = useState<AdminReviewsTab>("reviews");
    const [mutationTick, setMutationTick] = useState(0);

    // Statistics
    const [stats, setStats] = useState<AdminReviewStatistics | null>(null);
    const [statsLoading, setStatsLoading] = useState(true);
    const [statsError, setStatsError] = useState<string | null>(null);

    // All Reviews state
    const [reviewFilters, setReviewFilters] = useState<AdminReviewsFiltersState>(
        DEFAULT_REVIEW_FILTERS
    );
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [reviewsPage, setReviewsPage] = useState(1);
    const [reviewsLimit, setReviewsLimit] = useState(10);
    const [reviewsData, setReviewsData] =
        useState<AdminReviewListResponse | null>(null);
    const [reviewsLoading, setReviewsLoading] = useState(true);
    const [reviewsError, setReviewsError] = useState<string | null>(null);

    // Reports state
    const [reportFilters, setReportFilters] = useState<AdminReportFiltersState>(
        DEFAULT_REPORT_FILTERS
    );
    const [reportsPage, setReportsPage] = useState(1);
    const [reportsLimit, setReportsLimit] = useState(10);
    const [reportsData, setReportsData] =
        useState<AdminReviewReportListResponse | null>(null);
    const [reportsLoading, setReportsLoading] = useState(true);
    const [reportsError, setReportsError] = useState<string | null>(null);

    // Interactive modals
    const [detailsReviewId, setDetailsReviewId] = useState<string | null>(null);
    const [pendingAction, setPendingAction] =
        useState<AdminReviewActionRequest | null>(null);

    const statsSeqRef = useRef(0);
    const reviewsSeqRef = useRef(0);
    const reportsSeqRef = useRef(0);

    useEffect(() => {
        const nextTrimmed = reviewFilters.searchInput.trim();
        const timer = window.setTimeout(() => {
            setDebouncedSearch((prev) => {
                if (prev !== nextTrimmed) {
                    setReviewsLoading(true);
                    setReviewsPage(1);
                }
                return nextTrimmed;
            });
        }, 350);
        return () => window.clearTimeout(timer);
    }, [reviewFilters.searchInput]);

    useEffect(() => {
        const seq = ++statsSeqRef.current;
        const controller = new AbortController();

        async function loadStats() {
            try {
                const result = await adminReviewService.getStatistics(
                    controller.signal
                );
                if (statsSeqRef.current === seq) {
                    setStats(result);
                    setStatsError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (statsSeqRef.current === seq) {
                    setStatsError(getReviewErrorMessage(err));
                }
            } finally {
                if (statsSeqRef.current === seq) {
                    setStatsLoading(false);
                }
            }
        }

        void loadStats();
        return () => controller.abort();
    }, [mutationTick]);

    const validatedReviewMechanicId = isValidObjectIdFormat(
        reviewFilters.mechanicIdInput
    )
        ? reviewFilters.mechanicIdInput.trim()
        : undefined;
    const validatedReviewCustomerId = isValidObjectIdFormat(
        reviewFilters.customerIdInput
    )
        ? reviewFilters.customerIdInput.trim()
        : undefined;

    useEffect(() => {
        if (activeTab !== "reviews") return;
        const seq = ++reviewsSeqRef.current;
        const controller = new AbortController();

        async function loadReviews() {
            try {
                const result = await adminReviewService.listReviews(
                    {
                        page: reviewsPage,
                        limit: reviewsLimit,
                        ...(validatedReviewMechanicId
                            ? { mechanicId: validatedReviewMechanicId }
                            : {}),
                        ...(validatedReviewCustomerId
                            ? { customerId: validatedReviewCustomerId }
                            : {}),
                        ...(reviewFilters.rating !== ""
                            ? { rating: reviewFilters.rating }
                            : {}),
                        serviceType: reviewFilters.serviceType,
                        status: reviewFilters.status,
                        ...(reviewFilters.hasOpenReports !== "all"
                            ? {
                                  hasOpenReports:
                                      reviewFilters.hasOpenReports === "true",
                              }
                            : {}),
                        ...(reviewFilters.fromDate
                            ? { fromDate: reviewFilters.fromDate }
                            : {}),
                        ...(reviewFilters.toDate
                            ? { toDate: reviewFilters.toDate }
                            : {}),
                        ...(debouncedSearch ? { search: debouncedSearch } : {}),
                        sortBy: reviewFilters.sortBy,
                    },
                    controller.signal
                );
                if (reviewsSeqRef.current === seq) {
                    setReviewsData(result);
                    setReviewsError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (reviewsSeqRef.current === seq) {
                    setReviewsError(getReviewErrorMessage(err));
                }
            } finally {
                if (reviewsSeqRef.current === seq) {
                    setReviewsLoading(false);
                }
            }
        }

        void loadReviews();
        return () => controller.abort();
    }, [
        activeTab,
        reviewsPage,
        reviewsLimit,
        validatedReviewMechanicId,
        validatedReviewCustomerId,
        reviewFilters.rating,
        reviewFilters.serviceType,
        reviewFilters.status,
        reviewFilters.hasOpenReports,
        reviewFilters.fromDate,
        reviewFilters.toDate,
        reviewFilters.sortBy,
        debouncedSearch,
        mutationTick,
    ]);

    const validatedReportMechanicId = isValidObjectIdFormat(
        reportFilters.mechanicIdInput
    )
        ? reportFilters.mechanicIdInput.trim()
        : undefined;
    const validatedReportReviewId = isValidObjectIdFormat(
        reportFilters.reviewIdInput
    )
        ? reportFilters.reviewIdInput.trim()
        : undefined;

    useEffect(() => {
        if (activeTab !== "reports") return;
        const seq = ++reportsSeqRef.current;
        const controller = new AbortController();

        async function loadReports() {
            try {
                const result = await adminReviewService.listReports(
                    {
                        page: reportsPage,
                        limit: reportsLimit,
                        status: reportFilters.status,
                        reason: reportFilters.reason,
                        reporterRole: reportFilters.reporterRole,
                        ...(validatedReportMechanicId
                            ? { mechanicId: validatedReportMechanicId }
                            : {}),
                        ...(validatedReportReviewId
                            ? { reviewId: validatedReportReviewId }
                            : {}),
                        ...(reportFilters.fromDate
                            ? { fromDate: reportFilters.fromDate }
                            : {}),
                        ...(reportFilters.toDate
                            ? { toDate: reportFilters.toDate }
                            : {}),
                    },
                    controller.signal
                );
                if (reportsSeqRef.current === seq) {
                    setReportsData(result);
                    setReportsError(null);
                }
            } catch (err) {
                if (isRequestAborted(err)) return;
                if (reportsSeqRef.current === seq) {
                    setReportsError(getReviewErrorMessage(err));
                }
            } finally {
                if (reportsSeqRef.current === seq) {
                    setReportsLoading(false);
                }
            }
        }

        void loadReports();
        return () => controller.abort();
    }, [
        activeTab,
        reportsPage,
        reportsLimit,
        reportFilters.status,
        reportFilters.reason,
        reportFilters.reporterRole,
        validatedReportMechanicId,
        validatedReportReviewId,
        reportFilters.fromDate,
        reportFilters.toDate,
        mutationTick,
    ]);

    const triggerRefreshAll = () => {
        setStatsLoading(true);
        setReviewsLoading(true);
        setReportsLoading(true);
        setMutationTick((prev) => prev + 1);
    };

    const handleReviewFilterChange = (
        patch: Partial<AdminReviewsFiltersState>
    ) => {
        const nextFilters = { ...reviewFilters, ...patch };
        const nextMechValid = isValidObjectIdFormat(nextFilters.mechanicIdInput)
            ? nextFilters.mechanicIdInput.trim()
            : undefined;
        const nextCustValid = isValidObjectIdFormat(nextFilters.customerIdInput)
            ? nextFilters.customerIdInput.trim()
            : undefined;
        const queryAffected =
            nextFilters.rating !== reviewFilters.rating ||
            nextFilters.serviceType !== reviewFilters.serviceType ||
            nextFilters.status !== reviewFilters.status ||
            nextFilters.hasOpenReports !== reviewFilters.hasOpenReports ||
            nextFilters.fromDate !== reviewFilters.fromDate ||
            nextFilters.toDate !== reviewFilters.toDate ||
            nextFilters.sortBy !== reviewFilters.sortBy ||
            nextMechValid !== validatedReviewMechanicId ||
            nextCustValid !== validatedReviewCustomerId;

        if (queryAffected) {
            setReviewsLoading(true);
            setReviewsPage(1);
        }
        setReviewFilters(nextFilters);
    };

    const handleResetReviewFilters = () => {
        const queryAffected =
            debouncedSearch !== "" ||
            validatedReviewMechanicId !== undefined ||
            validatedReviewCustomerId !== undefined ||
            reviewFilters.rating !== "" ||
            reviewFilters.serviceType !== "all" ||
            reviewFilters.status !== "all" ||
            reviewFilters.hasOpenReports !== "all" ||
            reviewFilters.fromDate !== "" ||
            reviewFilters.toDate !== "" ||
            reviewFilters.sortBy !== "newest" ||
            reviewsPage !== 1;
        if (queryAffected) {
            setReviewsLoading(true);
        }
        setReviewFilters(DEFAULT_REVIEW_FILTERS);
        setDebouncedSearch("");
        setReviewsPage(1);
    };

    const handleReportFilterChange = (
        patch: Partial<AdminReportFiltersState>
    ) => {
        const nextFilters = { ...reportFilters, ...patch };
        const nextMechValid = isValidObjectIdFormat(nextFilters.mechanicIdInput)
            ? nextFilters.mechanicIdInput.trim()
            : undefined;
        const nextRevValid = isValidObjectIdFormat(nextFilters.reviewIdInput)
            ? nextFilters.reviewIdInput.trim()
            : undefined;
        const queryAffected =
            nextFilters.status !== reportFilters.status ||
            nextFilters.reason !== reportFilters.reason ||
            nextFilters.reporterRole !== reportFilters.reporterRole ||
            nextFilters.fromDate !== reportFilters.fromDate ||
            nextFilters.toDate !== reportFilters.toDate ||
            nextMechValid !== validatedReportMechanicId ||
            nextRevValid !== validatedReportReviewId;

        if (queryAffected) {
            setReportsLoading(true);
            setReportsPage(1);
        }
        setReportFilters(nextFilters);
    };

    const handleResetReportFilters = () => {
        const queryAffected =
            reportFilters.status !== "all" ||
            reportFilters.reason !== "all" ||
            reportFilters.reporterRole !== "all" ||
            validatedReportMechanicId !== undefined ||
            validatedReportReviewId !== undefined ||
            reportFilters.fromDate !== "" ||
            reportFilters.toDate !== "" ||
            reportsPage !== 1;
        if (queryAffected) {
            setReportsLoading(true);
        }
        setReportFilters(DEFAULT_REPORT_FILTERS);
        setReportsPage(1);
    };

    return (
        <div className="min-h-full bg-background text-foreground space-y-6">
            {/* Page Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Reviews &amp; Moderation
                    </h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        Audit customer reviews, investigate reported feedback, and maintain
                        marketplace trust with full moderation history.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={statsLoading || reviewsLoading || reportsLoading}
                    onClick={triggerRefreshAll}
                >
                    <RefreshCw
                        className={`h-3.5 w-3.5 mr-1.5 ${
                            statsLoading || reviewsLoading || reportsLoading
                                ? "animate-spin"
                                : ""
                        }`}
                    />
                    Refresh Data
                </Button>
            </div>

            {statsError && (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
                >
                    <span className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        {statsError}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={triggerRefreshAll}
                    >
                        Retry
                    </Button>
                </div>
            )}

            <AdminReviewStatsCards stats={stats} loading={statsLoading} />

            {/* Section Tabs */}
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
                    <Star className="h-3.5 w-3.5" />
                    All Reviews ({stats?.totalReviews ?? 0})
                </button>

                <button
                    type="button"
                    onClick={() => {
                        if (activeTab !== "reports") {
                            setReportsLoading(true);
                            setActiveTab("reports");
                        }
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        activeTab === "reports"
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                >
                    <Flag className="h-3.5 w-3.5" />
                    Review Reports ({stats?.openReports ?? 0} Open)
                </button>
            </div>

            {activeTab === "reviews" && (
                <AdminReviewsTableSection
                    filters={reviewFilters}
                    page={reviewsPage}
                    limit={reviewsLimit}
                    data={reviewsData}
                    loading={reviewsLoading}
                    error={reviewsError}
                    onFilterChange={handleReviewFilterChange}
                    onResetFilters={handleResetReviewFilters}
                    onPageChange={(nextPage) => {
                        setReviewsLoading(true);
                        setReviewsPage(nextPage);
                    }}
                    onLimitChange={(nextLimit) => {
                        setReviewsLoading(true);
                        setReviewsLimit(nextLimit);
                        setReviewsPage(1);
                    }}
                    onRetry={triggerRefreshAll}
                    onOpenDetails={(id) => setDetailsReviewId(id)}
                    onRequestAction={(action) => setPendingAction(action)}
                />
            )}

            {activeTab === "reports" && (
                <AdminReviewReportsTableSection
                    filters={reportFilters}
                    limit={reportsLimit}
                    data={reportsData}
                    loading={reportsLoading}
                    error={reportsError}
                    onFilterChange={handleReportFilterChange}
                    onResetFilters={handleResetReportFilters}
                    onPageChange={(nextPage) => {
                        setReportsLoading(true);
                        setReportsPage(nextPage);
                    }}
                    onLimitChange={(nextLimit) => {
                        setReportsLoading(true);
                        setReportsLimit(nextLimit);
                        setReportsPage(1);
                    }}
                    onRetry={triggerRefreshAll}
                    onInspectReview={(id) => setDetailsReviewId(id)}
                    onRequestAction={(action) => setPendingAction(action)}
                />
            )}

            <AdminReviewDetailsDialog
                reviewId={detailsReviewId}
                refreshToken={mutationTick}
                onClose={() => setDetailsReviewId(null)}
                onRequestAction={(action) => setPendingAction(action)}
            />

            <AdminReviewModerationModal
                action={pendingAction}
                onClose={() => setPendingAction(null)}
                onCompleted={triggerRefreshAll}
                onConflictDetected={triggerRefreshAll}
            />
        </div>
    );
}

export default function AdminReviewsPage() {
    const authIdentityKey = useAuthStore(
        (s) => `${s.user?.userId ?? ""}:${s.user?.activeRole ?? ""}`
    );

    return <AdminReviewsContent key={authIdentityKey} />;
}
