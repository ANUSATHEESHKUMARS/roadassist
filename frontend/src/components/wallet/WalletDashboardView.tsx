import React from "react";
import {
    AlertTriangle,
    ArrowDownLeft,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Filter,
    IndianRupee,
    Loader2,
    RefreshCw,
    ShieldAlert,
    TrendingUp,
    Wallet,
} from "lucide-react";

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
import type {
    WalletBalanceBucket,
    WalletBalanceSummary,
    WalletBookingSummary,
    WalletTransactionDirection,
    WalletTransactionItem,
    WalletTransactionsQuery,
    WalletTransactionType,
} from "@/types/wallet";
import {
    SHORT_SLOT_LABELS,
    formatIndiaBookingDate,
    formatIndiaBookingDateTime,
} from "@/utils/scheduledBookingFormat";
import {
    formatBookingStatusLabel,
    resolveBalanceBucketMeta,
    resolveTransactionDirectionMeta,
    resolveTransactionStatusMeta,
    resolveTransactionTypeMeta,
} from "@/utils/walletTransactionMeta";

export interface TransactionTypeOption {
    value: WalletTransactionType;
    label: string;
}

export interface WalletDashboardViewProps {
    title: string;
    subtitle: string;
    accountBadgeLabel?: string;
    nonWithdrawableNotice?: string;
    summary: WalletBalanceSummary | null;
    transactions: WalletTransactionItem[];
    totalRecords: number;
    currentPage: number;
    pageSize: number;
    totalPages: number;
    filters: WalletTransactionsQuery;
    transactionTypeOptions: TransactionTypeOption[];
    loading: boolean;
    transactionsLoading: boolean;
    error: string | null;
    emptyMessage?: string;
    onRefresh: () => void;
    onFilterChange: (next: Partial<WalletTransactionsQuery>) => void;
    onResetFilters: () => void;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    renderBookingRef?: (booking: WalletBookingSummary) => React.ReactNode;
}

function formatInrAmount(amountInr?: number | null): string {
    const safeAmount =
        typeof amountInr === "number" && Number.isFinite(amountInr)
            ? amountInr
            : 0;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(safeAmount);
}

