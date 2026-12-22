import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Crown,
    Info,
    Loader2,
    RefreshCw,
    ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { getApiErrorMessage } from "@/api/apiError";
import {
    formatApplicationDateTime,
    formatPaiseToInr,
} from "@/utils/adminApplicationFormat";
import {
    getRazorpayConstructor,
    loadRazorpayScript,
} from "@/utils/loadRazorpay";
import { useAuthStore } from "@/store/authStore";
import { userSubscriptionService } from "@/services/user/userSubscriptionService";
import { UserSubscriptionStatusCard } from "@/components/user/subscription/UserSubscriptionStatusCard";
import type {
    PaginatedUserSubscriptionPayments,
    UserSubscriptionPaymentStatus,
    UserSubscriptionPlan,
    UserSubscriptionStatusResponse,
} from "@/types/userSubscription";

const PAYMENT_STATUS_BADGES: Record<
    UserSubscriptionPaymentStatus,
    { label: string; className: string }
> = {
    created: {
        label: "Pending",
        className: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    captured: {
        label: "Paid",
        className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    failed: {
        label: "Failed",
        className: "bg-destructive/10 text-destructive border-destructive/20",
    },
    expired: {
        label: "Expired",
        className: "bg-muted text-muted-foreground border-border",
    },
    requires_reconciliation: {
        label: "Needs Reconciliation",
        className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    },
    refunded: {
        label: "Refunded",
        className: "bg-muted text-muted-foreground border-border",
    },
};

export const UserSubscriptionPage: React.FC = () => {
    const toast = useOptionalToast();
    const user = useAuthStore((state) => state.user);

    const [status, setStatus] = useState<UserSubscriptionStatusResponse | null>(
        null
    );
    const [plans, setPlans] = useState<UserSubscriptionPlan[]>([]);
    const [history, setHistory] =
        useState<PaginatedUserSubscriptionPayments | null>(null);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(10);

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [purchasingPlanId, setPurchasingPlanId] = useState<string | null>(
        null
    );
    const [isRecovering, setIsRecovering] = useState(false);

    const abortRef = useRef<AbortController | null>(null);

    const loadAll = useCallback(
        async (targetPage = page, targetLimit = limit) => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            setIsLoading(true);
            setError(null);
            try {
                const [statusRes, plansRes, historyRes] = await Promise.all([
                    userSubscriptionService.getMySubscription(controller.signal),
                    userSubscriptionService.getActivePlans(controller.signal),
                    userSubscriptionService.getPaymentHistory(
                        targetPage,
                        targetLimit,
                        controller.signal
                    ),
                ]);
                if (controller.signal.aborted) return;
                setStatus(statusRes);
                setPlans(plansRes);
                setHistory(historyRes);
            } catch (err) {
                if (controller.signal.aborted) return;
                setError(getApiErrorMessage(err));
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        },
        [limit, page]
    );

    useEffect(() => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const initSubscriptionData = async () => {
            try {
                const [statusRes, plansRes, historyRes] = await Promise.all([
                    userSubscriptionService.getMySubscription(controller.signal),
                    userSubscriptionService.getActivePlans(controller.signal),
                    userSubscriptionService.getPaymentHistory(
                        page,
                        limit,
                        controller.signal
                    ),
                ]);
                if (controller.signal.aborted) return;
                setStatus(statusRes);
                setPlans(plansRes);
                setHistory(historyRes);
                setError(null);
            } catch (err) {
                if (controller.signal.aborted) return;
                setError(getApiErrorMessage(err));
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        };

        void initSubscriptionData();

        return () => {
            controller.abort();
        };
    }, [limit, page]);

    const handleRecoverPayment = async (paymentId?: string) => {
        if (isRecovering) return;
        setIsRecovering(true);
        try {
            const result = await userSubscriptionService.checkPaymentStatus(
                paymentId ? { paymentId } : undefined
            );
            if (result.activated) {
                toast?.showToast(
                    "Subscription payment verified and Premium activated!",
                    "success"
                );
            } else {
                toast?.showToast(
                    result.payment.failureReason ||
                        "Payment is not captured yet.",
                    "info"
                );
            }
            await loadAll(1, limit);
        } catch (err) {
            toast?.showToast(getApiErrorMessage(err), "error");
        } finally {
            setIsRecovering(false);
        }
    };

    const handlePurchase = async (plan: UserSubscriptionPlan) => {
        if (purchasingPlanId || isRecovering) return;

        setPurchasingPlanId(plan.id);
        try {
            const loaded = await loadRazorpayScript();
            if (!loaded) {
                toast?.showToast(
                    "Unable to load Razorpay Checkout. Check your internet connection.",
                    "error"
                );
                return;
            }

            const RazorpayCtor = getRazorpayConstructor();
            if (!RazorpayCtor) {
                toast?.showToast(
                    "Razorpay checkout SDK is unavailable.",
                    "error"
                );
                return;
            }

            const order = await userSubscriptionService.createPaymentOrder(
                plan.id
            );

            await new Promise<void>((resolve) => {
                const rzp = new RazorpayCtor({
                    key: order.keyId,
                    amount: order.amountInPaise,
                    currency: order.currency,
                    name: "RoadAssist",
                    description: `${plan.name} (${plan.durationDays} days)`,
                    order_id: order.orderId,
                    prefill: {
                        name: user?.fullName ?? undefined,
                        email: user?.email ?? undefined,
                    },
                    theme: { color: "#ff3b30" },
                    handler: async (response) => {
                        try {
                            const verification =
                                await userSubscriptionService.verifyPayment({
                                    razorpayOrderId: response.razorpay_order_id,
                                    razorpayPaymentId:
                                        response.razorpay_payment_id,
                                    razorpaySignature:
                                        response.razorpay_signature,
                                });
                            if (verification.activated) {
                                toast?.showToast(
                                    "RoadAssist Premium is now active!",
                                    "success"
                                );
                            }
                            await loadAll(1, limit);
                        } catch (verifyErr) {
                            toast?.showToast(
                                getApiErrorMessage(verifyErr),
                                "error"
                            );
                            await loadAll(1, limit);
                        } finally {
                            resolve();
                        }
                    },
                    modal: {
                        ondismiss: () => {
                            toast?.showToast(
                                "Checkout closed. If you completed payment, use Check Payment Status.",
                                "info"
                            );
                            resolve();
                        },
                    },
                });

                rzp.on("payment.failed", (failedResp) => {
                    toast?.showToast(
                        failedResp.error?.description ||
                            "Payment failed at Razorpay.",
                        "error"
                    );
                    void loadAll(1, limit);
                    resolve();
                });

                rzp.open();
            });
        } catch (err) {
            toast?.showToast(getApiErrorMessage(err), "error");
            await loadAll(page, limit);
        } finally {
            setPurchasingPlanId(null);
        }
    };

    const latestPayment = status?.latestPayment;
    const hasUnresolvedPayment =
        latestPayment?.status === "created" ||
        latestPayment?.status === "requires_reconciliation";

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Premium Membership
                    </h1>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                        Unlock unlimited scheduled service bookings without the
                        90-day normal account cooldown.
                    </p>
                </div>

                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => void loadAll(page, limit)}
                >
                    <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                    />
                    Refresh
                </Button>
            </div>

            {error && !status ? (
                <Card className="border-destructive/30 bg-destructive/10">
                    <CardContent className="p-6 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 text-sm text-destructive">
                            <AlertTriangle className="h-5 w-5 shrink-0" />
                            <span>{error}</span>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void loadAll(page, limit)}
                        >
                            Retry
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <UserSubscriptionStatusCard
                        status={status}
                        isLoading={isLoading}
                    />

                    {hasUnresolvedPayment && latestPayment && (
                        <Card className="border-amber-500/30 bg-amber-500/5">
                            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-start gap-3">
                                    <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                                    <div className="text-xs space-y-1">
                                        <p className="font-semibold text-foreground">
                                            {latestPayment.status ===
                                            "requires_reconciliation"
                                                ? "Subscription Payment Pending Reconciliation"
                                                : "Recent Checkout Pending Verification"}
                                        </p>
                                        <p className="text-muted-foreground">
                                            {latestPayment.failureReason ||
                                                "If your payment was already debited, verify it before starting a new checkout."}
                                        </p>
                                    </div>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isRecovering}
                                    onClick={() =>
                                        void handleRecoverPayment(
                                            latestPayment.id
                                        )
                                    }
                                >
                                    {isRecovering ? (
                                        <>
                                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                            Checking...
                                        </>
                                    ) : (
                                        "Check Payment Status"
                                    )}
                                </Button>
                            </CardContent>
                        </Card>
                    )}

                    {/* Available Plans */}
                    <section className="space-y-4">
                        <h2 className="text-base font-semibold text-foreground">
                            Available Membership Plans
                        </h2>

                        {plans.length === 0 && !isLoading ? (
                            <Card className="border-border bg-card">
                                <CardContent className="p-8 text-center text-xs text-muted-foreground">
                                    No active User Subscription plans are
                                    currently available.
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {plans.map((plan) => {
                                    const isRenewal = Boolean(
                                        status?.subscription
                                    );
                                    const isBusy =
                                        purchasingPlanId === plan.id;
                                    const disabled =
                                        Boolean(purchasingPlanId) ||
                                        isRecovering ||
                                        latestPayment?.status ===
                                            "requires_reconciliation";

                                    return (
                                        <Card
                                            key={plan.id}
                                            className="border-border bg-card flex flex-col justify-between"
                                        >
                                            <CardHeader className="pb-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                                                        <Crown className="h-5 w-5 text-primary" />
                                                        {plan.name}
                                                    </CardTitle>
                                                    <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                                                        {plan.durationDays} Days
                                                    </span>
                                                </div>
                                                <div className="pt-2">
                                                    <span className="text-3xl font-extrabold text-foreground">
                                                        {formatPaiseToInr(
                                                            plan.pricePaise,
                                                            plan.currency
                                                        )}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground ml-1.5">
                                                        / {plan.durationDays}{" "}
                                                        days (manual renewal)
                                                    </span>
                                                </div>
                                                {plan.description && (
                                                    <p className="text-xs text-muted-foreground pt-1">
                                                        {plan.description}
                                                    </p>
                                                )}
                                            </CardHeader>

                                            <CardContent className="space-y-4">
                                                <ul className="space-y-2 text-xs text-foreground/90">
                                                    <li className="flex items-start gap-2">
                                                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                                                        <span>
                                                            Unlimited scheduled
                                                            slot bookings
                                                            without the 90-day
                                                            frequency cooldown.
                                                        </span>
                                                    </li>
                                                    <li className="flex items-start gap-2">
                                                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                                                        <span>
                                                            Full access to
                                                            available mechanics
                                                            and unlimited
                                                            emergency requests.
                                                        </span>
                                                    </li>
                                                </ul>

                                                <div className="rounded-lg border border-border bg-secondary/40 p-3 text-[11px] text-muted-foreground space-y-1">
                                                    <p className="font-medium text-foreground flex items-center gap-1.5">
                                                        <Info className="h-3.5 w-3.5 text-primary shrink-0" />
                                                        Important Terms
                                                    </p>
                                                    <p>
                                                        • Standard scheduled
                                                        booking charges,
                                                        inspections, repairs,
                                                        and emergency charges
                                                        remain payable.
                                                    </p>
                                                    <p>
                                                        • Does not include free
                                                        inspections, discounts,
                                                        or priority emergency
                                                        dispatch.
                                                    </p>
                                                    <p>
                                                        • Manual renewal only
                                                        (no auto-debit).
                                                    </p>
                                                </div>

                                                <Button
                                                    type="button"
                                                    className="w-full"
                                                    disabled={disabled}
                                                    onClick={() =>
                                                        void handlePurchase(
                                                            plan
                                                        )
                                                    }
                                                >
                                                    {isBusy ? (
                                                        <>
                                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                            Processing...
                                                        </>
                                                    ) : isRenewal ? (
                                                        status?.isPremiumActive
                                                            ? `Renew Early (+${plan.durationDays} Days)`
                                                            : `Renew ${plan.name}`
                                                    ) : (
                                                        `Purchase ${plan.name}`
                                                    )}
                                                </Button>
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Payment History */}
                    <section className="space-y-3">
                        <h2 className="text-base font-semibold text-foreground">
                            Subscription Payment History
                        </h2>

                        <Card className="border-border bg-card overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Plan</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Amount</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Order ID</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {!history || history.items.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={6}
                                                className="text-center text-xs text-muted-foreground py-8"
                                            >
                                                No subscription payments yet.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        history.items.map((item) => {
                                            const badge =
                                                PAYMENT_STATUS_BADGES[
                                                    item.status
                                                ];
                                            return (
                                                <TableRow key={item.id}>
                                                    <TableCell className="text-xs">
                                                        {formatApplicationDateTime(
                                                            item.paidAt ??
                                                                item.createdAt
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-xs font-medium">
                                                        {item.planSnapshot.name}
                                                    </TableCell>
                                                    <TableCell className="text-xs capitalize">
                                                        {item.purchaseType}
                                                    </TableCell>
                                                    <TableCell className="text-xs font-mono">
                                                        {formatPaiseToInr(
                                                            item.amountInPaise,
                                                            item.currency
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <span
                                                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                                                        >
                                                            {badge.label}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="text-[11px] font-mono text-muted-foreground">
                                                        {item.razorpayOrderId}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>

                            {history && history.total > 0 && (
                                <div className="border-t border-border p-3">
                                    <UserPagination
                                        currentPage={history.page}
                                        totalPages={history.totalPages}
                                        totalRecords={history.total}
                                        pageSize={history.limit}
                                        itemLabel="payments"
                                        onPageChange={(nextPage) => {
                                            setIsLoading(true);
                                            setError(null);
                                            setPage(nextPage);
                                        }}
                                        onPageSizeChange={(nextLimit) => {
                                            setIsLoading(true);
                                            setError(null);
                                            setLimit(nextLimit);
                                            setPage(1);
                                        }}
                                    />
                                </div>
                            )}
                        </Card>
                    </section>
                </>
            )}
        </div>
    );
};

export default UserSubscriptionPage;
