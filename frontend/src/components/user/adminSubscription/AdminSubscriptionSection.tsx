import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Clock,
    CreditCard,
    History,
    Loader2,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import RoleSwitchButton from "@/components/auth/RoleSwitchButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { cn } from "@/lib/utils";
import { adminSubscriptionService } from "@/services/user/adminSubscriptionService";
import { useAuthStore } from "@/store/authStore";
import type {
    AdminSubscriptionPaymentRecord,
    AdminSubscriptionPaymentStatus,
    MyAdminSubscriptionStatusResponse,
    PublicAdminSubscriptionPlan,
    VerifyAdminSubscriptionPaymentPayload,
} from "@/types/adminApplication";
import {
    ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META,
    formatApplicationDateTime,
    formatPaiseToInr,
} from "@/utils/adminApplicationFormat";
import {
    getRazorpayConstructor,
    loadRazorpayScript,
    type RazorpayPaymentFailedResponse,
    type RazorpayPaymentSuccessResponse,
} from "@/utils/loadRazorpay";

type SubscriptionCheckoutPhase =
    | "idle"
    | "creating_order"
    | "checkout_open"
    | "verifying"
    | "cancelled"
    | "pending_recovery";

function isBusyState(phase: SubscriptionCheckoutPhase): boolean {
    return (
        phase === "creating_order" ||
        phase === "checkout_open" ||
        phase === "verifying"
    );
}

interface AdminSubscriptionSectionProps {
    onSubscriptionActivated?: () => Promise<void> | void;
}

const PAYMENT_STATUS_META: Record<
    AdminSubscriptionPaymentStatus,
    { label: string; badgeClassName: string }
> = ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META;

export const AdminSubscriptionSection: React.FC<
    AdminSubscriptionSectionProps
