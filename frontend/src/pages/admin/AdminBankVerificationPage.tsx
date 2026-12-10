import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Eye,
    Landmark,
    Loader2,
    RefreshCw,
    Search,
    XCircle,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import {
    AdminBankActionModals,
    type AdminBankActionType,
} from "@/components/admin/bank/AdminBankActionModals";
import { AdminBankVerificationDialog } from "@/components/admin/bank/AdminBankVerificationDialog";
import { UserPagination } from "@/components/admin/user/UserPagination";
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
import { useToast } from "@/components/ui/toast/ToastProvider";
import { adminBankService } from "@/services/admin/adminBankService";
import type {
    AdminBankSubmissionDetail,
    AdminBankSubmissionListItem,
    AdminBankVerificationCounts,
} from "@/types/admin/adminBank";
import type { BankVerificationStatus } from "@/types/mechanic/mechanicBank";
import {
    BANK_STATUS_META,
    formatBankDateTime,
} from "@/utils/mechanicBankValidation";

type StatusFilterValue = BankVerificationStatus | "all";

const STATUS_TABS: Array<{ value: StatusFilterValue; label: string }> = [
    { value: "all", label: "All" },
    { value: "pending", label: "Pending" },
    { value: "changes_requested", label: "Changes Requested" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
];

const INITIAL_COUNTS: AdminBankVerificationCounts = {
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    changes_requested: 0,
};

export default function AdminBankVerificationPage() {
    const { showToast } = useToast();

    const [submissions, setSubmissions] = useState<
        AdminBankSubmissionListItem[]
    >([]);
    const [counts, setCounts] =
        useState<AdminBankVerificationCounts>(INITIAL_COUNTS);
    const [countsError, setCountsError] = useState(false);

    const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("all");
    const [searchInput, setSearchInput] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Details Dialog state
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState<string | null>(null);
    const [selectedDetail, setSelectedDetail] =
        useState<AdminBankSubmissionDetail | null>(null);

    // Action confirmation modal state
    const [activeAction, setActiveAction] = useState<AdminBankActionType>(null);
    const [actionTarget, setActionTarget] =
        useState<AdminBankSubmissionListItem | null>(null);
    const [actionLoading, setActionLoading] = useState(false);

    const fetchCounts = useCallback(async () => {
        try {
            setCountsError(false);
            const summary = await adminBankService.getVerificationCounts();
            setCounts(summary);
        } catch {
            setCountsError(true);
        }
    }, []);

    const fetchSubmissions = useCallback(
        async (
            page: number,
            limit: number,
            status: StatusFilterValue,
            search: string
        ) => {
            try {
                setLoading(true);
                setError(null);

                const data = await adminBankService.getSubmissions({
                    page,
                    limit,
                    status,
                    search,
                });

                setSubmissions(data.items);
                setCurrentPage(data.page);
                setPageSize(data.limit);
                setTotalRecords(data.total);
                setTotalPages(data.totalPages);
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                showToast(message, "error");
            } finally {
                setLoading(false);
            }
        },
        [showToast]
    );

    useEffect(() => {
        let active = true;

        adminBankService
            .getSubmissions({
                page: currentPage,
                limit: pageSize,
                status: statusFilter,
                search: appliedSearch,
            })
            .then((data) => {
                if (!active) return;
                setSubmissions(data.items);
                setCurrentPage(data.page);
                setPageSize(data.limit);
                setTotalRecords(data.total);
                setTotalPages(data.totalPages);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                const message = getApiErrorMessage(err);
                setError(message);
                showToast(message, "error");
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [currentPage, pageSize, statusFilter, appliedSearch, showToast]);

    useEffect(() => {
        let active = true;

        adminBankService
            .getVerificationCounts()
            .then((summary) => {
                if (!active) return;
                setCountsError(false);
                setCounts(summary);
            })
            .catch(() => {
                if (active) {
                    setCountsError(true);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const handleStatusFilterChange = (nextStatus: StatusFilterValue) => {
        setLoading(true);
        setStatusFilter(nextStatus);
        setCurrentPage(1);
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setAppliedSearch(searchInput.trim());
        setCurrentPage(1);
    };

    const handleClearSearch = () => {
        setLoading(true);
        setSearchInput("");
        setAppliedSearch("");
        setCurrentPage(1);
    };

    const handleOpenDetails = async (item: AdminBankSubmissionListItem) => {
        setDetailsOpen(true);
        setDetailsLoading(true);
        setDetailsError(null);
        setSelectedDetail(null);

        try {
            const detail = await adminBankService.getSubmissionDetails(item.id);
            setSelectedDetail(detail);
        } catch (err) {
            setDetailsError(getApiErrorMessage(err));
        } finally {
            setDetailsLoading(false);
        }
    };

    const refreshAfterReview = async (updatedDetail: AdminBankSubmissionDetail) => {
        setSelectedDetail(updatedDetail);
        await Promise.all([
            fetchSubmissions(
                currentPage,
                pageSize,
                statusFilter,
                appliedSearch
            ),
            fetchCounts(),
        ]);
    };

    const handleApprove = async (note?: string) => {
        if (!actionTarget) return;
        try {
            setActionLoading(true);
            const updated = await adminBankService.approveSubmission(
                actionTarget.id,
                note
            );
            showToast(
                `Approved bank submission for ${actionTarget.mechanicName}.`,
                "success"
            );
            setActiveAction(null);
            setActionTarget(null);
            setDetailsOpen(false);
            await refreshAfterReview(updated);
        } catch (err) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleReject = async (reason: string) => {
        if (!actionTarget) return;
        try {
            setActionLoading(true);
            const updated = await adminBankService.rejectSubmission(
                actionTarget.id,
                reason
            );
            showToast(
                `Rejected bank submission for ${actionTarget.mechanicName}.`,
                "success"
            );
            setActiveAction(null);
            setActionTarget(null);
            setDetailsOpen(false);
            await refreshAfterReview(updated);
        } catch (err) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleRequestCorrections = async (reason: string) => {
        if (!actionTarget) return;
        try {
            setActionLoading(true);
            const updated = await adminBankService.requestCorrections(
                actionTarget.id,
                reason
            );
            showToast(
                `Correction request sent to ${actionTarget.mechanicName}.`,
                "success"
            );
            setActiveAction(null);
            setActionTarget(null);
            setDetailsOpen(false);
            await refreshAfterReview(updated);
        } catch (err) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setActionLoading(false);
        }
    };

    const statCards = [
        {
            label: "Pending Review",
            value: countsError ? "—" : counts.pending,
            icon: Clock,
            accent: "text-amber-400 bg-amber-500/10 border-amber-500/20",
        },
        {
            label: "Changes Requested",
            value: countsError ? "—" : counts.changes_requested,
            icon: AlertTriangle,
            accent: "text-orange-400 bg-orange-500/10 border-orange-500/20",
        },
        {
            label: "Approved",
            value: countsError ? "—" : counts.approved,
            icon: CheckCircle2,
            accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        },
        {
            label: "Rejected",
            value: countsError ? "—" : counts.rejected,
            icon: XCircle,
            accent: "text-red-400 bg-destructive/10 border-destructive/20",
        },
    ];

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                        <Landmark className="h-5 w-5" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            Mechanic Bank Verifications
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Review masked mechanic payout bank accounts,
                            request corrections, or approve submissions for
                            payout readiness.
                        </p>
                    </div>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => {
                        void fetchSubmissions(
                            currentPage,
                            pageSize,
                            statusFilter,
                            appliedSearch
                        );
                        void fetchCounts();
                    }}
                >
                    <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${
                            loading ? "animate-spin" : ""
                        }`}
                    />
                    Refresh
                </Button>
            </div>

            {/* Server-Backed Summary Counts */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {statCards.map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <Card
                            key={stat.label}
                            className="border-border bg-card"
                        >
                            <CardContent className="flex items-center justify-between pt-5">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {stat.label}
                                    </p>
                                    <p className="mt-1 text-2xl font-bold text-foreground">
                                        {stat.value}
                                    </p>
                                </div>
                                <div
                                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${stat.accent}`}
                                >
                                    <Icon className="h-5 w-5" />
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Search & Status Filters */}
            <Card className="border-border bg-card">
                <CardContent className="space-y-4 pt-5">
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                        {/* Status Filter Tabs */}
                        <div className="flex flex-wrap gap-1.5">
                            {STATUS_TABS.map((tab) => {
                                const isActive = statusFilter === tab.value;
                                return (
                                    <button
                                        key={tab.value}
                                        type="button"
                                        onClick={() =>
                                            handleStatusFilterChange(tab.value)
                                        }
                                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                            isActive
                                                ? "bg-primary text-primary-foreground"
                                                : "bg-secondary text-muted-foreground hover:bg-muted hover:text-foreground"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Search Bar */}
                        <form
                            onSubmit={handleSearchSubmit}
                            className="flex w-full items-center gap-2 lg:w-96"
                        >
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={searchInput}
                                    onChange={(e) =>
                                        setSearchInput(e.target.value)
                                    }
                                    placeholder="Search mechanic, holder, bank, IFSC, or last 4..."
                                    className="pl-8 text-xs"
                                />
                            </div>
                            <Button type="submit" size="sm" variant="default">
                                Search
                            </Button>
                            {appliedSearch && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={handleClearSearch}
                                >
                                    Clear
                                </Button>
                            )}
                        </form>
                    </div>
                </CardContent>
            </Card>

            {/* Error State */}
            {error && !loading && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-red-300">
                    <span>{error}</span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                            void fetchSubmissions(
                                currentPage,
                                pageSize,
                                statusFilter,
                                appliedSearch
                            )
                        }
                    >
                        Retry
                    </Button>
                </div>
            )}

            {/* Submissions Table */}
            <Card className="border-border bg-card">
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="border-border hover:bg-transparent">
                                    <TableHead>Mechanic</TableHead>
                                    <TableHead>Account Holder</TableHead>
                                    <TableHead>Bank &amp; IFSC</TableHead>
                                    <TableHead>Masked Account</TableHead>
                                    <TableHead>Submitted</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">
                                        Action
                                    </TableHead>
                                </TableRow>
                            </TableHeader>

                            <TableBody>
                                {loading && (
                                    <TableRow className="border-border hover:bg-transparent">
                                        <TableCell
                                            colSpan={7}
                                            className="py-12 text-center text-xs text-muted-foreground"
                                        >
                                            <div className="inline-flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                                <span>
                                                    Loading bank verification
                                                    submissions...
                                                </span>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}

                                {!loading && submissions.length === 0 && (
                                    <TableRow className="border-border hover:bg-transparent">
                                        <TableCell
                                            colSpan={7}
                                            className="py-12 text-center text-xs text-muted-foreground"
                                        >
                                            No bank verification submissions
                                            found matching the current filters.
                                        </TableCell>
                                    </TableRow>
                                )}

                                {!loading &&
                                    submissions.map((item) => {
                                        const meta =
                                            BANK_STATUS_META[item.status];
                                        return (
                                            <TableRow
                                                key={item.id}
                                                className="border-border"
                                            >
                                                <TableCell>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-foreground">
                                                            {item.mechanicName}
                                                        </p>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            {item.mechanicEmail ||
                                                                item.mechanicId}
                                                        </p>
                                                    </div>
                                                </TableCell>

                                                <TableCell className="text-xs text-foreground">
                                                    {item.accountHolderName}
                                                </TableCell>

                                                <TableCell>
                                                    <p className="text-xs font-medium text-foreground">
                                                        {item.bankName}
                                                    </p>
                                                    <p className="font-mono text-[11px] text-muted-foreground">
                                                        {item.ifscCode}
                                                    </p>
                                                </TableCell>

                                                <TableCell>
                                                    <p className="font-mono text-xs font-medium text-foreground">
                                                        {
                                                            item.maskedAccountNumber
                                                        }
                                                    </p>
                                                    {item.upiId && (
                                                        <p className="text-[11px] text-muted-foreground">
                                                            UPI: {item.upiId}
                                                        </p>
                                                    )}
                                                </TableCell>

                                                <TableCell className="text-xs text-muted-foreground">
                                                    {formatBankDateTime(
                                                        item.updatedAt ??
                                                            item.createdAt
                                                    )}
                                                </TableCell>

                                                <TableCell>
                                                    <span
                                                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClassName}`}
                                                    >
                                                        {meta.label}
                                                    </span>
                                                </TableCell>

                                                <TableCell className="text-right">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            void handleOpenDetails(
                                                                item
                                                            )
                                                        }
                                                    >
                                                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                                                        View Details
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="px-4 py-2">
                        <UserPagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            totalRecords={totalRecords}
                            pageSize={pageSize}
                            itemLabel="submissions"
                            disabled={loading}
                            onPageChange={(page) => {
                                setLoading(true);
                                setCurrentPage(page);
                            }}
                            onPageSizeChange={(size) => {
                                setLoading(true);
                                setPageSize(size);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Submission Details Dialog */}
            <AdminBankVerificationDialog
                open={detailsOpen && activeAction === null}
                loading={detailsLoading}
                actionLoading={actionLoading}
                error={detailsError}
                detail={selectedDetail}
                onOpenChange={setDetailsOpen}
                onTriggerAction={(action) => {
                    if (!selectedDetail) return;
                    setActionTarget(selectedDetail);
                    setActiveAction(action);
                }}
            />

            {/* Approve / Reject / Request Corrections Modals */}
            <AdminBankActionModals
                submission={actionTarget}
                actionType={activeAction}
                loading={actionLoading}
                onCancel={() => {
                    if (!actionLoading) {
                        setActiveAction(null);
                        setActionTarget(null);
                    }
                }}
                onConfirmApprove={handleApprove}
                onConfirmReject={handleReject}
                onConfirmRequestCorrections={handleRequestCorrections}
            />
        </div>
    );
}
