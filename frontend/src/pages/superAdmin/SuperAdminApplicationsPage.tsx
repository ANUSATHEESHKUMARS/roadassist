import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
    AlertTriangle,
    CheckCircle2,
    Eye,
    History,
    Loader2,
    MoreHorizontal,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { AdminApplicationDetailsModal } from "@/components/superadmin/adminApplications/AdminApplicationDetailsModal";
import {
    AdminApplicationReviewModals,
    type ApplicationReviewActionTarget,
    type SuperAdminApplicationActionType,
} from "@/components/superadmin/adminApplications/AdminApplicationReviewModals";
import { AdminApplicationStatsGrid } from "@/components/superadmin/adminApplications/AdminApplicationStatsGrid";
import { AdminApplicationStatusBadge } from "@/components/superadmin/adminApplications/AdminApplicationStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { superAdminApplicationService } from "@/services/superadmin/superAdminApplicationService";
import type {
    AdminApplicationFilterStatus,
    AdminApplicationSortField,
    SortOrder,
    SuperAdminApplicationDetail,
    SuperAdminApplicationDocumentAccess,
    SuperAdminApplicationStats,
    SuperAdminApplicationSummary,
} from "@/types/adminApplication";
import { formatApplicationDate } from "@/utils/adminApplicationFormat";

const INITIAL_STATS: SuperAdminApplicationStats = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    withdrawn: 0,
    expired: 0,
};

