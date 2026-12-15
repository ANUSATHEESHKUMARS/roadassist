import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    CreditCard,
    Eye,
    Loader2,
    RefreshCw,
    RotateCcw,
    Search,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { superAdminSubscriptionService } from "@/services/superadmin/superAdminSubscriptionService";
import type {
    SuperAdminPaymentFilterPurchaseType,
    SuperAdminPaymentFilterStatus,
    SuperAdminSubscriptionPaymentDetail,
    SuperAdminSubscriptionPaymentItem,
    SuperAdminSubscriptionPlan,
} from "@/types/superAdminSubscription";
import {
    ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META,
    formatApplicationDateTime,
    formatPaiseToInr,
} from "@/utils/adminApplicationFormat";

export const SuperAdminSubscriptionPaymentsPage: React.FC = () => {
    const [payments, setPayments] = useState<SuperAdminSubscriptionPaymentItem[]>(
        []
    );
    const [plans, setPlans] = useState<SuperAdminSubscriptionPlan[]>([]);
    const [reconciliationCount, setReconciliationCount] = useState<number>(0);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] =
        useState<SuperAdminPaymentFilterStatus>("all");
    const [purchaseTypeFilter, setPurchaseTypeFilter] =
        useState<SuperAdminPaymentFilterPurchaseType>("all");
    const [planFilter, setPlanFilter] = useState("");
    const [reconciliationOnly, setReconciliationOnly] = useState(false);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");

    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [detailPayment, setDetailPayment] =
        useState<SuperAdminSubscriptionPaymentDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const requestSeqRef = useRef(0);

    const refreshPayments = useCallback(async () => {
        const seq = ++requestSeqRef.current;
        setLoading(true);
        setError(null);
        try {
            const response =
                await superAdminSubscriptionService.getSubscriptionPayments({
                    page: currentPage,
                    limit: pageSize,
                    search,
                    status: statusFilter,
                    purchaseType: purchaseTypeFilter,
                    ...(planFilter ? { planId: planFilter } : {}),
                    ...(reconciliationOnly
                        ? { requiresReconciliation: true }
                        : {}),
                    ...(fromDate ? { fromDate } : {}),
                    ...(toDate ? { toDate } : {}),
                });

            if (seq !== requestSeqRef.current) return;

            setPayments(response.payments);
            setCurrentPage(response.pagination.currentPage);
            setTotalPages(Math.max(1, response.pagination.totalPage));
            setTotalRecords(response.pagination.totalRecords);
            setPageSize(response.pagination.pageSize);
        } catch (err: unknown) {
            if (seq !== requestSeqRef.current) return;
            setError(getApiErrorMessage(err));
        } finally {
            if (seq === requestSeqRef.current) {
                setLoading(false);
            }
        }
    }, [
        currentPage,
        pageSize,
        search,
        statusFilter,
        purchaseTypeFilter,
        planFilter,
        reconciliationOnly,
        fromDate,
        toDate,
    ]);

    const loadMetadata = useCallback(async () => {
        try {
            const [stats, planList] = await Promise.all([
                superAdminSubscriptionService.getAdminStats(),
                superAdminSubscriptionService.getSubscriptionPlans(),
            ]);
            setReconciliationCount(stats.reconciliationRequiredPayments);
            setPlans(planList);
        } catch {
            // Optional metadata fails silently; payments list remains usable.
        }
    }, []);

    useEffect(() => {
        let active = true;
        const seq = ++requestSeqRef.current;
        superAdminSubscriptionService
            .getSubscriptionPayments({
                page: currentPage,
                limit: pageSize,
                search,
                status: statusFilter,
                purchaseType: purchaseTypeFilter,
                ...(planFilter ? { planId: planFilter } : {}),
                ...(reconciliationOnly ? { requiresReconciliation: true } : {}),
                ...(fromDate ? { fromDate } : {}),
                ...(toDate ? { toDate } : {}),
            })
            .then((response) => {
                if (!active || seq !== requestSeqRef.current) return;
                setPayments(response.payments);
                setCurrentPage(response.pagination.currentPage);
                setTotalPages(Math.max(1, response.pagination.totalPage));
                setTotalRecords(response.pagination.totalRecords);
                setPageSize(response.pagination.pageSize);
                setError(null);
            })
            .catch((err: unknown) => {
                if (!active || seq !== requestSeqRef.current) return;
                setError(getApiErrorMessage(err));
            })
            .finally(() => {
                if (active && seq === requestSeqRef.current) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [
        currentPage,
        pageSize,
        search,
        statusFilter,
        purchaseTypeFilter,
        planFilter,
        reconciliationOnly,
        fromDate,
        toDate,
    ]);

    useEffect(() => {
        let active = true;
        Promise.all([
            superAdminSubscriptionService.getAdminStats(),
            superAdminSubscriptionService.getSubscriptionPlans(),
        ])
            .then(([stats, planList]) => {
                if (!active) return;
                setReconciliationCount(stats.reconciliationRequiredPayments);
                setPlans(planList);
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, []);

    const openDetailsModal = async (payment: SuperAdminSubscriptionPaymentItem) => {
        setDetailPayment({ ...payment, subscription: null });
        setDetailLoading(true);
        try {
            const full =
                await superAdminSubscriptionService.getSubscriptionPaymentDetails(
                    payment.id
                );
            setDetailPayment(full);
        } catch {
            // Retain base list record in modal if detail fetch fails.
        } finally {
            setDetailLoading(false);
        }
    };

    const handleResetFilters = () => {
        setSearch("");
        setStatusFilter("all");
        setPurchaseTypeFilter("all");
        setPlanFilter("");
        setReconciliationOnly(false);
        setFromDate("");
        setToDate("");
        setCurrentPage(1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                        Subscription Payments
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Read-only audit visibility across Razorpay subscription orders, captures, failures, and reconciliation states.
                    </p>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => {
                        void Promise.all([refreshPayments(), loadMetadata()]);
                    }}
                >
                    <RefreshCw
                        className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")}
                    />
                    Refresh
                </Button>
            </div>

            {reconciliationCount > 0 && (
                <Card className="border-orange-500/30 bg-orange-500/5">
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
                            <div className="text-xs">
                                <p className="font-semibold text-foreground">
                                    {reconciliationCount} payment
                                    {reconciliationCount === 1 ? "" : "s"} marked{" "}
                                    <span className="font-mono text-orange-400">
                                        requires_reconciliation
                                    </span>
                                </p>
                                <p className="mt-0.5 text-muted-foreground">
                                    Razorpay captured a late checkout after window expiry. Admin access and subscriptions remain unactivated pending finance/webhook reconciliation.
                                </p>
                            </div>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant={reconciliationOnly ? "default" : "outline"}
                            onClick={() => {
                                setReconciliationOnly((prev) => !prev);
                                setCurrentPage(1);
                            }}
                        >
                            {reconciliationOnly
                                ? "Showing Reconciliation Queue"
                                : "Filter Reconciliation Queue"}
                        </Button>
                    </CardContent>
                </Card>
            )}

            <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setCurrentPage(1);
                            }}
                            placeholder="Search by Razorpay Order ID, Payment ID, Admin name/email, or plan..."
                            className="h-9 w-full border-border bg-input pl-9 text-xs text-foreground placeholder:text-muted-foreground"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            aria-label="Filter payments by status"
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(
                                    e.target.value as SuperAdminPaymentFilterStatus
                                );
                                setCurrentPage(1);
                            }}
                            className="h-9 cursor-pointer rounded-lg border border-border bg-input px-2.5 text-xs text-foreground"
                        >
                            <option value="all">Status: All</option>
                            <option value="created">Pending Checkout</option>
                            <option value="captured">Captured</option>
                            <option value="failed">Failed</option>
                            <option value="requires_reconciliation">
                                Needs Reconciliation
                            </option>
                            <option value="expired">Expired</option>
                            <option value="refunded">Refunded</option>
                        </select>

                        <select
                            aria-label="Filter payments by plan"
                            value={planFilter}
                            onChange={(e) => {
                                setPlanFilter(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="h-9 cursor-pointer rounded-lg border border-border bg-input px-2.5 text-xs text-foreground"
                        >
                            <option value="">All Plans</option>
                            {plans.map((plan) => (
                                <option key={plan.id} value={plan.id}>
                                    {plan.name}
                                </option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter payments by purchase type"
                            value={purchaseTypeFilter}
                            onChange={(e) => {
                                setPurchaseTypeFilter(
                                    e.target
                                        .value as SuperAdminPaymentFilterPurchaseType
                                );
                                setCurrentPage(1);
                            }}
                            className="h-9 cursor-pointer rounded-lg border border-border bg-input px-2.5 text-xs text-foreground"
                        >
                            <option value="all">Type: All</option>
                            <option value="initial">Initial</option>
                            <option value="renewal">Renewal</option>
                        </select>

                        <Input
                            type="date"
                            aria-label="From date"
                            value={fromDate}
                            onChange={(e) => {
                                setFromDate(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="h-9 w-36 border-border bg-input text-xs text-foreground"
                        />

                        <Input
                            type="date"
                            aria-label="To date"
                            value={toDate}
                            onChange={(e) => {
                                setToDate(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="h-9 w-36 border-border bg-input text-xs text-foreground"
                        />

                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Reset Filters"
                            onClick={handleResetFilters}
                            className="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>
            </div>

            {loading && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                        Loading subscription payments...
                    </p>
                </div>
            )}

            {!loading && error && (
                <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 py-10 text-center">
                    <p className="text-sm text-destructive">{error}</p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            void refreshPayments();
                        }}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {!loading && !error && payments.length === 0 && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <CreditCard className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                        No subscription payments found.
                    </p>
                </div>
            )}

            {!loading && !error && payments.length > 0 && (
                <div className="space-y-4">
                    <div className="overflow-hidden rounded-lg border border-border bg-card">
                        <Table>
                            <TableHeader className="bg-muted/40">
                                <TableRow className="border-border hover:bg-transparent">
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Order / Payment ID
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Admin / Applicant
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Plan
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Amount
                                    </TableHead>
                                    <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Status
                                    </TableHead>
                                    <TableHead className="hidden text-xs font-medium uppercase tracking-wider text-muted-foreground md:table-cell">
                                        Timestamp
                                    </TableHead>
                                    <TableHead className="text-right text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                        Details
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border">
                                {payments.map((payment) => {
                                    const meta =
                                        ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META[
                                            payment.status
                                        ] ?? {
                                            label: payment.status,
                                            badgeClassName:
                                                "border-border bg-muted text-muted-foreground",
                                        };
                                    return (
                                        <TableRow
                                            key={payment.id}
                                            className="border-border hover:bg-muted/30"
                                        >
                                            <TableCell className="font-mono text-[11px]">
                                                <div className="text-foreground">
                                                    {payment.razorpayOrderId}
                                                </div>
                                                <div className="text-muted-foreground">
                                                    {payment.razorpayPaymentId ?? "No payment ID yet"}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                <div className="font-medium text-foreground">
                                                    {payment.user?.fullName ?? payment.userId}
                                                </div>
                                                <div className="text-muted-foreground">
                                                    {payment.user?.email ?? "—"}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                <div className="font-medium text-foreground">
                                                    {payment.planName}
                                                </div>
                                                <div className="font-mono text-[11px] text-muted-foreground">
                                                    {payment.planCode} · {payment.purchaseType}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs font-semibold text-foreground">
                                                {formatPaiseToInr(payment.amountInPaise)}
                                            </TableCell>
                                            <TableCell>
                                                <span
                                                    className={cn(
                                                        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
                                                        meta.badgeClassName
                                                    )}
                                                >
                                                    {meta.label}
                                                </span>
                                            </TableCell>
                                            <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                                                {formatApplicationDateTime(
                                                    payment.paidAt ?? payment.createdAt
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        void openDetailsModal(payment);
                                                    }}
                                                >
                                                    <Eye className="mr-1 h-3.5 w-3.5" />
                                                    View
                                                </Button>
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
                        onPageChange={setCurrentPage}
                        onPageSizeChange={(size) => {
                            setPageSize(size);
                            setCurrentPage(1);
                        }}
                    />
                </div>
            )}

            <Dialog
                open={detailPayment !== null}
                onOpenChange={(open) => {
                    if (!open) setDetailPayment(null);
                }}
            >
                <DialogContent className="max-h-[85vh] overflow-y-auto border-border bg-card text-foreground sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Subscription Payment Details</DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                            Read-only payment record and linked subscription snapshot.
                        </DialogDescription>
                    </DialogHeader>

                    {detailPayment && (
                        <div className="space-y-3 text-xs">
                            {detailLoading && (
                                <p className="text-muted-foreground">
                                    Refreshing full payment details...
                                </p>
                            )}
                            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                                <div>
                                    <p className="text-muted-foreground">Status</p>
                                    <p className="font-semibold text-foreground">
                                        {ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META[
                                            detailPayment.status
                                        ]?.label ?? detailPayment.status}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Amount</p>
                                    <p className="font-semibold text-foreground">
                                        {formatPaiseToInr(detailPayment.amountInPaise)} (
                                        {detailPayment.currency})
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Razorpay Order ID</p>
                                    <p className="font-mono text-foreground">
                                        {detailPayment.razorpayOrderId}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Razorpay Payment ID</p>
                                    <p className="font-mono text-foreground">
                                        {detailPayment.razorpayPaymentId ?? "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Applicant / Admin</p>
                                    <p className="text-foreground">
                                        {detailPayment.user?.fullName ?? detailPayment.userId}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {detailPayment.user?.email ?? ""}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Plan Snapshot</p>
                                    <p className="text-foreground">
                                        {detailPayment.planName} ({detailPayment.planCode})
                                    </p>
                                    <p className="text-muted-foreground">
                                        {detailPayment.durationDays} days · {detailPayment.purchaseType}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Created At</p>
                                    <p className="text-foreground">
                                        {formatApplicationDateTime(detailPayment.createdAt)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Paid / Processed</p>
                                    <p className="text-foreground">
                                        {formatApplicationDateTime(
                                            detailPayment.paidAt ?? detailPayment.processedAt
                                        )}
                                    </p>
                                </div>
                            </div>

                            {detailPayment.requiresReconciliation && (
                                <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-orange-300">
                                    Requires reconciliation: Late payment capture detected after checkout expiry. Do not activate Admin access without external finance verification.
                                </div>
                            )}

                            {detailPayment.failureReason && (
                                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                                    <p className="font-medium">Failure / Reconciliation Reason</p>
                                    <p className="mt-1">{detailPayment.failureReason}</p>
                                </div>
                            )}

                            {detailPayment.subscription && (
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                    <p className="mb-1 font-medium text-foreground">
                                        Linked Subscription Record
                                    </p>
                                    <p className="text-muted-foreground">
                                        ID: <span className="font-mono">{detailPayment.subscription.id}</span> ·{" "}
                                        Status: {detailPayment.subscription.status} · Expires{" "}
                                        {formatApplicationDateTime(
                                            detailPayment.subscription.expiresAt
                                        )}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDetailPayment(null)}
                        >
                            Close
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default SuperAdminSubscriptionPaymentsPage;
