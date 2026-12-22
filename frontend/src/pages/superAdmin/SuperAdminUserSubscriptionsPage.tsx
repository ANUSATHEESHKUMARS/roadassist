import React, { useCallback, useEffect, useState } from "react";
import {
    AlertCircle,
    Crown,
    Loader2,
    Pencil,
    Plus,
    RefreshCw,
    Search,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { superAdminUserSubscriptionService } from "@/services/superadmin/superAdminUserSubscriptionService";
import type {
    SuperAdminUserSubscribersResponse,
    SuperAdminUserSubscriptionPaymentsResponse,
    UserSubscriptionPaymentStatus,
    UserSubscriptionPlan,
    UserSubscriptionPurchaseType,
} from "@/types/userSubscription";
import {
    formatApplicationDate,
    formatApplicationDateTime,
    formatPaiseToInr,
    validateSubscriptionPlanFormInput,
} from "@/utils/adminApplicationFormat";

type ActiveTab = "plans" | "subscribers" | "payments";

export const SuperAdminUserSubscriptionsPage: React.FC = () => {
    const toast = useOptionalToast();
    const [activeTab, setActiveTab] = useState<ActiveTab>("plans");

    // Plans state
    const [plans, setPlans] = useState<UserSubscriptionPlan[]>([]);
    const [plansLoading, setPlansLoading] = useState(true);
    const [plansError, setPlansError] = useState<string | null>(null);

    const [formOpen, setFormOpen] = useState(false);
    const [editingPlan, setEditingPlan] =
        useState<UserSubscriptionPlan | null>(null);
    const [formCode, setFormCode] = useState("");
    const [formName, setFormName] = useState("");
    const [formPriceRupees, setFormPriceRupees] = useState("299");
    const [formDurationDays, setFormDurationDays] = useState("90");
    const [formDescription, setFormDescription] = useState("");
    const [formIsActive, setFormIsActive] = useState(true);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSavingPlan, setIsSavingPlan] = useState(false);

    const [statusConfirmPlan, setStatusConfirmPlan] =
        useState<UserSubscriptionPlan | null>(null);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

    // Subscribers state
    const [subscribers, setSubscribers] =
        useState<SuperAdminUserSubscribersResponse | null>(null);
    const [subLoading, setSubLoading] = useState(false);
    const [subPage, setSubPage] = useState(1);
    const [subLimit, setSubLimit] = useState(10);
    const [subStatus, setSubStatus] = useState<"all" | "active" | "expired">(
        "all"
    );
    const [subSearch, setSubSearch] = useState("");

    // Payments state
    const [payments, setPayments] =
        useState<SuperAdminUserSubscriptionPaymentsResponse | null>(null);
    const [payLoading, setPayLoading] = useState(false);
    const [payPage, setPayPage] = useState(1);
    const [payLimit, setPayLimit] = useState(10);
    const [payStatus, setPayStatus] = useState<
        UserSubscriptionPaymentStatus | ""
    >("");
    const [payType, setPayType] = useState<UserSubscriptionPurchaseType | "">(
        ""
    );
    const [paySearch, setPaySearch] = useState("");

    const loadPlans = useCallback(async () => {
        setPlansLoading(true);
        setPlansError(null);
        try {
            const list = await superAdminUserSubscriptionService.getPlans();
            setPlans(list);
        } catch (err) {
            setPlansError(getApiErrorMessage(err));
        } finally {
            setPlansLoading(false);
        }
    }, []);

    const loadSubscribers = useCallback(async () => {
        setSubLoading(true);
        try {
            const data = await superAdminUserSubscriptionService.getSubscribers(
                {
                    page: subPage,
                    limit: subLimit,
                    status: subStatus,
                    search: subSearch.trim() || undefined,
                }
            );
            setSubscribers(data);
        } catch (err) {
            toast?.showToast(getApiErrorMessage(err), "error");
        } finally {
            setSubLoading(false);
        }
    }, [subLimit, subPage, subSearch, subStatus, toast]);

    const loadPayments = useCallback(async () => {
        setPayLoading(true);
        try {
            const data = await superAdminUserSubscriptionService.getPayments({
                page: payPage,
                limit: payLimit,
                status: payStatus,
                purchaseType: payType,
                search: paySearch.trim() || undefined,
            });
            setPayments(data);
        } catch (err) {
            toast?.showToast(getApiErrorMessage(err), "error");
        } finally {
            setPayLoading(false);
        }
    }, [payLimit, payPage, paySearch, payStatus, payType, toast]);

    useEffect(() => {
        let cancelled = false;

        const initPlans = async () => {
            try {
                const list =
                    await superAdminUserSubscriptionService.getPlans();
                if (!cancelled) {
                    setPlans(list);
                    setPlansError(null);
                }
            } catch (err) {
                if (!cancelled) {
                    setPlansError(getApiErrorMessage(err));
                }
            } finally {
                if (!cancelled) {
                    setPlansLoading(false);
                }
            }
        };

        void initPlans();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        if (activeTab === "subscribers") {
            const initSubscribers = async () => {
                try {
                    const data =
                        await superAdminUserSubscriptionService.getSubscribers({
                            page: subPage,
                            limit: subLimit,
                            status: subStatus,
                            search: subSearch.trim() || undefined,
                        });
                    if (!cancelled) {
                        setSubscribers(data);
                    }
                } catch (err) {
                    if (!cancelled) {
                        toast?.showToast(getApiErrorMessage(err), "error");
                    }
                } finally {
                    if (!cancelled) {
                        setSubLoading(false);
                    }
                }
            };
            void initSubscribers();
        } else if (activeTab === "payments") {
            const initPayments = async () => {
                try {
                    const data =
                        await superAdminUserSubscriptionService.getPayments({
                            page: payPage,
                            limit: payLimit,
                            status: payStatus,
                            purchaseType: payType,
                            search: paySearch.trim() || undefined,
                        });
                    if (!cancelled) {
                        setPayments(data);
                    }
                } catch (err) {
                    if (!cancelled) {
                        toast?.showToast(getApiErrorMessage(err), "error");
                    }
                } finally {
                    if (!cancelled) {
                        setPayLoading(false);
                    }
                }
            };
            void initPayments();
        }

        return () => {
            cancelled = true;
        };
    }, [
        activeTab,
        payLimit,
        payPage,
        paySearch,
        payStatus,
        payType,
        subLimit,
        subPage,
        subSearch,
        subStatus,
        toast,
    ]);

    const openCreateDialog = () => {
        setEditingPlan(null);
        setFormCode("");
        setFormName("");
        setFormPriceRupees("299");
        setFormDurationDays("90");
        setFormDescription("");
        setFormIsActive(true);
        setFormError(null);
        setFormOpen(true);
    };

    const openEditDialog = (plan: UserSubscriptionPlan) => {
        setEditingPlan(plan);
        setFormCode(plan.code);
        setFormName(plan.name);
        setFormPriceRupees(String(plan.pricePaise / 100));
        setFormDurationDays(String(plan.durationDays));
        setFormDescription(plan.description ?? "");
        setFormIsActive(plan.isActive);
        setFormError(null);
        setFormOpen(true);
    };

    const handleSavePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSavingPlan) return;

        const validation = validateSubscriptionPlanFormInput({
            code: formCode,
            name: formName,
            description: formDescription,
            priceRupees: formPriceRupees,
            durationDays: formDurationDays,
            isEdit: Boolean(editingPlan),
        });

        if (validation.error || !validation.parsed) {
            setFormError(validation.error ?? "Invalid plan details.");
            return;
        }

        const parsed = validation.parsed;
        setIsSavingPlan(true);
        setFormError(null);
        try {
            if (editingPlan) {
                await superAdminUserSubscriptionService.updatePlan(
                    editingPlan.id,
                    {
                        name: parsed.name,
                        ...(parsed.description !== undefined
                            ? { description: parsed.description }
                            : { clearDescription: true }),
                        pricePaise: parsed.pricePaise,
                        durationDays: parsed.durationDays,
                    }
                );
                toast?.showToast("User subscription plan updated.", "success");
            } else {
                await superAdminUserSubscriptionService.createPlan({
                    code: parsed.code,
                    name: parsed.name,
                    ...(parsed.description !== undefined
                        ? { description: parsed.description }
                        : {}),
                    pricePaise: parsed.pricePaise,
                    durationDays: parsed.durationDays,
                    isActive: formIsActive,
                });
                toast?.showToast("User subscription plan created.", "success");
            }
            setFormOpen(false);
            await loadPlans();
        } catch (err) {
            setFormError(getApiErrorMessage(err));
        } finally {
            setIsSavingPlan(false);
        }
    };

    const handleConfirmToggleStatus = async () => {
        if (!statusConfirmPlan || isUpdatingStatus) return;
        setIsUpdatingStatus(true);
        try {
            await superAdminUserSubscriptionService.updatePlanStatus(
                statusConfirmPlan.id,
                !statusConfirmPlan.isActive
            );
            toast?.showToast(
                `Plan ${!statusConfirmPlan.isActive ? "activated" : "deactivated"}.`,
                "success"
            );
            setStatusConfirmPlan(null);
            await loadPlans();
        } catch (err) {
            toast?.showToast(getApiErrorMessage(err), "error");
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <Crown className="h-5 w-5 text-primary" />
                        User Premium Subscriptions
                    </h1>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                        Manage customer Premium plans, monitor active
                        subscribers, and audit subscription payments.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    {(
                        [
                            { id: "plans", label: "Plans" },
                            { id: "subscribers", label: "Subscribers" },
                            { id: "payments", label: "Payments" },
                        ] as const
                    ).map((tab) => (
                        <Button
                            key={tab.id}
                            type="button"
                            size="sm"
                            variant={
                                activeTab === tab.id ? "default" : "outline"
                            }
                            onClick={() => {
                                if (tab.id === "subscribers") {
                                    setSubLoading(true);
                                } else if (tab.id === "payments") {
                                    setPayLoading(true);
                                }
                                setActiveTab(tab.id);
                            }}
                        >
                            {tab.label}
                        </Button>
                    ))}
                </div>
            </div>

            {activeTab === "plans" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void loadPlans()}
                            disabled={plansLoading}
                        >
                            <RefreshCw
                                className={`mr-1.5 h-3.5 w-3.5 ${plansLoading ? "animate-spin" : ""}`}
                            />
                            Refresh
                        </Button>

                        <Button
                            type="button"
                            size="sm"
                            onClick={openCreateDialog}
                        >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Create User Plan
                        </Button>
                    </div>

                    {plansError ? (
                        <Card className="border-destructive/30 bg-destructive/10">
                            <CardContent className="p-4 flex items-center gap-2 text-xs text-destructive">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>{plansError}</span>
                            </CardContent>
                        </Card>
                    ) : (
                        <Card className="border-border bg-card overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Plan</TableHead>
                                        <TableHead>Price</TableHead>
                                        <TableHead>Duration</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Updated</TableHead>
                                        <TableHead className="text-right">
                                            Actions
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {plansLoading ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={6}
                                                className="text-center py-8 text-xs text-muted-foreground"
                                            >
                                                <Loader2 className="inline h-4 w-4 animate-spin mr-2" />
                                                Loading plans...
                                            </TableCell>
                                        </TableRow>
                                    ) : plans.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={6}
                                                className="text-center py-8 text-xs text-muted-foreground"
                                            >
                                                No User Subscription plans
                                                found.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        plans.map((plan) => (
                                            <TableRow key={plan.id}>
                                                <TableCell>
                                                    <div className="font-medium text-xs text-foreground">
                                                        {plan.name}
                                                    </div>
                                                    <div className="text-[11px] font-mono text-muted-foreground">
                                                        {plan.code}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs font-mono">
                                                    {formatPaiseToInr(
                                                        plan.pricePaise,
                                                        plan.currency
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {plan.durationDays} days
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        <Switch
                                                            checked={
                                                                plan.isActive
                                                            }
                                                            onCheckedChange={() =>
                                                                setStatusConfirmPlan(
                                                                    plan
                                                                )
                                                            }
                                                        />
                                                        <span className="text-xs">
                                                            {plan.isActive
                                                                ? "Active"
                                                                : "Inactive"}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">
                                                    {formatApplicationDate(
                                                        plan.updatedAt
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            openEditDialog(plan)
                                                        }
                                                    >
                                                        <Pencil className="mr-1 h-3 w-3" />
                                                        Edit
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </Card>
                    )}
                </div>
            )}

            {activeTab === "subscribers" && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                        <div className="flex flex-wrap gap-2 items-center">
                            <div className="relative">
                                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={subSearch}
                                    onChange={(e) => {
                                        setSubSearch(e.target.value);
                                        setSubPage(1);
                                    }}
                                    placeholder="Search user name or email..."
                                    className="pl-8 h-9 w-64 text-xs bg-input border-border"
                                />
                            </div>

                            <select
                                value={subStatus}
                                onChange={(e) => {
                                    setSubStatus(
                                        e.target.value as
                                            | "all"
                                            | "active"
                                            | "expired"
                                    );
                                    setSubPage(1);
                                }}
                                className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                            >
                                <option value="all">All Statuses</option>
                                <option value="active">Active</option>
                                <option value="expired">Expired</option>
                            </select>
                        </div>

                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void loadSubscribers()}
                            disabled={subLoading}
                        >
                            <RefreshCw
                                className={`mr-1.5 h-3.5 w-3.5 ${subLoading ? "animate-spin" : ""}`}
                            />
                            Refresh
                        </Button>
                    </div>

                    <Card className="border-border bg-card overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Subscriber</TableHead>
                                    <TableHead>Plan</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Started</TableHead>
                                    <TableHead>Expires</TableHead>
                                    <TableHead>Latest Payment</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {subLoading ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={6}
                                            className="text-center py-8 text-xs text-muted-foreground"
                                        >
                                            Loading subscribers...
                                        </TableCell>
                                    </TableRow>
                                ) : !subscribers ||
                                  subscribers.items.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={6}
                                            className="text-center py-8 text-xs text-muted-foreground"
                                        >
                                            No user subscriptions found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    subscribers.items.map((item) => (
                                        <TableRow key={item.subscription.id}>
                                            <TableCell>
                                                <div className="text-xs font-medium text-foreground">
                                                    {item.subscriber.fullName}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {item.subscriber.email}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                {
                                                    item.subscription
                                                        .planSnapshot.name
                                                }
                                            </TableCell>
                                            <TableCell>
                                                <span
                                                    className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                                        item.subscription
                                                            .status === "active"
                                                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                                            : "bg-muted text-muted-foreground border-border"
                                                    }`}
                                                >
                                                    {item.subscription.status ===
                                                    "active"
                                                        ? `Active (${item.subscription.remainingDays}d left)`
                                                        : "Expired"}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                {formatApplicationDate(
                                                    item.subscription.startsAt
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                {formatApplicationDate(
                                                    item.subscription.expiresAt
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs font-mono">
                                                {item.latestPayment
                                                    ? `${formatPaiseToInr(item.latestPayment.amountInPaise, item.latestPayment.currency)} (${item.latestPayment.status})`
                                                    : "—"}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>

                        {subscribers && subscribers.total > 0 && (
                            <div className="border-t border-border p-3">
                                <UserPagination
                                    currentPage={subscribers.page}
                                    totalPages={subscribers.totalPages}
                                    totalRecords={subscribers.total}
                                    pageSize={subscribers.limit}
                                    itemLabel="subscribers"
                                    onPageChange={setSubPage}
                                    onPageSizeChange={(next) => {
                                        setSubLimit(next);
                                        setSubPage(1);
                                    }}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {activeTab === "payments" && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                        <div className="flex flex-wrap gap-2 items-center">
                            <div className="relative">
                                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={paySearch}
                                    onChange={(e) => {
                                        setPaySearch(e.target.value);
                                        setPayPage(1);
                                    }}
                                    placeholder="Search user..."
                                    className="pl-8 h-9 w-56 text-xs bg-input border-border"
                                />
                            </div>

                            <select
                                value={payStatus}
                                onChange={(e) => {
                                    setPayStatus(
                                        e.target.value as
                                            | UserSubscriptionPaymentStatus
                                            | ""
                                    );
                                    setPayPage(1);
                                }}
                                className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                            >
                                <option value="">All Statuses</option>
                                <option value="captured">Captured</option>
                                <option value="created">Created</option>
                                <option value="failed">Failed</option>
                                <option value="expired">Expired</option>
                                <option value="requires_reconciliation">
                                    Requires Reconciliation
                                </option>
                                <option value="refunded">Refunded</option>
                            </select>

                            <select
                                value={payType}
                                onChange={(e) => {
                                    setPayType(
                                        e.target.value as
                                            | UserSubscriptionPurchaseType
                                            | ""
                                    );
                                    setPayPage(1);
                                }}
                                className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                            >
                                <option value="">All Types</option>
                                <option value="initial">Initial</option>
                                <option value="renewal">Renewal</option>
                            </select>
                        </div>

                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void loadPayments()}
                            disabled={payLoading}
                        >
                            <RefreshCw
                                className={`mr-1.5 h-3.5 w-3.5 ${payLoading ? "animate-spin" : ""}`}
                            />
                            Refresh
                        </Button>
                    </div>

                    <Card className="border-border bg-card overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Subscriber</TableHead>
                                    <TableHead>Plan</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Order ID</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payLoading ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={7}
                                            className="text-center py-8 text-xs text-muted-foreground"
                                        >
                                            Loading payments...
                                        </TableCell>
                                    </TableRow>
                                ) : !payments || payments.items.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={7}
                                            className="text-center py-8 text-xs text-muted-foreground"
                                        >
                                            No user subscription payments found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    payments.items.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="text-xs">
                                                {formatApplicationDateTime(
                                                    item.paidAt ??
                                                        item.createdAt
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                {item.subscriber?.fullName ??
                                                    item.userId}
                                            </TableCell>
                                            <TableCell className="text-xs">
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
                                            <TableCell className="text-xs">
                                                {item.status}
                                            </TableCell>
                                            <TableCell className="text-[11px] font-mono text-muted-foreground">
                                                {item.razorpayOrderId}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>

                        {payments && payments.total > 0 && (
                            <div className="border-t border-border p-3">
                                <UserPagination
                                    currentPage={payments.page}
                                    totalPages={payments.totalPages}
                                    totalRecords={payments.total}
                                    pageSize={payments.limit}
                                    itemLabel="payments"
                                    onPageChange={setPayPage}
                                    onPageSizeChange={(next) => {
                                        setPayLimit(next);
                                        setPayPage(1);
                                    }}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {/* Create / Edit Plan Dialog */}
            <Dialog
                open={formOpen}
                onOpenChange={(open) => !isSavingPlan && setFormOpen(open)}
            >
                <DialogContent className="sm:max-w-lg bg-card border-border text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">
                            {editingPlan
                                ? "Edit User Subscription Plan"
                                : "Create User Subscription Plan"}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Existing paid subscriptions retain their original
                            purchased plan snapshot.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSavePlan} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="uplan-code" className="text-xs">
                                Plan Code
                            </Label>
                            <Input
                                id="uplan-code"
                                value={formCode}
                                disabled={Boolean(editingPlan) || isSavingPlan}
                                onChange={(e) => setFormCode(e.target.value)}
                                placeholder="premium-90-days"
                                className="bg-input border-border text-xs font-mono"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="uplan-name" className="text-xs">
                                Plan Name
                            </Label>
                            <Input
                                id="uplan-name"
                                value={formName}
                                disabled={isSavingPlan}
                                onChange={(e) => setFormName(e.target.value)}
                                placeholder="RoadAssist Premium"
                                className="bg-input border-border text-xs"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="uplan-price"
                                    className="text-xs"
                                >
                                    Price (INR)
                                </Label>
                                <Input
                                    id="uplan-price"
                                    type="number"
                                    min="1"
                                    step="0.01"
                                    value={formPriceRupees}
                                    disabled={isSavingPlan}
                                    onChange={(e) =>
                                        setFormPriceRupees(e.target.value)
                                    }
                                    className="bg-input border-border text-xs"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="uplan-duration"
                                    className="text-xs"
                                >
                                    Duration (Days)
                                </Label>
                                <Input
                                    id="uplan-duration"
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={formDurationDays}
                                    disabled={isSavingPlan}
                                    onChange={(e) =>
                                        setFormDurationDays(e.target.value)
                                    }
                                    className="bg-input border-border text-xs"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="uplan-desc" className="text-xs">
                                Description
                            </Label>
                            <Input
                                id="uplan-desc"
                                value={formDescription}
                                disabled={isSavingPlan}
                                onChange={(e) =>
                                    setFormDescription(e.target.value)
                                }
                                placeholder="Unlimited scheduled bookings for 90 days"
                                className="bg-input border-border text-xs"
                            />
                        </div>

                        {!editingPlan && (
                            <div className="flex items-center justify-between rounded-lg border border-border bg-input/40 p-3">
                                <span className="text-xs font-medium">
                                    Activate immediately
                                </span>
                                <Switch
                                    checked={formIsActive}
                                    onCheckedChange={setFormIsActive}
                                />
                            </div>
                        )}

                        {formError && (
                            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>{formError}</span>
                            </div>
                        )}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSavingPlan}
                                onClick={() => setFormOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isSavingPlan}>
                                {isSavingPlan ? (
                                    <>
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                        Saving...
                                    </>
                                ) : editingPlan ? (
                                    "Save Changes"
                                ) : (
                                    "Create Plan"
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {statusConfirmPlan && (
                <ConfirmActionModal
                    title={
                        statusConfirmPlan.isActive
                            ? "Deactivate User Plan?"
                            : "Activate User Plan?"
                    }
                    message={
                        statusConfirmPlan.isActive
                            ? `Deactivating "${statusConfirmPlan.name}" prevents new purchases while preserving existing active subscriptions.`
                            : `Activating "${statusConfirmPlan.name}" makes it available for users to purchase.`
                    }
                    confirmLabel={
                        statusConfirmPlan.isActive ? "Deactivate" : "Activate"
                    }
                    loading={isUpdatingStatus}
                    onCancel={() => !isUpdatingStatus && setStatusConfirmPlan(null)}
                    onConfirm={() => void handleConfirmToggleStatus()}
                />
            )}
        </div>
    );
};

export default SuperAdminUserSubscriptionsPage;