const STATUS_OPTIONS: Array<{
    value: AdminApplicationFilterStatus;
    label: string;
}> = [
    { value: "all", label: "All Statuses" },
    { value: "pending", label: "Pending" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
    { value: "withdrawn", label: "Withdrawn" },
    { value: "expired", label: "Expired" },
];

export const SuperAdminApplicationsPage: React.FC = () => {
    const { showToast } = useToast();

    const [applications, setApplications] = useState<
        SuperAdminApplicationSummary[]
    >([]);
    const [stats, setStats] = useState<SuperAdminApplicationStats>(INITIAL_STATS);
    const [statsLoading, setStatsLoading] = useState(true);

    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [statusFilter, setStatusFilter] =
        useState<AdminApplicationFilterStatus>("all");
    const [sortBy, setSortBy] = useState<AdminApplicationSortField>("createdAt");
    const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const listRequestSeqRef = useRef(0);

    // Details & History modal state (cleared cleanly on unmount)
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState<string | null>(null);
    const [selectedDetail, setSelectedDetail] =
        useState<SuperAdminApplicationDetail | null>(null);

    const [history, setHistory] = useState<SuperAdminApplicationSummary[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);

    const [documentAccessLoading, setDocumentAccessLoading] = useState(false);
    const [documentAccess, setDocumentAccess] =
        useState<SuperAdminApplicationDocumentAccess | null>(null);
    const [documentAccessError, setDocumentAccessError] = useState<
        string | null
    >(null);
    const [verifyLoading, setVerifyLoading] = useState(false);
    const [rescanLoading, setRescanLoading] = useState(false);

    // Approve / Reject modal state
    const [actionType, setActionType] =
        useState<SuperAdminApplicationActionType>(null);
    const [actionTarget, setActionTarget] =
        useState<ApplicationReviewActionTarget | null>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [actionBackendError, setActionBackendError] = useState<string | null>(
        null
    );

    // Debounce search input without duplicate utilities
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
            setCurrentPage(1);
        }, 350);

        return () => {
            window.clearTimeout(timer);
        };
    }, [searchInput]);

    // Clear sensitive review state when leaving the view
    useEffect(() => {
        return () => {
            setSelectedDetail(null);
            setHistory([]);
            setActionTarget(null);
            setDocumentAccess(null);
            setDocumentAccessError(null);
        };
    }, []);

    const fetchStats = useCallback(async () => {
        try {
            setStatsLoading(true);
            const data =
                await superAdminApplicationService.getApplicationStats();
            setStats(data);
        } catch {
            // Keep existing stats if transient failure occurs; list shows main error banner
        } finally {
            setStatsLoading(false);
        }
    }, []);

    const fetchApplications = useCallback(async () => {
        const seq = ++listRequestSeqRef.current;
        try {
            setLoading(true);
            setError(null);

            const data = await superAdminApplicationService.getApplications({
                page: currentPage,
                limit: pageSize,
                search: debouncedSearch,
                status: statusFilter,
                sortBy,
                sortOrder,
            });

            if (seq !== listRequestSeqRef.current) {
                return;
            }

            setApplications(data.applications);
            setCurrentPage(data.pagination.page);
            setPageSize(data.pagination.limit);
            setTotalRecords(data.pagination.total);
            setTotalPages(Math.max(1, data.pagination.totalPages));
        } catch (err) {
            if (seq !== listRequestSeqRef.current) {
                return;
            }
            const message = getApiErrorMessage(err);
            setError(message);
        } finally {
            if (seq === listRequestSeqRef.current) {
                setLoading(false);
            }
        }
    }, [currentPage, pageSize, debouncedSearch, statusFilter, sortBy, sortOrder]);

    useEffect(() => {
        let active = true;
        superAdminApplicationService
            .getApplicationStats()
            .then((data) => {
                if (active) setStats(data);
            })
            .catch(() => {
                // Keep existing stats if transient failure occurs
            })
            .finally(() => {
                if (active) setStatsLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        const seq = ++listRequestSeqRef.current;

        superAdminApplicationService
            .getApplications({
                page: currentPage,
                limit: pageSize,
                search: debouncedSearch,
                status: statusFilter,
                sortBy,
                sortOrder,
            })
            .then((data) => {
                if (!active || seq !== listRequestSeqRef.current) return;
                setApplications(data.applications);
                setCurrentPage(data.pagination.page);
                setPageSize(data.pagination.limit);
                setTotalRecords(data.pagination.total);
                setTotalPages(Math.max(1, data.pagination.totalPages));
                setError(null);
            })
            .catch((err) => {
                if (!active || seq !== listRequestSeqRef.current) return;
                setError(getApiErrorMessage(err));
            })
            .finally(() => {
                if (active && seq === listRequestSeqRef.current) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [currentPage, pageSize, debouncedSearch, statusFilter, sortBy, sortOrder]);

    const openDetailsModal = async (applicationId: string) => {
        setDetailsOpen(true);
        setDetailsLoading(true);
        setDetailsError(null);
        setSelectedDetail(null);
        setHistory([]);
        setHistoryLoading(true);
        setHistoryError(null);
        setDocumentAccess(null);
        setDocumentAccessError(null);

        const [detailRes, historyRes] = await Promise.allSettled([
            superAdminApplicationService.getApplicationDetails(applicationId),
            superAdminApplicationService.getApplicationHistory(
                applicationId,
                1,
                20
            ),
        ]);

        if (detailRes.status === "fulfilled") {
            setSelectedDetail(detailRes.value);
        } else {
            setDetailsError(getApiErrorMessage(detailRes.reason));
        }
        setDetailsLoading(false);

        if (historyRes.status === "fulfilled") {
            setHistory(historyRes.value.applications);
        } else {
            setHistoryError(getApiErrorMessage(historyRes.reason));
        }
        setHistoryLoading(false);
    };

    const refreshApplicationDetailOnly = useCallback(
        async (applicationId: string) => {
            try {
                const detail =
                    await superAdminApplicationService.getApplicationDetails(
                        applicationId
                    );
                setSelectedDetail((current) =>
                    current?.application.id === applicationId ? detail : current
                );
            } catch {
                // Non-fatal background refresh; existing UI state remains visible
            }
        },
        []
    );

    const handleClearDocumentAccess = useCallback(() => {
        setDocumentAccess(null);
    }, []);

    const handleRequestDocumentAccess = async (applicationId: string) => {
        try {
            setDocumentAccessLoading(true);
            setDocumentAccessError(null);
            const result =
                await superAdminApplicationService.getDocumentAccess(
                    applicationId
                );
            setDocumentAccess(result);
            if (result.available && result.accessUrl) {
                showToast(
                    "Short-lived document download link generated",
                    "success"
                );
            }
            await refreshApplicationDetailOnly(applicationId);
        } catch (err) {
            const msg = getApiErrorMessage(err);
            setDocumentAccess(null);
            setDocumentAccessError(msg);
            showToast(msg, "error");
            await refreshApplicationDetailOnly(applicationId);
        } finally {
            setDocumentAccessLoading(false);
        }
    };

    const handleConfirmManualIdentity = async (applicationId: string) => {
        try {
            setVerifyLoading(true);
            await superAdminApplicationService.verifyIdentityDocument(
                applicationId
            );
            showToast(
                "Identity proof marked manually verified. You may now approve the application.",
                "success"
            );
            await Promise.all([
                refreshApplicationDetailOnly(applicationId),
                fetchApplications(),
                fetchStats(),
            ]);
        } catch (err) {
            const msg = getApiErrorMessage(err);
            showToast(msg, "error");
            await refreshApplicationDetailOnly(applicationId);
        } finally {
            setVerifyLoading(false);
        }
    };

    const handleRequestRescan = async (applicationId: string) => {
        try {
            setRescanLoading(true);
            setDocumentAccess(null);
            setDocumentAccessError(null);
            const result =
                await superAdminApplicationService.rescanIdentityDocument(
                    applicationId
                );
            showToast(
                result.message ||
                    "Document resubmitted for GuardDuty security scan",
                "success"
            );
            await refreshApplicationDetailOnly(applicationId);
        } catch (err) {
            const msg = getApiErrorMessage(err);
            showToast(msg, "error");
            await refreshApplicationDetailOnly(applicationId);
        } finally {
            setRescanLoading(false);
        }
    };

    const openActionFromSummary = async (
        summary: SuperAdminApplicationSummary,
        type: Exclude<SuperAdminApplicationActionType, null>
    ) => {
        setActionBackendError(null);
        setActionType(type);
        setActionTarget({
            id: summary.id,
            fullName: summary.fullName,
            email: summary.email,
            canApproveApplication: false,
            securityNotice:
                type === "approve"
                    ? "Verifying identity document security policy..."
                    : undefined,
        });

        if (type === "approve") {
            try {
                const detail =
                    await superAdminApplicationService.getApplicationDetails(
                        summary.id
                    );
                setActionTarget({
                    id: detail.application.id,
                    fullName: detail.application.fullName,
                    email: detail.application.email,
                    canApproveApplication:
                        detail.identityDocument.documentReviewAvailable &&
                        detail.identityDocument.canApproveApplication,
                    securityNotice: detail.identityDocument.securityNotice,
                });
            } catch (err) {
                setActionBackendError(getApiErrorMessage(err));
            }
        }
    };

    const openActionFromDetail = (
        detail: SuperAdminApplicationDetail,
        type: Exclude<SuperAdminApplicationActionType, null>
    ) => {
        setActionBackendError(null);
        setActionType(type);
        setActionTarget({
            id: detail.application.id,
            fullName: detail.application.fullName,
            email: detail.application.email,
            canApproveApplication:
                detail.identityDocument.documentReviewAvailable &&
                detail.identityDocument.canApproveApplication,
            securityNotice: detail.identityDocument.securityNotice,
        });
    };

    const handleCloseActionModal = () => {
        if (actionLoading) return;
        setActionType(null);
        setActionTarget(null);
        setActionBackendError(null);
    };

    const handleReviewFailure = async (err: unknown) => {
        const message = getApiErrorMessage(err);
        setActionBackendError(message);
        showToast(message, "error");

        if (axios.isAxiosError(err) && err.response?.status === 409) {
            // Concurrent status change — refresh stale application list & statistics immediately
            await Promise.all([fetchApplications(), fetchStats()]);
            if (detailsOpen && actionTarget?.id) {
                await openDetailsModal(actionTarget.id);
            }
        }
    };

    const handleConfirmApprove = async () => {
        if (!actionTarget) return;
        try {
            setActionLoading(true);
            setActionBackendError(null);
            await superAdminApplicationService.approveApplication(
                actionTarget.id
            );
            showToast(
                "Application approved with 30-day subscription purchase validity",
                "success"
            );
            setActionType(null);
            setActionTarget(null);
            await Promise.all([fetchApplications(), fetchStats()]);
            if (detailsOpen && selectedDetail?.application.id === actionTarget.id) {
                await openDetailsModal(actionTarget.id);
            }
        } catch (err) {
            await handleReviewFailure(err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleConfirmReject = async (reason: string) => {
        if (!actionTarget) return;
        try {
            setActionLoading(true);
            setActionBackendError(null);
            await superAdminApplicationService.rejectApplication(
                actionTarget.id,
                reason
            );
            showToast("Application rejected successfully", "success");
            setActionType(null);
            setActionTarget(null);
            await Promise.all([fetchApplications(), fetchStats()]);
            if (detailsOpen && selectedDetail?.application.id === actionTarget.id) {
                await openDetailsModal(actionTarget.id);
            }
        } catch (err) {
            await handleReviewFailure(err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setStatusFilter("all");
        setSortBy("createdAt");
        setSortOrder("desc");
        setCurrentPage(1);
    };

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl flex items-center gap-2.5">
                        <ShieldCheck
                            className="h-6 w-6 text-primary shrink-0"
                            aria-hidden="true"
                        />
                        <span>Admin Applications</span>
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Review and manage applications for RoadAssist Admin access.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        void Promise.all([fetchApplications(), fetchStats()]);
                    }}
                    disabled={loading}
                    className="gap-1.5 border-border bg-card hover:bg-muted text-xs self-start sm:self-auto cursor-pointer"
                >
                    <RefreshCw
                        className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                        aria-hidden="true"
                    />
                    <span>Refresh</span>
                </Button>
            </div>

            {/* Statistics */}
            <AdminApplicationStatsGrid stats={stats} loading={statsLoading} />

            {/* Search, Filter & Sort Controls */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-card border border-border/80 rounded-xl p-3">
                <div className="relative flex-1">
                    <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none"
                        aria-hidden="true"
                    />
                    <Input
                        type="text"
                        value={searchInput}
                        placeholder="Search by applicant name, email, or phone number..."
                        aria-label="Search applications by name, email, or phone"
                        onChange={(e) => setSearchInput(e.target.value)}
                        className="pl-9 h-9 bg-input border-border text-xs text-foreground placeholder:text-muted-foreground rounded-lg focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary w-full"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label="Filter by application status"
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(
                                e.target.value as AdminApplicationFilterStatus
                            );
                            setCurrentPage(1);
                        }}
                        className="h-9 px-2.5 rounded-lg border border-border bg-input text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                        {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Sort applications by field"
                        value={sortBy}
                        onChange={(e) => {
                            setSortBy(
                                e.target.value as AdminApplicationSortField
                            );
                            setCurrentPage(1);
                        }}
                        className="h-9 px-2.5 rounded-lg border border-border bg-input text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                        <option value="createdAt">Sort: Submitted Date</option>
                        <option value="reviewedAt">Sort: Reviewed Date</option>
                        <option value="status">Sort: Status</option>
                        <option value="fullName">Sort: Applicant Name</option>
                    </select>

                    <select
                        aria-label="Sort direction"
                        value={sortOrder}
                        onChange={(e) => {
                            setSortOrder(e.target.value as SortOrder);
                            setCurrentPage(1);
                        }}
                        className="h-9 px-2.5 rounded-lg border border-border bg-input text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                        <option value="desc">Newest First</option>
                        <option value="asc">Oldest First</option>
                    </select>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleResetFilters}
                        title="Reset Filters"
                        aria-label="Reset search and filters"
                        className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg shrink-0 cursor-pointer"
                    >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                </div>
            </div>

            {/* Applications Table */}
            <Card className="border-border bg-card overflow-hidden">
                <CardContent className="p-0">
                    {error && (
                        <div className="m-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive">
                            <div className="flex items-center gap-2">
                                <AlertTriangle
                                    className="h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                />
                                <span>{error}</span>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void fetchApplications()}
                                className="h-7 border-destructive/30 text-xs cursor-pointer"
                            >
                                Retry
                            </Button>
                        </div>
                    )}

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-muted/40">
                                <TableRow className="border-border hover:bg-transparent">
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Applicant
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Email
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Phone
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Occupation
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Submitted
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Status
                                    </TableHead>
                                    <TableHead className="text-xs font-semibold text-muted-foreground">
                                        Reviewed
                                    </TableHead>
                                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow className="border-border">
                                        <TableCell
                                            colSpan={8}
                                            className="py-12 text-center text-xs text-muted-foreground"
                                        >
                                            <div className="inline-flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                                <span>
                                                    Loading Admin applications...
                                                </span>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : applications.length === 0 ? (
                                    <TableRow className="border-border">
                                        <TableCell
                                            colSpan={8}
                                            className="py-12 text-center text-xs text-muted-foreground"
                                        >
                                            No Admin applications match the current filters.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    applications.map((app) => {
                                        const isPending =
                                            app.status === "pending";
                                        return (
                                            <TableRow
                                                key={app.id}
                                                className="border-border hover:bg-muted/30"
                                            >
                                                <TableCell className="font-medium text-foreground text-xs">
                                                    {app.fullName}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">
                                                    {app.email}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                    {app.phoneNumber}
                                                </TableCell>
                                                <TableCell className="text-xs text-foreground">
                                                    {app.occupation}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                    {formatApplicationDate(
                                                        app.submittedAt
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <AdminApplicationStatusBadge
                                                        status={app.status}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                    {formatApplicationDate(
                                                        app.reviewedAt
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger
                                                            aria-label={`Actions for ${app.fullName}`}
                                                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                                        >
                                                            <MoreHorizontal
                                                                className="h-4 w-4"
                                                                aria-hidden="true"
                                                            />
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="end"
                                                            className="w-48 bg-card border-border text-foreground"
                                                        >
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    void openDetailsModal(
                                                                        app.id
                                                                    )
                                                                }
                                                                className="gap-2 text-xs cursor-pointer"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                                <span>
                                                                    View Details
                                                                </span>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() =>
                                                                    void openDetailsModal(
                                                                        app.id
                                                                    )
                                                                }
                                                                className="gap-2 text-xs cursor-pointer"
                                                            >
                                                                <History className="h-3.5 w-3.5" />
                                                                <span>
                                                                    View History
                                                                </span>
                                                            </DropdownMenuItem>

                                                            {isPending && (
                                                                <>
                                                                    <DropdownMenuSeparator className="bg-border" />
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            void openActionFromSummary(
                                                                                app,
                                                                                "approve"
                                                                            )
                                                                        }
                                                                        className="gap-2 text-xs text-emerald-400 focus:text-emerald-300 cursor-pointer"
                                                                    >
                                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            Approve
                                                                        </span>
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            void openActionFromSummary(
                                                                                app,
                                                                                "reject"
                                                                            )
                                                                        }
                                                                        className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
                                                                    >
                                                                        <XCircle className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            Reject
                                                                        </span>
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="px-4 py-2">
                        <UserPagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            totalRecords={totalRecords}
                            pageSize={pageSize}
                            onPageChange={(page) => setCurrentPage(page)}
                            onPageSizeChange={(size) => {
                                setPageSize(size);
                                setCurrentPage(1);
                            }}
                            itemLabel="applications"
                            disabled={loading}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Details & History Dialog */}
            <AdminApplicationDetailsModal
                open={detailsOpen}
                loading={detailsLoading}
                error={detailsError}
                detail={selectedDetail}
                history={history}
                historyLoading={historyLoading}
                historyError={historyError}
                documentAccessLoading={documentAccessLoading}
                documentAccess={documentAccess}
                documentAccessError={documentAccessError}
                verifyLoading={verifyLoading}
                rescanLoading={rescanLoading}
                onClose={() => {
                    setDetailsOpen(false);
                    setSelectedDetail(null);
                    setHistory([]);
                    setDocumentAccess(null);
                    setDocumentAccessError(null);
                }}
                onRefreshDetails={(id) => void refreshApplicationDetailOnly(id)}
                onRequestDocumentAccess={(id) =>
                    void handleRequestDocumentAccess(id)
                }
                onClearDocumentAccess={handleClearDocumentAccess}
                onConfirmManualIdentity={(id) =>
                    void handleConfirmManualIdentity(id)
                }
                onRequestRescan={(id) => void handleRequestRescan(id)}
                onRequestApprove={(detail) =>
                    openActionFromDetail(detail, "approve")
                }
                onRequestReject={(detail) =>
                    openActionFromDetail(detail, "reject")
                }
            />

            {/* Confirmation Modals */}
            <AdminApplicationReviewModals
                target={actionTarget}
                actionType={actionType}
                loading={actionLoading}
                backendError={actionBackendError}
                onCancel={handleCloseActionModal}
                onConfirmApprove={handleConfirmApprove}
                onConfirmReject={handleConfirmReject}
            />
        </div>
    );
};

export default SuperAdminApplicationsPage;
