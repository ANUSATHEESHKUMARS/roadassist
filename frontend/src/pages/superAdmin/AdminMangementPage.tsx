import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Ban,
    CheckCircle2,
    Eye,
    MoreHorizontal,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldAlert,
    ShieldCheck,
    UserCheck,
    Users,
    UserX,
    Wallet,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { StatusBadge } from "@/components/common/StatusBadge";
import { AdminSubscriptionDetailsModal } from "@/components/superadmin/subscriptions/AdminSubscriptionDetailsModal";
import {
    AdminSuspensionActionModal,
    type AdminSuspensionModalMode,
} from "@/components/superadmin/subscriptions/AdminSuspensionActionModal";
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
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { cn } from "@/lib/utils";
import { getAdmins } from "@/services/superadmin/superAdmin";
import { superAdminSubscriptionService } from "@/services/superadmin/superAdminSubscriptionService";
import type { AdminStats, SuperAdminAccount } from "@/types/admin/user";
import type {
    AdminSubscriptionFilterStatus,
    SuperAdminAdminListItem,
    SuperAdminAdminSubscriptionStats,
    SuperAdminSubscriptionPlan,
} from "@/types/superAdminSubscription";
import {
    formatApplicationDate,
    formatPaiseToInr,
    formatRemainingDaysLabel,
} from "@/utils/adminApplicationFormat";

const ADMIN_FILTER_OPTIONS: Array<{
    value: AdminSubscriptionFilterStatus;
    label: string;
}> = [
    { value: "all", label: "All Admins" },
    { value: "active_paid", label: "Active Paid" },
    { value: "expired_paid", label: "Expired Paid" },
    { value: "grandfathered", label: "Grandfathered" },
    { value: "suspended", label: "Admin Suspended" },
    { value: "blocked", label: "Account Blocked" },
    { value: "missing_subscription", label: "Missing Subscription" },
];

function normalizeAsListItem(account: SuperAdminAccount): SuperAdminAdminListItem {
    const existing = account as Partial<SuperAdminAdminListItem>;
    const isGrandfathered = Boolean(existing.isGrandfatheredAdmin);
    const adminSuspended = Boolean(existing.adminSuspended);

    return {
        ...account,
        isGrandfatheredAdmin: isGrandfathered,
        adminSuspended,
        subscriptionType:
            existing.subscriptionType ??
            (isGrandfathered
                ? "grandfathered"
                : existing.subscription
                  ? "paid"
                  : "missing"),
        subscriptionEffectiveStatus:
            existing.subscriptionEffectiveStatus ??
            (isGrandfathered
                ? "grandfathered"
                : existing.subscription
                  ? existing.subscription.status
                  : "missing"),
        subscription: existing.subscription ?? null,
        effectiveEntitlement: existing.effectiveEntitlement ?? {
            entitled: account.status === "active" && !adminSuspended,
        },
    };
}