> = ({ onSubscriptionActivated }) => {
    const { showToast } = useOptionalToast();
    const user = useAuthStore((state) => state.user);
    const refreshUser = useAuthStore((state) => state.refreshUser);

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [referenceNowMs, setReferenceNowMs] = useState<number>(() =>
        Date.now()
    );
    const [statusData, setStatusData] =
        useState<MyAdminSubscriptionStatusResponse | null>(null);
    const [plans, setPlans] = useState<PublicAdminSubscriptionPlan[]>([]);
    const [selectedPlanId, setSelectedPlanId] = useState<string>("");

    const [payments, setPayments] = useState<AdminSubscriptionPaymentRecord[]>(
        []
    );
    const [paymentsPage, setPaymentsPage] = useState(1);
    const [paymentsTotalPages, setPaymentsTotalPages] = useState(1);

    const [paymentPhase, setPaymentPhase] =
        useState<SubscriptionCheckoutPhase>("idle");
    const [checkoutError, setCheckoutError] = useState<string | null>(null);
    const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
    const [pendingVerifyPayload, setPendingVerifyPayload] =
        useState<VerifyAdminSubscriptionPaymentPayload | null>(null);
    const [justActivatedPlanName, setJustActivatedPlanName] = useState<
        string | null
    >(null);
    const [recovering, setRecovering] = useState(false);
    const [renewalConfirmOpen, setRenewalConfirmOpen] = useState(false);

    const loadSubscriptionState = useCallback(
        async (pageToLoad = 1) => {
            try {
                setLoading(true);
                setLoadError(null);
                const [statusRes, plansRes, paymentsRes] = await Promise.all([
                    adminSubscriptionService.getMySubscriptionStatus(),
                    adminSubscriptionService.getActivePlans(),
                    adminSubscriptionService.getPaymentHistory(pageToLoad, 5),
                ]);
                setReferenceNowMs(Date.now());
                setStatusData(statusRes);
                setPlans(plansRes);
                setPayments(paymentsRes.payments);
                setPaymentsPage(paymentsRes.pagination.page);
                setPaymentsTotalPages(
                    Math.max(1, paymentsRes.pagination.totalPages)
                );
                setSelectedPlanId((prev) => {
                    if (prev && plansRes.some((p) => p.id === prev)) {
                        return prev;
                    }
                    if (
                        statusRes.subscription?.planId &&
                        plansRes.some(
                            (p) => p.id === statusRes.subscription?.planId
                        )
                    ) {
                        return statusRes.subscription.planId;
                    }
                    return plansRes[0]?.id ?? "";
                });
            } catch (err) {
                setLoadError(getApiErrorMessage(err));
            } finally {
                setLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        let active = true;
        Promise.all([
            adminSubscriptionService.getMySubscriptionStatus(),
            adminSubscriptionService.getActivePlans(),
            adminSubscriptionService.getPaymentHistory(1, 5),
        ])
            .then(([statusRes, plansRes, paymentsRes]) => {
                if (!active) return;
                setReferenceNowMs(Date.now());
                setStatusData(statusRes);
                setPlans(plansRes);
                setPayments(paymentsRes.payments);
                setPaymentsPage(paymentsRes.pagination.page);
                setPaymentsTotalPages(
                    Math.max(1, paymentsRes.pagination.totalPages)
                );
                setSelectedPlanId((prev) => {
                    if (prev && plansRes.some((p) => p.id === prev)) {
                        return prev;
                    }
                    if (
                        statusRes.subscription?.planId &&
                        plansRes.some(
                            (p) => p.id === statusRes.subscription?.planId
                        )
                    ) {
                        return statusRes.subscription.planId;
                    }
                    return plansRes[0]?.id ?? "";
                });
                setLoadError(null);
            })
            .catch((err) => {
                if (!active) return;
                setLoadError(getApiErrorMessage(err));
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const selectedPlan =
        plans.find((plan) => plan.id === selectedPlanId) ?? null;

    const verifyAndRefresh = useCallback(
        async (
            payload: VerifyAdminSubscriptionPaymentPayload,
            isRenewal = false
        ) => {
            setPaymentPhase("verifying");
            setCheckoutError(null);
            setRecoveryNotice(null);
            setPendingVerifyPayload(payload);

            try {
                const verified =
                    await adminSubscriptionService.verifyPayment(payload);
                await refreshUser();
                await loadSubscriptionState(1);
                if (onSubscriptionActivated) {
                    await onSubscriptionActivated();
                }
                setPendingVerifyPayload(null);
                setJustActivatedPlanName(verified.planName);
                setPaymentPhase("idle");
                showToast(
                    isRenewal
                        ? `${verified.planName} renewed successfully!`
                        : `${verified.planName} activated! You can now switch to the Admin portal.`,
                    "success"
                );
            } catch (err) {
                setPaymentPhase("pending_recovery");
                setCheckoutError(getApiErrorMessage(err));
            }
        },
        [loadSubscriptionState, onSubscriptionActivated, refreshUser, showToast]
    );

    const startCheckoutFlow = async (mode: "initial" | "renewal") => {
        if (!selectedPlan || isBusyState(paymentPhase)) {
            if (!selectedPlan) {
                setCheckoutError("Please select an Admin subscription plan.");
            }
            return;
        }

        setCheckoutError(null);
        setRecoveryNotice(null);
        setJustActivatedPlanName(null);
        setRenewalConfirmOpen(false);
        setPaymentPhase("creating_order");

        try {
            const loaded = await loadRazorpayScript();
            if (!loaded) {
                setPaymentPhase("idle");
                setCheckoutError(
                    "Unable to load Razorpay checkout. Please check your connection and retry."
                );
                return;
            }

            const RazorpayCtor = getRazorpayConstructor();
            if (!RazorpayCtor) {
                setPaymentPhase("idle");
                setCheckoutError(
                    "Razorpay checkout is unavailable in this browser."
                );
                return;
            }

            const orderData =
                mode === "renewal"
                    ? await adminSubscriptionService.createRenewalOrder({
                          planId: selectedPlan.id,
                      })
                    : await adminSubscriptionService.createPaymentOrder({
                          planId: selectedPlan.id,
                      });

            setPaymentPhase("checkout_open");

            const rzp = new RazorpayCtor({
                key: orderData.keyId,
                amount: orderData.amountInPaise,
                currency: orderData.currency,
                name: "RoadAssist Enterprise",
                description:
                    mode === "renewal"
                        ? `Renew ${orderData.planName} (${orderData.durationDays} days)`
                        : `${orderData.planName} (${orderData.durationDays} days)`,
                order_id: orderData.razorpayOrderId,
                prefill: {
                    name: user?.fullName,
                    email: user?.email,
                },
                notes: {
                    planCode: orderData.planCode,
                    purchaseType: orderData.purchaseType,
                },
                handler: (response: RazorpayPaymentSuccessResponse) => {
                    void verifyAndRefresh(
                        {
                            razorpayOrderId: response.razorpay_order_id,
                            razorpayPaymentId: response.razorpay_payment_id,
                            razorpaySignature: response.razorpay_signature,
                        },
                        mode === "renewal"
                    );
                },
                modal: {
                    ondismiss: () => {
                        setPaymentPhase((prev) =>
                            prev === "checkout_open" ? "cancelled" : prev
                        );
                    },
                },
            });

            rzp.on("payment.failed", (failed: RazorpayPaymentFailedResponse) => {
                setPaymentPhase("idle");
                setCheckoutError(
                    failed.error?.description ??
                        "Payment could not be completed. Please try again."
                );
            });

            rzp.open();
        } catch (err) {
            setPaymentPhase("idle");
            setCheckoutError(getApiErrorMessage(err));
        }
    };

    const handleCheckPaymentStatus = async () => {
        setRecovering(true);
        setCheckoutError(null);
        setRecoveryNotice(null);
        try {
            if (pendingVerifyPayload) {
                await verifyAndRefresh(
                    pendingVerifyPayload,
                    statusData?.status !== "none"
                );
                return;
            }

            const targetPaymentId = statusData?.latestPayment?.id;
            const recovery = await adminSubscriptionService.checkPaymentStatus(
                targetPaymentId ? { paymentId: targetPaymentId } : {}
            );

            await refreshUser();
            await loadSubscriptionState(paymentsPage);

            if (
                recovery.outcome === "settled" ||
                recovery.outcome === "already_settled"
            ) {
                setPaymentPhase("idle");
                const activatedName =
                    recovery.settlement?.planName ??
                    recovery.payment?.planName ??
                    "Admin Subscription";
                setJustActivatedPlanName(activatedName);
                if (onSubscriptionActivated) {
                    await onSubscriptionActivated();
                }
                showToast(recovery.message, "success");
            } else if (
                recovery.outcome === "requires_reconciliation" ||
                recovery.outcome === "failed" ||
                recovery.outcome === "expired"
            ) {
                setPaymentPhase("idle");
                setCheckoutError(recovery.message);
            } else {
                setRecoveryNotice(recovery.message);
            }
        } catch (err) {
            setCheckoutError(getApiErrorMessage(err));
        } finally {
            setRecovering(false);
        }
    };

    if (loading) {
        return (
            <Card className="border-border bg-card">
                <CardContent className="p-6 flex items-center gap-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span>Loading Admin subscription status...</span>
                </CardContent>
            </Card>
        );
    }

    if (loadError) {
        return (
            <Card className="border-destructive/30 bg-destructive/5">
                <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{loadError}</span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void loadSubscriptionState(1)}
                        className="border-border text-xs cursor-pointer"
                    >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        Retry
                    </Button>
                </CardContent>
            </Card>
        );
    }

    if (!statusData) {
        return null;
    }

    const isBusy = isBusyState(paymentPhase);

    const canSwitchToAdmin =
        Boolean(user?.roles.includes("admin")) &&
        user?.activeRole !== "admin" &&
        statusData.canAccessAdmin;

    const isInitialPurchase =
        statusData.status === "none" && statusData.eligibility.canPurchaseInitial;
    const isRenewalEligible =
        (statusData.status === "active" || statusData.status === "expired") &&
        Boolean(statusData.eligibility.canRenew);
    const showPlanCheckout = isInitialPurchase || isRenewalEligible;
    const checkoutMode: "initial" | "renewal" = isRenewalEligible
        ? "renewal"
        : "initial";

    const renewalBaseMs = statusData.subscription
        ? Math.max(
              referenceNowMs,
              new Date(statusData.subscription.expiresAt).getTime()
          )
        : referenceNowMs;
    const estimatedRenewedExpiryIso =
        isRenewalEligible && selectedPlan
            ? new Date(
                  renewalBaseMs + selectedPlan.durationDays * 24 * 60 * 60 * 1000
              ).toISOString()
            : null;

    const showGatewayRecoveryCard =
        paymentPhase === "pending_recovery" ||
        statusData.latestPayment?.status === "created";

    return (
        <div className="space-y-6">
            {/* Activation Success Banner */}
            {justActivatedPlanName && (
                <div
                    role="status"
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div className="flex items-start gap-2.5 text-xs text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-foreground">
                                {justActivatedPlanName} Activated
                            </p>
                            <p className="text-muted-foreground mt-0.5">
                                Your Admin role is now granted. Click Switch to
                                Admin whenever you are ready to enter the Admin
                                dashboard.
                            </p>
                        </div>
                    </div>
                    {canSwitchToAdmin && (
                        <RoleSwitchButton
                            targetRole="admin"
                            label="Switch to Admin"
                        />
                    )}
                </div>
            )}

            {/* Reconciliation Alert */}
            {statusData.eligibility.pendingReconciliationPaymentId && (
                <div
                    role="alert"
                    className="rounded-lg border border-orange-500/30 bg-orange-500/10 p-4 flex items-start gap-2.5 text-xs text-orange-200"
                >
                    <AlertTriangle className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="font-semibold text-foreground">
                            Payment Pending Reconciliation
                        </p>
                        <p className="text-muted-foreground">
                            A captured payment (Ref:{" "}
                            <span className="font-mono text-foreground">
                                {
                                    statusData.eligibility
                                        .pendingReconciliationPaymentId
                                }
                            </span>
                            ) arrived after your eligibility or checkout window
                            closed. Support must reconcile this payment before a
                            new purchase can be started.
                        </p>
                    </div>
                </div>
            )}

            {/* Grandfathered Admin Card */}
            {statusData.status === "grandfathered" && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <h2 className="text-base font-semibold text-foreground">
                                    Legacy Admin Access (Grandfathered)
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Your Admin account holds grandfathered
                                    eligibility and does not require a paid
                                    subscription plan.
                                </p>
                            </div>
                        </div>
                        {canSwitchToAdmin && (
                            <RoleSwitchButton
                                targetRole="admin"
                                label="Switch to Admin"
                            />
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Suspended Admin Alert */}
            {statusData.status === "suspended" && (
                <Card className="border-destructive/30 bg-destructive/5">
                    <CardContent className="p-6 flex items-start gap-3 text-xs">
                        <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h2 className="text-base font-semibold text-foreground">
                                Admin Privileges Suspended
                            </h2>
                            <p className="text-muted-foreground">
                                Your Admin access has been suspended by the
                                Super Admin. You can continue using the User
                                portal, while Admin dashboard access remains
                                disabled until suspension is lifted.
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Active Subscription Card */}
            {statusData.status === "active" && statusData.subscription && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                                    <h2 className="text-base font-semibold text-foreground">
                                        Active Admin Subscription
                                    </h2>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {statusData.subscription.planName} (
                                    {statusData.subscription.planCode})
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3 py-1 text-xs font-medium self-start sm:self-center">
                                Active ({statusData.subscription.remainingDays}{" "}
                                days left)
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                            <div>
                                <p className="text-muted-foreground">Amount</p>
                                <p className="mt-1 font-semibold text-foreground">
                                    {formatPaiseToInr(
                                        statusData.subscription.pricePaise,
                                        statusData.subscription.currency
                                    )}
                                </p>
                            </div>
                            <div>
                                <p className="text-muted-foreground">
                                    Duration
                                </p>
                                <p className="mt-1 font-semibold text-foreground">
                                    {statusData.subscription.durationDays} days
                                </p>
                            </div>
                            <div>
                                <p className="text-muted-foreground">
                                    Started On
                                </p>
                                <p className="mt-1 font-semibold text-foreground">
                                    {formatApplicationDateTime(
                                        statusData.subscription.startsAt
                                    )}
                                </p>
                            </div>
                            <div>
                                <p className="text-muted-foreground">
                                    Expires On
                                </p>
                                <p className="mt-1 font-semibold text-foreground">
                                    {formatApplicationDateTime(
                                        statusData.subscription.expiresAt
                                    )}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs">
                            <span className="text-muted-foreground">
                                Manual renewal only — no automatic recurring
                                charges.
                            </span>
                            {canSwitchToAdmin && (
                                <RoleSwitchButton
                                    targetRole="admin"
                                    label="Switch to Admin"
                                />
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Expired Subscription Card */}
            {statusData.status === "expired" && statusData.subscription && (
                <Card className="border-orange-500/30 bg-orange-500/5">
                    <CardContent className="p-6 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-orange-400" />
                                <h2 className="text-base font-semibold text-foreground">
                                    Admin Subscription Expired
                                </h2>
                            </div>
                            <span className="inline-flex items-center rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2.5 py-1 text-xs font-medium self-start">
                                Expired
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Your{" "}
                            <strong className="text-foreground">
                                {statusData.subscription.planName}
                            </strong>{" "}
                            subscription expired on{" "}
                            <strong className="text-foreground">
                                {formatApplicationDateTime(
                                    statusData.subscription.expiresAt
                                )}
                            </strong>
                            . Admin portal access is restricted until renewed,
                            while normal User portal access remains active.
                        </p>
                        {statusData.eligibility.reason && (
                            <p className="text-xs text-muted-foreground">
                                {statusData.eligibility.reason}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Eligible Plan Selection & Checkout (Initial Purchase or Early / Expired Renewal) */}
            {showPlanCheckout && (
                    <Card className="border-border bg-card">
                        <CardContent className="p-6 space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-base font-semibold text-foreground">
                                        {checkoutMode === "renewal"
                                            ? statusData.status === "expired"
                                                ? "Renew Expired Admin Subscription"
                                                : "Renew Subscription Early"
                                            : "Choose Your Admin Subscription Plan"}
                                    </h2>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        {checkoutMode === "renewal"
                                            ? statusData.status === "active" &&
                                              statusData.subscription
                                                ? `Your remaining subscription days will be preserved. New validity extends from ${formatApplicationDateTime(statusData.subscription.expiresAt)}.`
                                                : "Renew immediately via Razorpay from verified payment settlement. No new application or identity verification is required."
                                            : "Select an active plan below to complete payment via Razorpay and unlock Admin access."}
                                    </p>
                                </div>
                                {checkoutMode === "initial" &&
                                    statusData.eligibility.approvalExpiresAt && (
                                        <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
                                            <Calendar className="h-3.5 w-3.5 text-primary" />
                                            <span>
                                                Approval valid until{" "}
                                                {formatApplicationDateTime(
                                                    statusData.eligibility
                                                        .approvalExpiresAt
                                                )}
                                            </span>
                                        </div>
                                    )}
                            </div>

                            {plans.length === 0 ? (
                                <div className="rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
                                    No active Admin subscription plans are
                                    currently available.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {plans.map((plan) => {
                                        const isSelected =
                                            plan.id === selectedPlanId;
                                        return (
                                            <div
                                                key={plan.id}
                                                className={cn(
                                                    "rounded-xl border p-4 transition-colors flex flex-col justify-between gap-4",
                                                    isSelected
                                                        ? "border-primary bg-primary/5"
                                                        : "border-border bg-background/60 hover:border-border/80"
                                                )}
                                            >
                                                <div className="space-y-2">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div>
                                                            <h3 className="text-sm font-semibold text-foreground">
                                                                {plan.name}
                                                            </h3>
                                                            <p className="text-[11px] font-mono text-muted-foreground">
                                                                {plan.code}
                                                            </p>
                                                        </div>
                                                        <span className="text-lg font-bold text-primary">
                                                            {formatPaiseToInr(
                                                                plan.pricePaise,
                                                                plan.currency
                                                            )}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">
                                                        Validity:{" "}
                                                        <strong className="text-foreground">
                                                            {plan.durationDays}{" "}
                                                            days
                                                        </strong>
                                                    </p>
                                                    {plan.description && (
                                                        <p className="text-xs text-muted-foreground">
                                                            {plan.description}
                                                        </p>
                                                    )}
                                                </div>

                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={
                                                        isSelected
                                                            ? "default"
                                                            : "outline"
                                                    }
                                                    disabled={isBusy}
                                                    onClick={() => {
                                                        setSelectedPlanId(
                                                            plan.id
                                                        );
                                                        setCheckoutError(null);
                                                    }}
                                                    className="w-full text-xs cursor-pointer"
                                                >
                                                    {isSelected
                                                        ? "Selected Plan"
                                                        : "Select Plan"}
                                                </Button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Checkout Status Alerts */}
                            {checkoutError && (
                                <div
                                    role="alert"
                                    className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 flex items-start gap-2.5 text-xs text-destructive"
                                >
                                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                    <span>{checkoutError}</span>
                                </div>
                            )}

                            {paymentPhase === "cancelled" && (
                                <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
                                    Razorpay checkout was closed before payment
                                    completed. You can retry with the same order
                                    or select another plan.
                                </div>
                            )}

                            {recoveryNotice && (
                                <div
                                    role="status"
                                    className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs text-sky-200"
                                >
                                    {recoveryNotice}
                                </div>
                            )}

                            {showGatewayRecoveryCard && (
                                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                    <div className="text-amber-200 space-y-0.5">
                                        <p className="font-semibold text-foreground">
                                            {paymentPhase === "pending_recovery"
                                                ? "Payment Verification Incomplete"
                                                : "Unfinished Subscription Checkout Found"}
                                        </p>
                                        <p className="text-muted-foreground">
                                            If Razorpay already deducted or captured the amount, click Check Payment Status to verify with Razorpay and finalize your subscription without creating a duplicate order.
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={recovering}
                                        onClick={() =>
                                            void handleCheckPaymentStatus()
                                        }
                                        className="border-border text-xs cursor-pointer shrink-0"
                                    >
                                        {recovering ? (
                                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                        ) : (
                                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                                        )}
                                        Check Payment Status
                                    </Button>
                                </div>
                            )}

                            {selectedPlan && (
                                <div className="space-y-3 border-t border-border pt-4">
                                    {estimatedRenewedExpiryIso &&
                                        statusData.subscription && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                                                <div>
                                                    <p className="text-muted-foreground">
                                                        Current Expiry
                                                    </p>
                                                    <p className="font-semibold text-foreground mt-0.5">
                                                        {formatApplicationDateTime(
                                                            statusData
                                                                .subscription
                                                                .expiresAt
                                                        )}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-muted-foreground">
                                                        Estimated Renewed Expiry
                                                    </p>
                                                    <p className="font-semibold text-emerald-400 mt-0.5">
                                                        {formatApplicationDateTime(
                                                            estimatedRenewedExpiryIso
                                                        )}
                                                    </p>
                                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                                        Final validity is calculated authoritatively by backend at verified settlement.
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="text-xs text-muted-foreground">
                                            Selected:{" "}
                                            <strong className="text-foreground">
                                                {selectedPlan.name}
                                            </strong>{" "}
                                            ·{" "}
                                            <strong className="text-foreground">
                                                {formatPaiseToInr(
                                                    selectedPlan.pricePaise,
                                                    selectedPlan.currency
                                                )}
                                            </strong>{" "}
                                            for {selectedPlan.durationDays} days
                                        </div>
                                        <Button
                                            type="button"
                                            disabled={
                                                isBusy ||
                                                plans.length === 0 ||
                                                !selectedPlan
                                            }
                                            onClick={() => {
                                                if (checkoutMode === "renewal") {
                                                    setRenewalConfirmOpen(true);
                                                } else {
                                                    void startCheckoutFlow(
                                                        "initial"
                                                    );
                                                }
                                            }}
                                            className="gap-2 text-xs cursor-pointer"
                                        >
                                            {isBusy ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <CreditCard className="h-3.5 w-3.5" />
                                            )}
                                            <span>
                                                {paymentPhase ===
                                                "creating_order"
                                                    ? "Creating Order..."
                                                    : paymentPhase ===
                                                        "checkout_open"
                                                      ? "Complete in Razorpay..."
                                                      : paymentPhase ===
                                                          "verifying"
                                                        ? "Verifying Payment..."
                                                        : checkoutMode ===
                                                            "renewal"
                                                          ? `Renew Subscription (${formatPaiseToInr(
                                                                selectedPlan.pricePaise,
                                                                selectedPlan.currency
                                                            )})`
                                                          : `Pay ${formatPaiseToInr(
                                                                selectedPlan.pricePaise,
                                                                selectedPlan.currency
                                                            )}`}
                                            </span>
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}

            {/* Standalone Gateway Recovery Prompt when not rendering checkout card */}
            {!showPlanCheckout && showGatewayRecoveryCard && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="text-amber-200 space-y-0.5">
                        <p className="font-semibold text-foreground">
                            Pending Subscription Payment Detected
                        </p>
                        <p className="text-muted-foreground">
                            Click Check Payment Status to verify the latest Razorpay transaction state.
                        </p>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={recovering}
                        onClick={() => void handleCheckPaymentStatus()}
                        className="border-border text-xs cursor-pointer shrink-0"
                    >
                        {recovering ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Check Payment Status
                    </Button>
                </div>
            )}

            {renewalConfirmOpen && selectedPlan && (
                <ConfirmActionModal
                    title="Confirm Subscription Renewal?"
                    message={`Proceed to Razorpay checkout to renew with "${selectedPlan.name}" for ${formatPaiseToInr(selectedPlan.pricePaise, selectedPlan.currency)} (+${selectedPlan.durationDays} days).${estimatedRenewedExpiryIso ? ` Estimated new expiry: ${formatApplicationDateTime(estimatedRenewedExpiryIso)}.` : ""}`}
                    confirmLabel="Continue to Razorpay"
                    loading={isBusy}
                    onCancel={() => {
                        if (!isBusy) setRenewalConfirmOpen(false);
                    }}
                    onConfirm={() => {
                        void startCheckoutFlow("renewal");
                    }}
                />
            )}

            {/* Payment History */}
            {payments.length > 0 && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <History className="h-4 w-4 text-muted-foreground" />
                                <span>Subscription Payment History</span>
                            </h2>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                    void loadSubscriptionState(paymentsPage)
                                }
                                className="text-xs cursor-pointer"
                            >
                                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                                Refresh
                            </Button>
                        </div>

                        <div className="space-y-2.5">
                            {payments.map((payment) => {
                                const badgeMeta =
                                    PAYMENT_STATUS_META[payment.status] ?? {
                                        label: payment.status,
                                        badgeClassName:
                                            "bg-muted text-muted-foreground border border-border",
                                    };
                                return (
                                    <div
                                        key={payment.id}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-4 py-3 text-xs"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={cn(
                                                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                                                        badgeMeta.badgeClassName
                                                    )}
                                                >
                                                    {badgeMeta.label}
                                                </span>
                                                <span className="font-semibold text-foreground">
                                                    {payment.planName}
                                                </span>
                                                <span className="font-mono text-muted-foreground">
                                                    {formatPaiseToInr(
                                                        payment.amountInPaise,
                                                        payment.currency
                                                    )}
                                                </span>
                                            </div>
                                            <p className="text-[11px] font-mono text-muted-foreground">
                                                Order: {payment.razorpayOrderId}
                                                {payment.razorpayPaymentId
                                                    ? ` · Payment: ${payment.razorpayPaymentId}`
                                                    : ""}
                                            </p>
                                            {payment.failureReason && (
                                                <p className="text-destructive">
                                                    {payment.failureReason}
                                                </p>
                                            )}
                                        </div>
                                        <div className="text-muted-foreground sm:text-right">
                                            {payment.paidAt ? (
                                                <p>
                                                    Paid{" "}
                                                    {formatApplicationDateTime(
                                                        payment.paidAt
                                                    )}
                                                </p>
                                            ) : payment.createdAt ? (
                                                <p>
                                                    Created{" "}
                                                    {formatApplicationDateTime(
                                                        payment.createdAt
                                                    )}
                                                </p>
                                            ) : null}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {paymentsTotalPages > 1 && (
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={paymentsPage <= 1}
                                    onClick={() =>
                                        void loadSubscriptionState(
                                            paymentsPage - 1
                                        )
                                    }
                                    className="border-border text-xs cursor-pointer"
                                >
                                    Previous
                                </Button>
                                <span className="text-xs text-muted-foreground">
                                    Page {paymentsPage} of {paymentsTotalPages}
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={paymentsPage >= paymentsTotalPages}
                                    onClick={() =>
                                        void loadSubscriptionState(
                                            paymentsPage + 1
                                        )
                                    }
                                    className="border-border text-xs cursor-pointer"
                                >
                                    Next
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
};
