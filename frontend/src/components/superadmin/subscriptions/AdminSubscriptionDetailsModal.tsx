import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Loader2,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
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
import type { AdminSubscriptionPaymentRecord } from "@/types/adminApplication";
import type { SuperAdminAdminDetail } from "@/types/superAdminSubscription";
import {
    ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META,
    formatApplicationDateTime,
    formatPaiseToInr,
    formatRemainingDaysLabel,
} from "@/utils/adminApplicationFormat";

interface AdminSubscriptionDetailsModalProps {
    adminId: string | null;
    onClose: () => void;
    onRequestSuspend: (admin: SuperAdminAdminDetail) => void;
    onRequestRestore: (admin: SuperAdminAdminDetail) => void;
}

export const AdminSubscriptionDetailsModal: React.FC<
    AdminSubscriptionDetailsModalProps
> = ({ adminId, onClose, onRequestSuspend, onRequestRestore }) => {
    if (!adminId) {
        return null;
    }

    return (
        <AdminSubscriptionDetailsModalInner
            key={adminId}
            adminId={adminId}
            onClose={onClose}
            onRequestSuspend={onRequestSuspend}
            onRequestRestore={onRequestRestore}
        />
    );
};

const AdminSubscriptionDetailsModalInner: React.FC<{
    adminId: string;
    onClose: () => void;
    onRequestSuspend: (admin: SuperAdminAdminDetail) => void;
    onRequestRestore: (admin: SuperAdminAdminDetail) => void;
}> = ({ adminId, onClose, onRequestSuspend, onRequestRestore }) => {
    const [detail, setDetail] = useState<SuperAdminAdminDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [payments, setPayments] = useState<AdminSubscriptionPaymentRecord[]>([]);
    const [paymentPage, setPaymentPage] = useState(1);
    const [paymentTotalPages, setPaymentTotalPages] = useState(0);
    const [loadingPayments, setLoadingPayments] = useState(false);

    const retryDetail = useCallback(async (id: string) => {
        setLoading(true);
        setError(null);
        try {
            const response =
                await superAdminSubscriptionService.getAdminDetails(id);
            setDetail(response);
            setPayments(response.recentPayments);
            setPaymentPage(1);
            setPaymentTotalPages(0);
        } catch (err: unknown) {
            setError(
                getApiErrorMessage(err)
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        superAdminSubscriptionService
            .getAdminDetails(adminId)
            .then((response) => {
                if (!active) return;
                setDetail(response);
                setPayments(response.recentPayments);
                setPaymentPage(1);
                setPaymentTotalPages(0);
                setError(null);
            })
            .catch((err: unknown) => {
                if (!active) return;
                setError(getApiErrorMessage(err));
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [adminId]);

    const handleLoadFullPaymentsPage = async (nextPage: number) => {
        if (!detail) return;
        setLoadingPayments(true);
        try {
            const res = await superAdminSubscriptionService.getAdminPayments(
                detail.userId,
                nextPage,
                10
            );
            setPayments(res.payments);
            setPaymentPage(res.pagination.currentPage);
            setPaymentTotalPages(res.pagination.totalPage);
        } catch (err: unknown) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoadingPayments(false);
        }
    };

    const isProtectedSuperAdmin =
        Boolean(detail?.roles.includes("superadmin")) ||
        detail?.activeRole === "superadmin";

    return (
        <Dialog
            open={adminId !== null}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-card text-foreground sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Admin & Subscription Details</DialogTitle>
                    <DialogDescription className="text-muted-foreground">
                        Account roles, suspension audit trail, subscription validity, and payment history.
                    </DialogDescription>
                </DialogHeader>

                {loading && (
                    <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Loading Admin details...
                    </div>
                )}

                {!loading && error && (
                    <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center">
                        <p className="text-xs text-destructive">{error}</p>
                        {adminId && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    void retryDetail(adminId);
                                }}
                            >
                                Retry
                            </Button>
                        )}
                    </div>
                )}

                {!loading && !error && detail && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2">
                            <div>
                                <p className="text-muted-foreground">Admin Name</p>
                                <p className="font-semibold text-foreground">
                                    {detail.fullName}
                                </p>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                    ID: {detail.userId}
                                </p>
                            </div>
                            <div className="space-y-1">
                                <p className="text-muted-foreground">Contact</p>
                                <p className="text-foreground">{detail.email}</p>
                                <p className="text-muted-foreground">
                                    {detail.phoneNumber || "No phone"} · {detail.authProvider}
                                </p>
                            </div>
                            <div>
                                <p className="mb-1 text-muted-foreground">Account Status</p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={detail.status} />
                                    {detail.adminSuspended && (
                                        <span className="inline-flex items-center rounded-md border border-orange-500/20 bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-400">
                                            Admin Suspended
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div>
                                <p className="mb-1 text-muted-foreground">
                                    Assigned Roles & Active Role
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {detail.roles.map((role) => (
                                        <span
                                            key={role}
                                            className={cn(
                                                "inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px]",
                                                role === detail.activeRole
                                                    ? "border-primary/40 bg-primary/10 text-primary"
                                                    : "border-border bg-muted text-muted-foreground"
                                            )}
                                        >
                                            {role}
                                            {role === detail.activeRole ? " (active)" : ""}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div
                            className={cn(
                                "rounded-lg border p-4",
                                detail.effectiveEntitlement.entitled
                                    ? "border-emerald-500/20 bg-emerald-500/5"
                                    : "border-destructive/30 bg-destructive/5"
                            )}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 font-semibold text-foreground">
                                        {detail.effectiveEntitlement.entitled ? (
                                            <ShieldCheck className="h-4 w-4 text-emerald-400" />
                                        ) : (
                                            <ShieldAlert className="h-4 w-4 text-destructive" />
                                        )}
                                        <span>
                                            Effective Admin Entitlement:{" "}
                                            {detail.effectiveEntitlement.entitled
                                                ? "Entitled"
                                                : "Not Entitled"}
                                        </span>
                                    </div>
                                    {detail.effectiveEntitlement.reason && (
                                        <p className="text-muted-foreground">
                                            {detail.effectiveEntitlement.reason}
                                        </p>
                                    )}
                                    {detail.effectiveEntitlement.reasonCode && (
                                        <p className="font-mono text-[11px] text-muted-foreground">
                                            Code: {detail.effectiveEntitlement.reasonCode}
                                        </p>
                                    )}
                                </div>

                                {!isProtectedSuperAdmin && (
                                    <div className="shrink-0">
                                        {detail.adminSuspended ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => onRequestRestore(detail)}
                                            >
                                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                                Restore Admin Access
                                            </Button>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="destructive"
                                                onClick={() => onRequestSuspend(detail)}
                                            >
                                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                                Suspend Admin Access
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-2">
                            <p className="font-semibold text-foreground">
                                Subscription State
                            </p>
                            {detail.isGrandfatheredAdmin && (
                                <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 rounded border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-400">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Grandfathered Legacy Admin
                                    </span>
                                    <p className="text-muted-foreground">
                                        Exempt from paid subscription fees unless suspended by Super Admin or blocked.
                                        {detail.adminGrandfatheredAt
                                            ? ` Marked at ${formatApplicationDateTime(detail.adminGrandfatheredAt)}.`
                                            : ""}
                                    </p>
                                </div>
                            )}

                            {!detail.isGrandfatheredAdmin && detail.subscription && (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    <div>
                                        <p className="text-muted-foreground">Plan Snapshot</p>
                                        <p className="font-medium text-foreground">
                                            {detail.subscription.planName}
                                        </p>
                                        <p className="font-mono text-[11px] text-muted-foreground">
                                            {detail.subscription.planCode}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">Price & Validity</p>
                                        <p className="font-semibold text-foreground">
                                            {formatPaiseToInr(detail.subscription.pricePaise)}
                                        </p>
                                        <p className="text-muted-foreground">
                                            {detail.subscription.durationDays} days (
                                            {detail.subscription.status})
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">Remaining</p>
                                        <p className="font-medium text-foreground">
                                            {formatRemainingDaysLabel(
                                                detail.subscription.remainingDays
                                            )}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Manual expiry model
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">Starts At</p>
                                        <p className="text-foreground">
                                            {formatApplicationDateTime(
                                                detail.subscription.startsAt
                                            )}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">Expires At</p>
                                        <p className="text-foreground">
                                            {formatApplicationDateTime(
                                                detail.subscription.expiresAt
                                            )}
                                        </p>
                                    </div>
                                    {detail.applicationId && (
                                        <div>
                                            <p className="text-muted-foreground">
                                                Application Ref
                                            </p>
                                            <p className="font-mono text-[11px] text-foreground">
                                                {detail.applicationId}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {!detail.isGrandfatheredAdmin && !detail.subscription && (
                                <div className="flex items-center gap-2 text-amber-400">
                                    <AlertTriangle className="h-4 w-4 shrink-0" />
                                    <span>
                                        No subscription record exists for this Admin account.
                                    </span>
                                </div>
                            )}
                        </div>

                        {(detail.adminSuspended ||
                            detail.adminSuspensionReason ||
                            detail.adminRestorationReason) && (
                            <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-2">
                                <p className="font-semibold text-foreground">
                                    Suspension & Restoration Audit Trail
                                </p>
                                {detail.adminSuspensionReason && (
                                    <div className="space-y-0.5">
                                        <p className="text-muted-foreground">
                                            Latest Suspension ({formatApplicationDateTime(detail.adminSuspendedAt)} · By {detail.adminSuspendedBy ?? "—"})
                                        </p>
                                        <p className="rounded border border-border bg-background/60 px-2.5 py-1.5 text-foreground">
                                            {detail.adminSuspensionReason}
                                        </p>
                                    </div>
                                )}
                                {detail.adminRestorationReason && (
                                    <div className="space-y-0.5">
                                        <p className="text-muted-foreground">
                                            Latest Restoration ({formatApplicationDateTime(detail.adminRestoredAt)} · By {detail.adminRestoredBy ?? "—"})
                                        </p>
                                        <p className="rounded border border-border bg-background/60 px-2.5 py-1.5 text-foreground">
                                            {detail.adminRestorationReason}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <p className="font-semibold text-foreground">
                                    Subscription Payment History
                                </p>
                                {payments.length > 0 && paymentTotalPages === 0 && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        disabled={loadingPayments}
                                        onClick={() => {
                                            void handleLoadFullPaymentsPage(1);
                                        }}
                                    >
                                        {loadingPayments ? "Loading..." : "Load All Pages"}
                                    </Button>
                                )}
                            </div>

                            {payments.length === 0 ? (
                                <p className="rounded-lg border border-border bg-muted/20 py-4 text-center text-muted-foreground">
                                    No Admin subscription payments recorded for this account.
                                </p>
                            ) : (
                                <div className="overflow-hidden rounded-lg border border-border">
                                    <Table>
                                        <TableHeader className="bg-muted/40">
                                            <TableRow className="border-border hover:bg-transparent">
                                                <TableHead className="text-[11px] uppercase text-muted-foreground">
                                                    Plan / Type
                                                </TableHead>
                                                <TableHead className="text-[11px] uppercase text-muted-foreground">
                                                    Amount
                                                </TableHead>
                                                <TableHead className="text-[11px] uppercase text-muted-foreground">
                                                    Order / Payment
                                                </TableHead>
                                                <TableHead className="text-[11px] uppercase text-muted-foreground">
                                                    Status
                                                </TableHead>
                                                <TableHead className="text-[11px] uppercase text-muted-foreground">
                                                    Date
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
                                                    <TableRow key={payment.id} className="border-border">
                                                        <TableCell>
                                                            <p className="font-medium text-foreground">
                                                                {payment.planName}
                                                            </p>
                                                            <p className="font-mono text-[11px] text-muted-foreground">
                                                                {payment.planCode} · {payment.purchaseType}
                                                            </p>
                                                        </TableCell>
                                                        <TableCell className="font-medium text-foreground">
                                                            {formatPaiseToInr(payment.amountInPaise)}
                                                        </TableCell>
                                                        <TableCell className="font-mono text-[11px] text-muted-foreground">
                                                            <div>{payment.razorpayOrderId}</div>
                                                            {payment.razorpayPaymentId && (
                                                                <div>{payment.razorpayPaymentId}</div>
                                                            )}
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
                                                        <TableCell className="text-[11px] text-muted-foreground">
                                                            {formatApplicationDateTime(
                                                                payment.paidAt ?? payment.createdAt
                                                            )}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}

                            {paymentTotalPages > 1 && (
                                <div className="flex items-center justify-end gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={paymentPage <= 1 || loadingPayments}
                                        onClick={() => {
                                            void handleLoadFullPaymentsPage(paymentPage - 1);
                                        }}
                                    >
                                        Previous
                                    </Button>
                                    <span className="text-[11px] text-muted-foreground">
                                        Page {paymentPage} of {paymentTotalPages}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                            paymentPage >= paymentTotalPages || loadingPayments
                                        }
                                        onClick={() => {
                                            void handleLoadFullPaymentsPage(paymentPage + 1);
                                        }}
                                    >
                                        Next
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