export const AdminManagementPage: React.FC = () => {
    const { showToast } = useOptionalToast();

    const [admins, setAdmins] = useState<SuperAdminAdminListItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] =
        useState<AdminSubscriptionFilterStatus>("all");
    const [planFilter, setPlanFilter] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);
    const [pageSize, setPageSize] = useState(10);

    const [stats, setStats] = useState<AdminStats>({
        totalAdmins: 0,
        activeAdmins: 0,
        blockedAdmins: 0,
    });
    const [subscriptionStats, setSubscriptionStats] =
        useState<SuperAdminAdminSubscriptionStats | null>(null);
    const [plans, setPlans] = useState<SuperAdminSubscriptionPlan[]>([]);

    const [detailAdminId, setDetailAdminId] = useState<string | null>(null);
    const [actionTarget, setActionTarget] =
        useState<SuperAdminAdminListItem | null>(null);
    const [actionMode, setActionMode] =
        useState<AdminSuspensionModalMode>(null);
    const [submittingAction, setSubmittingAction] = useState(false);

    const requestSeqRef = useRef(0);

    const refreshAdmins = useCallback(async () => {
        const seq = ++requestSeqRef.current;
        setIsLoading(true);
        setError(null);

        try {
            const filters =
                statusFilter !== "all" || planFilter
                    ? {
                          ...(statusFilter !== "all" ? { status: statusFilter } : {}),
                          ...(planFilter ? { planId: planFilter } : {}),
                      }
                    : undefined;

            const response = await getAdmins(
                search,
                currentPage,
                pageSize,
                filters
            );

            if (seq !== requestSeqRef.current) return;

            const normalized = response.data.map(normalizeAsListItem);
            setAdmins(normalized);
            setCurrentPage(response.pagination.currentPage);
            setTotalPages(Math.max(1, response.pagination.totalPage));
            setTotalRecords(response.pagination.totalRecords);
            setPageSize(response.pagination.pageSize);
            setStats(
                response.stats ?? {
                    totalAdmins: response.pagination.totalRecords,
                    activeAdmins: response.data.filter(
                        (admin) => admin.status === "active"
                    ).length,
                    blockedAdmins: response.data.filter(
                        (admin) => admin.status === "blocked"
                    ).length,
                }
            );
            setError(null);
        } catch (err) {
            if (seq !== requestSeqRef.current) return;
            console.error("Failed to fetch admins:", err);
            setError("Failed to load admins");
        } finally {
            if (seq === requestSeqRef.current) {
                setIsLoading(false);
            }
        }
    }, [search, currentPage, pageSize, statusFilter, planFilter]);

    const loadSupplementaryData = useCallback(async () => {
        try {
            const [statsData, planList] = await Promise.all([
                superAdminSubscriptionService.getAdminStats(),
                superAdminSubscriptionService.getSubscriptionPlans(),
            ]);
            setSubscriptionStats(statsData);
            setPlans(planList);
        } catch {
            // Supplementary stats/plans degrade gracefully if unavailable in standalone views.
        }
    }, []);

    useEffect(() => {
        let active = true;
        const seq = ++requestSeqRef.current;
        const filters =
            statusFilter !== "all" || planFilter
                ? {
                      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
                      ...(planFilter ? { planId: planFilter } : {}),
                  }
                : undefined;

        getAdmins(search, currentPage, pageSize, filters)
            .then((response) => {
                if (!active || seq !== requestSeqRef.current) return;
                const normalized = response.data.map(normalizeAsListItem);
                setAdmins(normalized);
                setCurrentPage(response.pagination.currentPage);
                setTotalPages(Math.max(1, response.pagination.totalPage));
                setTotalRecords(response.pagination.totalRecords);
                setPageSize(response.pagination.pageSize);
                setStats(
                    response.stats ?? {
                        totalAdmins: response.pagination.totalRecords,
                        activeAdmins: response.data.filter(
                            (admin) => admin.status === "active"
                        ).length,
                        blockedAdmins: response.data.filter(
                            (admin) => admin.status === "blocked"
                        ).length,
                    }
                );
                setError(null);
            })
            .catch((err) => {
                if (!active || seq !== requestSeqRef.current) return;
                console.error("Failed to fetch admins:", err);
                setError("Failed to load admins");
            })
            .finally(() => {
                if (active && seq === requestSeqRef.current) {
                    setIsLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [search, currentPage, pageSize, statusFilter, planFilter]);

    useEffect(() => {
        let active = true;
        Promise.all([
            superAdminSubscriptionService.getAdminStats(),
            superAdminSubscriptionService.getSubscriptionPlans(),
        ])
            .then(([statsData, planList]) => {
                if (!active) return;
                setSubscriptionStats(statsData);
                setPlans(planList);
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, []);

    const totalAdmins = subscriptionStats?.totalAdmins ?? stats.totalAdmins;
    const activeAdmins = subscriptionStats?.activeAdmins ?? stats.activeAdmins;
    const blockedAdmins = subscriptionStats?.blockedAdmins ?? stats.blockedAdmins;

    const handleSearch = (value: string) => {
        setIsLoading(true);
        setError(null);
        setSearch(value);
        setCurrentPage(1);
    };

    const handleStatusFilterChange = (value: AdminSubscriptionFilterStatus) => {
        setIsLoading(true);
        setError(null);
        setStatusFilter(value);
        setCurrentPage(1);
    };

    const handlePlanFilterChange = (value: string) => {
        setIsLoading(true);
        setError(null);
        setPlanFilter(value);
        setCurrentPage(1);
    };

    const handleResetFilters = () => {
        setIsLoading(true);
        setError(null);
        setSearch("");
        setStatusFilter("all");
        setPlanFilter("");
        setCurrentPage(1);
    };

    const handlePageChange = (page: number) => {
        setIsLoading(true);
        setError(null);
        setCurrentPage(page);
    };

    const handlePageSizeChange = (size: number) => {
        setIsLoading(true);
        setError(null);
        setPageSize(size);
        setCurrentPage(1);
    };

    const handleConfirmAction = async (reason: string) => {
        if (!actionTarget || !actionMode) return;
        setSubmittingAction(true);
        try {
            const response =
                actionMode === "suspend"
                    ? await superAdminSubscriptionService.suspendAdmin(
                          actionTarget.userId,
                          reason
                      )
                    : await superAdminSubscriptionService.restoreAdmin(
                          actionTarget.userId,
                          reason
                      );

            const statusNote =
                actionMode === "suspend" && response.activeRoleFallbackApplied
                    ? " Admin activeRole switched to a non-admin role."
                    : "";
            showToast(
                actionMode === "suspend"
                    ? `Admin access suspended.${statusNote}`
                    : "Admin access restored.",
                "success"
            );

            setActionTarget(null);
            setActionMode(null);
            await Promise.all([refreshAdmins(), loadSupplementaryData()]);
        } catch (err: unknown) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setSubmittingAction(false);
        }
    };

    const getInitials = (name: string): string => {
        return name
            .split(" ")
            .map((part) => part[0])
            .filter(Boolean)
            .slice(0, 2)
            .join("")
            .toUpperCase();
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                        Admin Management
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Monitor Admin accounts, subscription validity, entitlements, and Admin-level suspensions.
                    </p>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isLoading}
                    onClick={() => {
                        void Promise.all([refreshAdmins(), loadSupplementaryData()]);
                    }}
                >
                    <RefreshCw
                        className={cn("mr-1.5 h-3.5 w-3.5", isLoading && "animate-spin")}
                    />
                    Refresh
                </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Admins
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                <Users className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {totalAdmins}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Users holding Admin role
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Active Admins
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-foreground">
                                <UserCheck className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {activeAdmins}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Unblocked user accounts
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Blocked Admins
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                                <UserX className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {blockedAdmins}
                            </span>
                            <p className="mt-1 text-xs text-destructive">
                                Restricted from platform login
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {subscriptionStats && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                Subscription Breakdown
                            </p>
                            <div className="mt-2 space-y-1 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Active Paid</span>
                                    <span className="font-semibold text-emerald-400">
                                        {subscriptionStats.activePaidSubscriptions}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Expired Paid</span>
                                    <span className="font-semibold text-amber-400">
                                        {subscriptionStats.expiredPaidSubscriptions}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Grandfathered</span>
                                    <span className="font-semibold text-sky-400">
                                        {subscriptionStats.grandfatheredAdmins}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                Access Exceptions
                            </p>
                            <div className="mt-2 space-y-1 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Suspended Admins</span>
                                    <span className="font-semibold text-orange-400">
                                        {subscriptionStats.suspendedAdmins}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Missing Subscription
                                    </span>
                                    <span className="font-semibold text-foreground">
                                        {subscriptionStats.missingSubscriptionRecords}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    Subscription Payments
                                </p>
                                <AlertTriangle className="h-4 w-4 text-orange-400" />
                            </div>
                            <div className="mt-2 space-y-1 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Successful (Captured)
                                    </span>
                                    <span className="font-semibold text-emerald-400">
                                        {subscriptionStats.successfulSubscriptionPayments}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Needs Reconciliation
                                    </span>
                                    <span className="font-semibold text-orange-400">
                                        {subscriptionStats.reconciliationRequiredPayments}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    Gross Subscription Revenue
                                </p>
                                <Wallet className="h-4 w-4 text-emerald-400" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-foreground">
                                {formatPaiseToInr(
                                    subscriptionStats.grossSubscriptionRevenuePaise
                                )}
                            </p>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                {subscriptionStats.recordedRevenueEntriesCount} ledger credits · Gross before gateway fees
                            </p>
                        </CardContent>
                    </Card>
                </div>
            )}

            <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-border/80 bg-card p-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="text"
                        value={search}
                        placeholder="Search by Admin name, email, or phone number..."
                        onChange={(e) => handleSearch(e.target.value)}
                        className="h-9 w-full rounded-lg border-border bg-input pl-9 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label="Filter Admins by subscription status"
                        value={statusFilter}
                        onChange={(e) =>
                            handleStatusFilterChange(
                                e.target.value as AdminSubscriptionFilterStatus
                            )
                        }
                        className="h-9 cursor-pointer rounded-lg border border-border bg-input px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                    >
                        {ADMIN_FILTER_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Filter Admins by subscription plan"
                        value={planFilter}
                        onChange={(e) => handlePlanFilterChange(e.target.value)}
                        className="h-9 cursor-pointer rounded-lg border border-border bg-input px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                    >
                        <option value="">All Plans</option>
                        {plans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                                {plan.name} ({plan.code})
                            </option>
                        ))}
                    </select>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Reset Filters"
                        onClick={handleResetFilters}
                        className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </div>

            {isLoading && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <p className="text-sm text-muted-foreground">
                        Loading admins...
                    </p>
                </div>
            )}

            {!isLoading && error && (
                <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 py-12 text-center">
                    <p className="text-sm text-destructive">{error}</p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            void refreshAdmins();
                        }}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {!isLoading && !error && admins.length === 0 && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <p className="text-sm text-muted-foreground">
                        No admins found.
                    </p>
                </div>
            )}

            {!isLoading && !error && admins.length > 0 && (
                <div className="space-y-4">
                    <div className="overflow-hidden rounded-lg border border-border bg-card">
                        <Table>
                            <TableHeader className="bg-muted/40">
                                <TableRow className="border-border hover:bg-transparent">
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Admin
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Contact
                                    </TableHead>
                                    <TableHead className="hidden text-xs font-medium uppercase tracking-wider text-muted-foreground md:table-cell">
                                        Roles
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Account
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Subscription
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Entitlement
                                    </TableHead>
                                    <TableHead className="text-right text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>

                            <TableBody className="divide-y divide-border font-normal">
                                {admins.map((admin) => {
                                    const isProtectedSuperAdmin =
                                        admin.roles.includes("superadmin") ||
                                        admin.activeRole === "superadmin";

                                    return (
                                        <TableRow
                                            key={admin.userId}
                                            className="border-border transition-colors hover:bg-muted/30"
                                        >
                                            <TableCell className="py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs font-semibold text-foreground">
                                                        {getInitials(admin.fullName)}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-medium text-foreground">
                                                            {admin.fullName}
                                                        </span>
                                                        <span className="font-mono text-[11px] text-muted-foreground">
                                                            {admin.userId}
                                                        </span>
                                                    </div>
                                                </div>
                                            </TableCell>

                                            <TableCell className="text-xs">
                                                <div className="text-foreground">{admin.email}</div>
                                                <div className="text-muted-foreground">
                                                    {admin.phoneNumber || "—"} · {admin.authProvider}
                                                </div>
                                            </TableCell>

                                            <TableCell className="hidden text-xs md:table-cell">
                                                <div className="flex flex-wrap gap-1">
                                                    {admin.roles.map((r) => (
                                                        <span
                                                            key={r}
                                                            className={cn(
                                                                "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                                                                r === admin.activeRole
                                                                    ? "border-primary/40 bg-primary/10 text-primary"
                                                                    : "border-border bg-muted text-muted-foreground"
                                                            )}
                                                        >
                                                            {r}
                                                        </span>
                                                    ))}
                                                </div>
                                            </TableCell>

                                            <TableCell>
                                                <div className="flex flex-col gap-1">
                                                    <StatusBadge status={admin.status} />
                                                    {admin.adminSuspended && (
                                                        <span className="inline-flex w-fit items-center rounded border border-orange-500/20 bg-orange-500/10 px-1.5 py-0.5 text-[10px] font-medium text-orange-400">
                                                            Suspended
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>

                                            <TableCell className="text-xs">
                                                {admin.subscriptionType === "grandfathered" ? (
                                                    <div>
                                                        <span className="inline-flex items-center rounded border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-400">
                                                            Grandfathered
                                                        </span>
                                                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                            Legacy Exempt
                                                        </p>
                                                    </div>
                                                ) : admin.subscription ? (
                                                    <div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-medium text-foreground">
                                                                {admin.subscription.planName}
                                                            </span>
                                                            <span
                                                                className={cn(
                                                                    "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                                                                    admin.subscription.status ===
                                                                        "active"
                                                                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                                                        : "border-amber-500/20 bg-amber-500/10 text-amber-400"
                                                                )}
                                                            >
                                                                {admin.subscription.status}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            Exp{" "}
                                                            {formatApplicationDate(
                                                                admin.subscription.expiresAt
                                                            )}{" "}
                                                            ·{" "}
                                                            {formatRemainingDaysLabel(
                                                                admin.subscription.remainingDays
                                                            )}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <span className="inline-flex items-center rounded border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                                                        Missing Record
                                                    </span>
                                                )}
                                            </TableCell>

                                            <TableCell className="text-xs">
                                                {admin.effectiveEntitlement.entitled ? (
                                                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                                                        <ShieldCheck className="h-3 w-3" />
                                                        Entitled
                                                    </span>
                                                ) : (
                                                    <div className="space-y-0.5">
                                                        <span className="inline-flex items-center gap-1 rounded border border-destructive/20 bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                                                            <ShieldAlert className="h-3 w-3" />
                                                            Restricted
                                                        </span>
                                                        {admin.effectiveEntitlement.reasonCode && (
                                                            <p className="font-mono text-[10px] text-muted-foreground">
                                                                {admin.effectiveEntitlement.reasonCode}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </TableCell>

                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger>
                                                        <Button
                                                            variant="ghost"
                                                            className="h-8 w-8 p-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                                                        >
                                                            <MoreHorizontal className="h-4 w-4" />
                                                            <span className="sr-only">
                                                                Open actions menu
                                                            </span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent
                                                        align="end"
                                                        className="w-48 border-border bg-card text-foreground"
                                                    >
                                                        <DropdownMenuItem
                                                            className="cursor-pointer gap-2 text-xs"
                                                            onClick={() =>
                                                                setDetailAdminId(admin.userId)
                                                            }
                                                        >
                                                            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                                                            <span>View Subscription Details</span>
                                                        </DropdownMenuItem>

                                                        {!isProtectedSuperAdmin && (
                                                            <>
                                                                <DropdownMenuSeparator className="bg-border" />
                                                                {admin.adminSuspended ? (
                                                                    <DropdownMenuItem
                                                                        className="cursor-pointer gap-2 text-xs text-emerald-400 focus:bg-emerald-500/10 focus:text-emerald-400"
                                                                        onClick={() => {
                                                                            setActionTarget(admin);
                                                                            setActionMode("restore");
                                                                        }}
                                                                    >
                                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            Restore Admin Access
                                                                        </span>
                                                                    </DropdownMenuItem>
                                                                ) : (
                                                                    <DropdownMenuItem
                                                                        className="cursor-pointer gap-2 text-xs text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                        onClick={() => {
                                                                            setActionTarget(admin);
                                                                            setActionMode("suspend");
                                                                        }}
                                                                    >
                                                                        <Ban className="h-3.5 w-3.5" />
                                                                        <span>
                                                                            Suspend Admin Access
                                                                        </span>
                                                                    </DropdownMenuItem>
                                                                )}
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>

                    <UserPagination
                        currentPage={currentPage}
                        totalPages={totalPages}
                        totalRecords={totalRecords}
                        pageSize={pageSize}
                        onPageChange={handlePageChange}
                        onPageSizeChange={handlePageSizeChange}
                    />
                </div>
            )}

            <AdminSubscriptionDetailsModal
                adminId={detailAdminId}
                onClose={() => setDetailAdminId(null)}
                onRequestSuspend={(detail) => {
                    setDetailAdminId(null);
                    setActionTarget(detail);
                    setActionMode("suspend");
                }}
                onRequestRestore={(detail) => {
                    setDetailAdminId(null);
                    setActionTarget(detail);
                    setActionMode("restore");
                }}
            />

            <AdminSuspensionActionModal
                target={actionTarget}
                mode={actionMode}
                loading={submittingAction}
                onCancel={() => {
                    if (!submittingAction) {
                        setActionTarget(null);
                        setActionMode(null);
                    }
                }}
                onConfirm={handleConfirmAction}
            />
        </div>
    );
};

export default AdminManagementPage;