export const WalletDashboardView: React.FC<WalletDashboardViewProps> = ({
    title,
    subtitle,
    accountBadgeLabel,
    nonWithdrawableNotice,
    summary,
    transactions,
    totalRecords,
    currentPage,
    pageSize,
    totalPages,
    filters,
    transactionTypeOptions,
    loading,
    transactionsLoading,
    error,
    emptyMessage = "No wallet transactions recorded yet.",
    onRefresh,
    onFilterChange,
    onResetFilters,
    onPageChange,
    onPageSizeChange,
    renderBookingRef,
}) => {
    const hasActiveFilters = Boolean(
        filters.type ||
            filters.direction ||
            filters.balanceBucket ||
            filters.fromDate ||
            filters.toDate
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            {title}
                        </h1>
                        {accountBadgeLabel && (
                            <span className="inline-flex items-center rounded-full border border-border bg-secondary px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                {accountBadgeLabel}
                            </span>
                        )}
                        {summary && !summary.isWithdrawable && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                                <ShieldAlert className="h-3 w-3" />
                                Non-Withdrawable
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">{subtitle}</p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRefresh}
                    disabled={loading || transactionsLoading}
                >
                    <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${
                            loading || transactionsLoading ? "animate-spin" : ""
                        }`}
                    />
                    Refresh
                </Button>
            </div>

            {/* Optional Non-Withdrawable Policy Notice */}
            {nonWithdrawableNotice && summary && !summary.isWithdrawable && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-300">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{nonWithdrawableNotice}</span>
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-border bg-card">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">
                                Available Balance
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                                <Wallet className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                            {loading && !summary
                                ? "—"
                                : formatInrAmount(
                                      summary?.availableBalanceInr ?? 0
                                  )}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Settled from completed bookings
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">
                                Pending Balance
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
                                <Clock className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                            {loading && !summary
                                ? "—"
                                : formatInrAmount(
                                      summary?.pendingBalanceInr ?? 0
                                  )}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Held until service completion
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">
                                Total Allocated Earnings
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <TrendingUp className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                            {loading && !summary
                                ? "—"
                                : formatInrAmount(
                                      summary?.totalEarningsInr ?? 0
                                  )}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Cumulative pending + settled credits
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">
                                Completed Booking Earnings
                            </span>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                            {loading && !summary
                                ? "—"
                                : formatInrAmount(
                                      summary?.completedEarningsInr ?? 0
                                  )}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {loading && !summary
                                ? "Loading stats..."
                                : `${summary?.completedBookingsCount ?? 0} completed scheduled booking${
                                      (summary?.completedBookingsCount ?? 0) ===
                                      1
                                          ? ""
                                          : "s"
                                  }`}
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <Card className="border-border bg-card">
                <CardContent className="p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            <div className="space-y-1">
                                <label
                                    htmlFor="wallet-filter-type"
                                    className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
                                >
                                    <Filter className="h-3 w-3" />
                                    Event Type
                                </label>
                                <select
                                    id="wallet-filter-type"
                                    value={filters.type ?? ""}
                                    onChange={(e) =>
                                        onFilterChange({
                                            type: e.target
                                                .value as WalletTransactionsQuery["type"],
                                        })
                                    }
                                    className="h-9 w-full rounded-md border border-border bg-input px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                >
                                    <option value="">All Events</option>
                                    {transactionTypeOptions.map((opt) => (
                                        <option
                                            key={opt.value}
                                            value={opt.value}
                                        >
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label
                                    htmlFor="wallet-filter-bucket"
                                    className="block text-[11px] font-medium text-muted-foreground"
                                >
                                    Balance Bucket
                                </label>
                                <select
                                    id="wallet-filter-bucket"
                                    value={filters.balanceBucket ?? ""}
                                    onChange={(e) =>
                                        onFilterChange({
                                            balanceBucket: e.target.value as
                                                | WalletBalanceBucket
                                                | "",
                                        })
                                    }
                                    className="h-9 w-full rounded-md border border-border bg-input px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                >
                                    <option value="">All Buckets</option>
                                    <option value="available">Available</option>
                                    <option value="pending">Pending</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label
                                    htmlFor="wallet-filter-direction"
                                    className="block text-[11px] font-medium text-muted-foreground"
                                >
                                    Direction
                                </label>
                                <select
                                    id="wallet-filter-direction"
                                    value={filters.direction ?? ""}
                                    onChange={(e) =>
                                        onFilterChange({
                                            direction: e.target.value as
                                                | WalletTransactionDirection
                                                | "",
                                        })
                                    }
                                    className="h-9 w-full rounded-md border border-border bg-input px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                >
                                    <option value="">All Directions</option>
                                    <option value="credit">Credit (+)</option>
                                    <option value="debit">Debit (-)</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label
                                    htmlFor="wallet-filter-from"
                                    className="block text-[11px] font-medium text-muted-foreground"
                                >
                                    From Date
                                </label>
                                <Input
                                    id="wallet-filter-from"
                                    type="date"
                                    value={filters.fromDate ?? ""}
                                    onChange={(e) =>
                                        onFilterChange({
                                            fromDate: e.target.value,
                                        })
                                    }
                                    className="h-9 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <label
                                    htmlFor="wallet-filter-to"
                                    className="block text-[11px] font-medium text-muted-foreground"
                                >
                                    To Date
                                </label>
                                <Input
                                    id="wallet-filter-to"
                                    type="date"
                                    value={filters.toDate ?? ""}
                                    onChange={(e) =>
                                        onFilterChange({
                                            toDate: e.target.value,
                                        })
                                    }
                                    className="h-9 text-xs"
                                />
                            </div>
                        </div>

                        {hasActiveFilters && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onResetFilters}
                                className="shrink-0"
                            >
                                Reset Filters
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Error State */}
            {error && !loading && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-red-300">
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
                        <span>{error}</span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onRefresh}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {/* Ledger Table */}
            <Card className="border-border bg-card">
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="border-border hover:bg-transparent">
                                    <TableHead>Timestamp</TableHead>
                                    <TableHead>Booking &amp; Service</TableHead>
                                    <TableHead>Type &amp; Bucket</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Balance Transition</TableHead>
                                    <TableHead>Description</TableHead>
                                </TableRow>
                            </TableHeader>

                            <TableBody>
                                {(loading || transactionsLoading) && (
                                    <TableRow className="border-border hover:bg-transparent">
                                        <TableCell
                                            colSpan={6}
                                            className="py-12 text-center text-xs text-muted-foreground"
                                        >
                                            <div className="inline-flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                                <span>
                                                    Loading wallet ledger...
                                                </span>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}

                                {!loading &&
                                    !transactionsLoading &&
                                    transactions.length === 0 && (
                                        <TableRow className="border-border hover:bg-transparent">
                                            <TableCell
                                                colSpan={6}
                                                className="py-12 text-center text-xs text-muted-foreground"
                                            >
                                                <div className="flex flex-col items-center gap-2">
                                                    <IndianRupee className="h-6 w-6 text-muted-foreground/60" />
                                                    <span>
                                                        {hasActiveFilters
                                                            ? "No ledger transactions match the selected filters."
                                                            : emptyMessage}
                                                    </span>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    )}

                                {!loading &&
                                    !transactionsLoading &&
                                    Array.isArray(transactions) &&
                                    transactions.map((tx) => {
                                        const typeMeta =
                                            resolveTransactionTypeMeta(tx.type);
                                        const bucketMeta =
                                            resolveBalanceBucketMeta(
                                                tx.balanceBucket
                                            );
                                        const statusMeta =
                                            resolveTransactionStatusMeta(
                                                tx.status
                                            );
                                        const directionMeta =
                                            resolveTransactionDirectionMeta(
                                                tx.direction
                                            );

                                        return (
                                            <TableRow
                                                key={tx.id}
                                                className="border-border"
                                            >
                                                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                                    {formatIndiaBookingDateTime(
                                                        tx.createdAt
                                                    )}
                                                </TableCell>

                                                <TableCell>
                                                    {tx.booking ? (
                                                        <div className="space-y-0.5">
                                                            <div className="flex items-center gap-2">
                                                                {renderBookingRef ? (
                                                                    renderBookingRef(
                                                                        tx.booking
                                                                    )
                                                                ) : (
                                                                    <span className="font-mono text-xs font-semibold text-foreground">
                                                                        {
                                                                            tx
                                                                                .booking
                                                                                .bookingReference
                                                                        }
                                                                    </span>
                                                                )}
                                                                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                                                                    {formatBookingStatusLabel(
                                                                        tx
                                                                            .booking
                                                                            .status
                                                                    )}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-foreground">
                                                                {tx.booking
                                                                    .serviceType ||
                                                                    "—"}
                                                            </p>
                                                            <p className="text-[11px] text-muted-foreground">
                                                                Scheduled:{" "}
                                                                {formatIndiaBookingDate(
                                                                    tx.booking
                                                                        .scheduledDate
                                                                )}{" "}
                                                                (
                                                                {SHORT_SLOT_LABELS[
                                                                    tx.booking
                                                                        .slot
                                                                ] ??
                                                                    (tx.booking
                                                                        .slot ||
                                                                        "—")}
                                                                )
                                                            </p>
                                                            {tx.booking
                                                                .completedAt && (
                                                                <p className="text-[11px] text-emerald-400">
                                                                    Completed:{" "}
                                                                    {formatIndiaBookingDateTime(
                                                                        tx
                                                                            .booking
                                                                            .completedAt
                                                                    )}
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-xs text-muted-foreground">
                                                            {tx.referenceId ||
                                                                "—"}
                                                        </span>
                                                    )}
                                                </TableCell>

                                                <TableCell>
                                                    <div className="flex flex-col items-start gap-1">
                                                        <span
                                                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClassName}`}
                                                        >
                                                            {typeMeta.label}
                                                        </span>
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span
                                                                className={`rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${bucketMeta.badgeClassName}`}
                                                            >
                                                                {
                                                                    bucketMeta.label
                                                                }
                                                            </span>
                                                            <span
                                                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClassName}`}
                                                            >
                                                                {
                                                                    statusMeta.label
                                                                }
                                                            </span>
                                                        </div>
                                                    </div>
                                                </TableCell>

                                                <TableCell className="whitespace-nowrap">
                                                    <span
                                                        className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${directionMeta.textClassName}`}
                                                    >
                                                        {directionMeta.isCredit ===
                                                        true ? (
                                                            <ArrowDownLeft className="h-3.5 w-3.5" />
                                                        ) : directionMeta.isCredit ===
                                                          false ? (
                                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                                        ) : null}
                                                        {directionMeta.sign}
                                                        {formatInrAmount(
                                                            tx.amountInr
                                                        )}
                                                    </span>
                                                </TableCell>

                                                <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                                                    {formatInrAmount(
                                                        tx.previousBalanceInr
                                                    )}{" "}
                                                    &rarr;{" "}
                                                    <span className="font-semibold text-foreground">
                                                        {formatInrAmount(
                                                            tx.newBalanceInr
                                                        )}
                                                    </span>
                                                </TableCell>

                                                <TableCell className="max-w-xs text-xs text-muted-foreground">
                                                    {tx.description || "—"}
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
                            onPageChange={onPageChange}
                            onPageSizeChange={onPageSizeChange}
                            itemLabel="transactions"
                            disabled={loading || transactionsLoading}
                        />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

