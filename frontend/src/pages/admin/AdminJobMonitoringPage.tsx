import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
    Eye,
    RefreshCw,
    RotateCcw,
    Search,
    Wifi,
    WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { AdminJobStatsCards } from "@/components/admin/jobs/AdminJobStatsCards";
import {
    AdminAttentionBadge,
    AdminJobPaymentBadge,
    AdminJobStatusBadge,
    AdminJobTypeBadge,
} from "@/components/admin/jobs/AdminJobStatusBadge";
import { adminJobService } from "@/services/admin/adminJobService";
import { socket } from "@/services/socket/socket";
import type {
    AdminJobOverviewStats,
    AdminJobQuery,
    AdminJobSortOption,
    AdminJobSummary,
    AdminJobTypeFilter,
} from "@/types/admin/adminJob";
import {
    formatIndiaBookingDate,
    formatIndiaBookingDateTime,
    SHORT_SLOT_LABELS,
} from "@/utils/scheduledBookingFormat";

const EMERGENCY_STATUS_OPTIONS = [
    { value: "pending", label: "Pending" },
    { value: "searching", label: "Searching" },
    { value: "assigned", label: "Assigned" },
    { value: "on_the_way", label: "On The Way" },
    { value: "arrived", label: "Arrived" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
];

const SCHEDULED_STATUS_OPTIONS = [
    { value: "pending", label: "Pending" },
    { value: "pending_payment", label: "Pending Payment" },
    { value: "accepted", label: "Accepted" },
    { value: "confirmed", label: "Confirmed" },
    { value: "in_progress", label: "In Progress" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
    { value: "rejected", label: "Rejected" },
    { value: "expired", label: "Expired" },
];

const ALL_STATUS_OPTIONS = [
    { value: "pending", label: "Pending" },
    { value: "searching", label: "Searching (SOS)" },
    { value: "assigned", label: "Assigned (SOS)" },
    { value: "on_the_way", label: "On The Way (SOS)" },
    { value: "arrived", label: "Arrived (SOS)" },
    { value: "confirmed", label: "Confirmed (Scheduled)" },
    { value: "in_progress", label: "In Progress (Scheduled)" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
    { value: "expired", label: "Expired (Scheduled)" },
];

const PAYMENT_STATUS_OPTIONS = [
    { value: "all", label: "All Payments" },
    { value: "unpaid", label: "Unpaid" },
    { value: "pending", label: "Pending" },
    { value: "processing", label: "Processing" },
    { value: "paid", label: "Paid" },
    { value: "failed", label: "Failed" },
    { value: "refunded", label: "Refunded" },
];

export const AdminJobMonitoringPage: React.FC = () => {
    const [jobType, setJobType] = useState<AdminJobTypeFilter>("all");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [paymentStatus, setPaymentStatus] = useState<string>("all");
    const [sort, setSort] = useState<AdminJobSortOption>("newest");
    const [fromDate, setFromDate] = useState<string>("");
    const [toDate, setToDate] = useState<string>("");
    const [searchInput, setSearchInput] = useState<string>("");
    const [debouncedSearch, setDebouncedSearch] = useState<string>("");
    const [page, setPage] = useState<number>(1);
    const [limit, setLimit] = useState<number>(10);

    const [stats, setStats] = useState<AdminJobOverviewStats | null>(null);
    const [statsLoading, setStatsLoading] = useState<boolean>(true);
    const [jobs, setJobs] = useState<AdminJobSummary[]>([]);
    const [total, setTotal] = useState<number>(0);
    const [totalPages, setTotalPages] = useState<number>(1);
    const [listLoading, setListLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [socketConnected, setSocketConnected] = useState<boolean>(
        socket.connected
    );

    const requestSeqRef = useRef<number>(0);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
            setPage(1);
        }, 350);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    const currentQuery: AdminJobQuery = useMemo(
        () => ({
            jobType,
            status: statusFilter,
            paymentStatus,
            sort,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            search: debouncedSearch || undefined,
            page,
            limit,
        }),
        [
            jobType,
            statusFilter,
            paymentStatus,
            sort,
            fromDate,
            toDate,
            debouncedSearch,
            page,
            limit,
        ]
    );

    const loadMonitoringData = useCallback(async (query: AdminJobQuery) => {
        const seq = ++requestSeqRef.current;
        try {
            const [statsData, listData] = await Promise.all([
                adminJobService.getStats(),
                adminJobService.listJobs(query),
            ]);
            if (seq !== requestSeqRef.current) return;
            setStats(statsData);
            setJobs(listData.items);
            setTotal(listData.total);
            setTotalPages(listData.totalPages);
            setError(null);
        } catch (err: unknown) {
            if (seq !== requestSeqRef.current) return;
            const message =
                (err as { response?: { data?: { message?: string } } })
                    ?.response?.data?.message ??
                (err instanceof Error
                    ? err.message
                    : "Failed to load job monitoring data");
            setError(message);
        } finally {
            if (seq === requestSeqRef.current) {
                setStatsLoading(false);
                setListLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([
            adminJobService.getStats(),
            adminJobService.listJobs(currentQuery),
        ])
            .then(([statsData, listData]) => {
                if (!active) return;
                setStats(statsData);
                setJobs(listData.items);
                setTotal(listData.total);
                setTotalPages(listData.totalPages);
                setError(null);
            })
            .catch((err: unknown) => {
                if (!active) return;
                const message =
                    (err as { response?: { data?: { message?: string } } })
                        ?.response?.data?.message ??
                    (err instanceof Error
                        ? err.message
                        : "Failed to load job monitoring data");
                setError(message);
            })
            .finally(() => {
                if (!active) return;
                setStatsLoading(false);
                setListLoading(false);
            });

        return () => {
            active = false;
        };
    }, [currentQuery]);

    useEffect(() => {
        if (!socket.connected) {
            socket.connect();
        }

        let debounceTimer: number | null = null;

        const handleConnect = () => setSocketConnected(true);
        const handleDisconnect = () => setSocketConnected(false);
        const handleAdminJobUpdated = () => {
            if (debounceTimer !== null) {
                window.clearTimeout(debounceTimer);
            }
            debounceTimer = window.setTimeout(() => {
                void loadMonitoringData(currentQuery);
            }, 350);
        };

        socket.on("connect", handleConnect);
        socket.on("disconnect", handleDisconnect);
        socket.on("admin_job_updated", handleAdminJobUpdated);

        return () => {
            if (debounceTimer !== null) {
                window.clearTimeout(debounceTimer);
            }
            socket.off("connect", handleConnect);
            socket.off("disconnect", handleDisconnect);
            socket.off("admin_job_updated", handleAdminJobUpdated);
        };
    }, [currentQuery, loadMonitoringData]);

    const statusOptions = useMemo(() => {
        if (jobType === "emergency") return EMERGENCY_STATUS_OPTIONS;
        if (jobType === "scheduled") return SCHEDULED_STATUS_OPTIONS;
        return ALL_STATUS_OPTIONS;
    }, [jobType]);

    const handleTabChange = (nextType: AdminJobTypeFilter) => {
        setListLoading(true);
        setJobType(nextType);
        setStatusFilter("all");
        setPage(1);
    };

    const handleRefresh = () => {
        setListLoading(true);
        setStatsLoading(true);
        void loadMonitoringData(currentQuery);
    };

    const handleResetFilters = () => {
        setListLoading(true);
        setJobType("all");
        setStatusFilter("all");
        setPaymentStatus("all");
        setSort("newest");
        setFromDate("");
        setToDate("");
        setSearchInput("");
        setDebouncedSearch("");
        setPage(1);
    };

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Job Monitoring
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Real-time read-only visibility across Emergency SOS requests and Scheduled Service bookings.
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                            socketConnected
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                                : "border-border bg-muted text-muted-foreground"
                        }`}
                    >
                        {socketConnected ? (
                            <Wifi className="size-3.5" />
                        ) : (
                            <WifiOff className="size-3.5" />
                        )}
                        {socketConnected ? "Live Connected" : "Polling / Reconnecting"}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={listLoading && statsLoading}
                        className="gap-1.5"
                    >
                        <RefreshCw
                            className={`size-3.5 ${listLoading ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* Overview KPI Cards */}
            <AdminJobStatsCards stats={stats} loading={statsLoading} />

            {/* Tabs & Filters Card */}
            <Card className="border-border bg-card">
                <CardHeader className="space-y-4 border-b border-border/60 pb-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        {/* Job Type Tabs */}
                        <div className="inline-flex rounded-lg border border-border bg-background p-1">
                            {(
                                [
                                    { key: "all", label: "All Jobs" },
                                    { key: "emergency", label: "Emergency SOS" },
                                    { key: "scheduled", label: "Scheduled Bookings" },
                                ] as const
                            ).map((tab) => {
                                const active = jobType === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => handleTabChange(tab.key)}
                                        className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                                            active
                                                ? "bg-primary text-primary-foreground shadow-xs"
                                                : "text-muted-foreground hover:text-foreground"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Search Bar */}
                        <div className="relative w-full lg:w-80">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search ref, customer, mechanic, vehicle, issue..."
                                className="pl-9 text-xs"
                            />
                        </div>
                    </div>

                    {/* Filter Row */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                        <select
                            aria-label="Filter by status"
                            value={statusFilter}
                            onChange={(e) => {
                                setListLoading(true);
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground outline-none focus:border-ring"
                        >
                            <option value="all">All Statuses</option>
                            {statusOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter by payment status"
                            value={paymentStatus}
                            onChange={(e) => {
                                setListLoading(true);
                                setPaymentStatus(e.target.value);
                                setPage(1);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground outline-none focus:border-ring"
                        >
                            {PAYMENT_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Sort jobs"
                            value={sort}
                            onChange={(e) => {
                                setListLoading(true);
                                setSort(e.target.value as AdminJobSortOption);
                                setPage(1);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground outline-none focus:border-ring"
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="scheduled">Scheduled Date</option>
                        </select>

                        <Input
                            type="date"
                            aria-label="From date"
                            value={fromDate}
                            onChange={(e) => {
                                setListLoading(true);
                                setFromDate(e.target.value);
                                setPage(1);
                            }}
                            className="h-9 text-xs"
                        />

                        <Input
                            type="date"
                            aria-label="To date"
                            value={toDate}
                            onChange={(e) => {
                                setListLoading(true);
                                setToDate(e.target.value);
                                setPage(1);
                            }}
                            className="h-9 text-xs"
                        />

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleResetFilters}
                            className="h-9 gap-1.5 text-xs"
                        >
                            <RotateCcw className="size-3.5" />
                            Reset
                        </Button>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    {error ? (
                        <div className="p-6 text-center text-sm text-destructive">
                            {error}
                        </div>
                    ) : listLoading ? (
                        <div className="space-y-3 p-6">
                            {Array.from({ length: 5 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="h-14 animate-pulse rounded-lg bg-muted/60"
                                />
                            ))}
                        </div>
                    ) : jobs.length === 0 ? (
                        <div className="p-10 text-center">
                            <CardTitle className="text-base font-medium text-foreground">
                                No matching jobs found
                            </CardTitle>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Try adjusting your filters, date range, or search keyword.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-border/60 bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Job Ref &amp; Type</th>
                                        <th className="px-4 py-3">Service / Issue</th>
                                        <th className="px-4 py-3">Customer &amp; Vehicle</th>
                                        <th className="px-4 py-3">Mechanic</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Payment</th>
                                        <th className="px-4 py-3">Timing</th>
                                        <th className="px-4 py-3 text-right">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {jobs.map((job) => (
                                        <tr
                                            key={`${job.jobType}-${job.jobId}`}
                                            className="transition-colors hover:bg-muted/20"
                                        >
                                            <td className="px-4 py-3 align-top">
                                                <div className="flex flex-col gap-1.5">
                                                    <span className="font-mono font-semibold text-foreground">
                                                        {job.jobReference}
                                                    </span>
                                                    <AdminJobTypeBadge
                                                        jobType={job.jobType}
                                                    />
                                                </div>
                                            </td>

                                            <td className="max-w-60 px-4 py-3 align-top">
                                                <p className="font-medium text-foreground">
                                                    {job.serviceTitle}
                                                </p>
                                                {job.subWorkflowStage && (
                                                    <p className="mt-0.5 text-[11px] capitalize text-muted-foreground">
                                                        Stage:{" "}
                                                        {job.subWorkflowStage.replace(
                                                            /_/g,
                                                            " "
                                                        )}
                                                    </p>
                                                )}
                                                {job.locationLabel && (
                                                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                                        {job.locationLabel}
                                                    </p>
                                                )}
                                            </td>

                                            <td className="px-4 py-3 align-top">
                                                <p className="font-medium text-foreground">
                                                    {job.customerSummary?.fullName ??
                                                        "Unknown Customer"}
                                                </p>
                                                {job.vehicleSummary ? (
                                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                        {job.vehicleSummary.brand}{" "}
                                                        {job.vehicleSummary.model} •{" "}
                                                        <span className="font-mono">
                                                            {
                                                                job.vehicleSummary
                                                                    .registrationNumber
                                                            }
                                                        </span>
                                                    </p>
                                                ) : (
                                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                        Vehicle unavailable
                                                    </p>
                                                )}
                                            </td>

                                            <td className="px-4 py-3 align-top">
                                                <div className="flex flex-col items-start gap-1">
                                                    {job.mechanicSummary ? (
                                                        <span className="font-medium text-foreground">
                                                            {
                                                                job.mechanicSummary
                                                                    .fullName
                                                            }
                                                        </span>
                                                    ) : (
                                                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400">
                                                            Unassigned
                                                        </span>
                                                    )}
                                                    {job.needsAttention && (
                                                        <AdminAttentionBadge
                                                            reason={
                                                                job.needsAttentionReason
                                                            }
                                                        />
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 align-top">
                                                <AdminJobStatusBadge
                                                    jobType={job.jobType}
                                                    status={job.status}
                                                />
                                            </td>

                                            <td className="px-4 py-3 align-top">
                                                <div className="flex flex-col items-start gap-1">
                                                    <AdminJobPaymentBadge
                                                        paymentStatus={
                                                            job.paymentStatus
                                                        }
                                                    />
                                                    {job.amount !== undefined && (
                                                        <span className="font-mono text-[11px] font-semibold text-foreground">
                                                            ₹{job.amount}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 align-top text-[11px] text-muted-foreground">
                                                <p>
                                                    Created:{" "}
                                                    {formatIndiaBookingDateTime(
                                                        job.createdAt
                                                    )}
                                                </p>
                                                {job.scheduledDate && (
                                                    <p className="mt-0.5 text-foreground/90">
                                                        Slot:{" "}
                                                        {formatIndiaBookingDate(
                                                            job.scheduledDate
                                                        )}
                                                        {job.slot
                                                            ? ` (${SHORT_SLOT_LABELS[job.slot]})`
                                                            : ""}
                                                    </p>
                                                )}
                                            </td>

                                            <td className="px-4 py-3 text-right align-top">
                                                <Link
                                                    to={`/admin/jobs/${job.jobType}/${job.jobId}`}
                                                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                                                >
                                                    <Eye className="size-3.5" />
                                                    View Details
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* Pagination Footer */}
                    {total > 0 && (
                        <div className="px-4 pb-2">
                            <UserPagination
                                currentPage={page}
                                totalPages={totalPages}
                                totalRecords={total}
                                pageSize={limit}
                                itemLabel="jobs"
                                disabled={listLoading}
                                onPageChange={(nextPage) => {
                                    setListLoading(true);
                                    setPage(nextPage);
                                }}
                                onPageSizeChange={(nextLimit) => {
                                    setListLoading(true);
                                    setLimit(nextLimit);
                                    setPage(1);
                                }}
                            />
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default AdminJobMonitoringPage;
