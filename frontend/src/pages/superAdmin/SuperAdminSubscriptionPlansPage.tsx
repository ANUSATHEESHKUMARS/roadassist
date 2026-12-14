import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    CheckCircle2,
    Eye,
    Layers,
    Loader2,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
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
import { cn } from "@/lib/utils";
import { superAdminSubscriptionService } from "@/services/superadmin/superAdminSubscriptionService";
import type { SuperAdminSubscriptionPlan } from "@/types/superAdminSubscription";
import {
    formatApplicationDate,
    formatApplicationDateTime,
    formatPaiseToInr,
    validateSubscriptionPlanFormInput,
} from "@/utils/adminApplicationFormat";

type PlanStatusFilter = "all" | "active" | "inactive";

interface PlanFormState {
    code: string;
    name: string;
    description: string;
    priceRupees: string;
    durationDays: string;
    isActive: boolean;
}

const EMPTY_FORM_STATE: PlanFormState = {
    code: "",
    name: "",
    description: "",
    priceRupees: "",
    durationDays: "30",
    isActive: true,
};

export const SuperAdminSubscriptionPlansPage: React.FC = () => {
    const { showToast } = useOptionalToast();

    const [plans, setPlans] = useState<SuperAdminSubscriptionPlan[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [statusFilter, setStatusFilter] = useState<PlanStatusFilter>("all");
    const [searchQuery, setSearchQuery] = useState("");

    const [detailPlan, setDetailPlan] =
        useState<SuperAdminSubscriptionPlan | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
    const [editingPlan, setEditingPlan] =
        useState<SuperAdminSubscriptionPlan | null>(null);
    const [formState, setFormState] = useState<PlanFormState>(EMPTY_FORM_STATE);
    const [formError, setFormError] = useState<string | null>(null);
    const [submittingForm, setSubmittingForm] = useState(false);

    const [toggleTarget, setToggleTarget] =
        useState<SuperAdminSubscriptionPlan | null>(null);
    const [togglingStatus, setTogglingStatus] = useState(false);

    const fetchPlans = useCallback(async () => {
        try {
            const list = await superAdminSubscriptionService.getSubscriptionPlans();
            setPlans(list);
            setError(null);
        } catch (err: unknown) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    const reloadPlans = useCallback(async () => {
        setLoading(true);
        setError(null);
        await fetchPlans();
    }, [fetchPlans]);

    useEffect(() => {
        let active = true;
        superAdminSubscriptionService
            .getSubscriptionPlans()
            .then((list) => {
                if (!active) return;
                setPlans(list);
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
    }, []);

    const filteredPlans = useMemo(() => {
        const needle = searchQuery.trim().toLowerCase();
        return plans.filter((plan) => {
            if (statusFilter === "active" && !plan.isActive) return false;
            if (statusFilter === "inactive" && plan.isActive) return false;
            if (!needle) return true;
            return (
                plan.name.toLowerCase().includes(needle) ||
                plan.code.toLowerCase().includes(needle)
            );
        });
    }, [plans, searchQuery, statusFilter]);

    const activeCount = useMemo(
        () => plans.filter((plan) => plan.isActive).length,
        [plans]
    );
    const inactiveCount = plans.length - activeCount;

    const parsedPreviewPaise = useMemo(() => {
        const raw = formState.priceRupees.trim();
        const num = Number(raw);
        if (!raw || !Number.isFinite(num) || num <= 0) return null;
        const paise = Math.round(num * 100);
        return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
    }, [formState.priceRupees]);

    const openCreateModal = () => {
        setEditingPlan(null);
        setFormState(EMPTY_FORM_STATE);
        setFormError(null);
        setFormMode("create");
    };

    const openEditModal = (plan: SuperAdminSubscriptionPlan) => {
        setEditingPlan(plan);
        setFormState({
            code: plan.code,
            name: plan.name,
            description: plan.description ?? "",
            priceRupees: (plan.pricePaise / 100).toFixed(plan.pricePaise % 100 === 0 ? 0 : 2),
            durationDays: String(plan.durationDays),
            isActive: plan.isActive,
        });
        setFormError(null);
        setFormMode("edit");
    };

    const openDetailsModal = async (plan: SuperAdminSubscriptionPlan) => {
        setDetailPlan(plan);
        setDetailLoading(true);
        try {
            const fresh =
                await superAdminSubscriptionService.getSubscriptionPlanById(plan.id);
            setDetailPlan(fresh);
        } catch (err: unknown) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setDetailLoading(false);
        }
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const { error: validationError, parsed } = validateSubscriptionPlanFormInput({
            isEdit: formMode === "edit",
            code: formState.code,
            name: formState.name,
            description: formState.description,
            priceRupees: formState.priceRupees,
            durationDays: formState.durationDays,
        });

        if (validationError || !parsed) {
            setFormError(validationError ?? "Invalid subscription plan fields.");
            return;
        }

        setSubmittingForm(true);
        setFormError(null);

        try {
            if (formMode === "create") {
                await superAdminSubscriptionService.createSubscriptionPlan({
                    code: parsed.code,
                    name: parsed.name,
                    ...(parsed.description ? { description: parsed.description } : {}),
                    pricePaise: parsed.pricePaise,
                    durationDays: parsed.durationDays,
                    isActive: formState.isActive,
                });
                showToast("Subscription plan created successfully", "success");
            } else if (formMode === "edit" && editingPlan) {
                const shouldClearDescription =
                    Boolean(editingPlan.description) && !parsed.description;
                await superAdminSubscriptionService.updateSubscriptionPlan(
                    editingPlan.id,
                    {
                        name: parsed.name,
                        ...(parsed.description
                            ? { description: parsed.description }
                            : shouldClearDescription
                              ? { clearDescription: true }
                              : {}),
                        pricePaise: parsed.pricePaise,
                        durationDays: parsed.durationDays,
                    }
                );
                showToast("Subscription plan updated successfully", "success");
            }

            setFormMode(null);
            setEditingPlan(null);
            await reloadPlans();
        } catch (err: unknown) {
            const message = getApiErrorMessage(err);
            setFormError(message);
            showToast(message, "error");
        } finally {
            setSubmittingForm(false);
        }
    };

    const handleConfirmToggleStatus = async () => {
        if (!toggleTarget) return;
        const nextActive = !toggleTarget.isActive;
        setTogglingStatus(true);
        try {
            await superAdminSubscriptionService.updateSubscriptionPlanStatus(
                toggleTarget.id,
                nextActive
            );
            showToast(
                `Subscription plan ${nextActive ? "activated" : "deactivated"} successfully`,
                "success"
            );
            setToggleTarget(null);
            await reloadPlans();
        } catch (err: unknown) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setTogglingStatus(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                        Subscription Plans
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Manage Admin subscription plans, INR pricing, duration, and active checkout availability.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() => {
                            void reloadPlans();
                        }}
                    >
                        <RefreshCw
                            className={cn(
                                "mr-1.5 h-3.5 w-3.5",
                                loading && "animate-spin"
                            )}
                        />
                        Refresh
                    </Button>
                    <Button type="button" size="sm" onClick={openCreateModal}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        Create Plan
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Plans
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                <Layers className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {plans.length}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Configured dynamically in MongoDB
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Active Plans
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {activeCount}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Available for approved Admin checkout
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Inactive Plans
                            </span>
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                <XCircle className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-2xl font-bold tracking-tight text-foreground">
                                {inactiveCount}
                            </span>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Hidden from new checkouts; historical snapshots retained
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter plans by name or code..."
                        className="h-9 w-full border-border bg-input pl-9 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                </div>
                <select
                    aria-label="Filter plans by status"
                    value={statusFilter}
                    onChange={(e) =>
                        setStatusFilter(e.target.value as PlanStatusFilter)
                    }
                    className="h-9 cursor-pointer rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                >
                    <option value="all">Status: All</option>
                    <option value="active">Active Only</option>
                    <option value="inactive">Inactive Only</option>
                </select>
            </div>

            {loading && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                        Loading subscription plans...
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
                            void reloadPlans();
                        }}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {!loading && !error && filteredPlans.length === 0 && (
                <div className="rounded-lg border border-border bg-card py-12 text-center">
                    <p className="text-sm text-muted-foreground">
                        No subscription plans match the current filters.
                    </p>
                </div>
            )}

            {!loading && !error && filteredPlans.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                    <Table>
                        <TableHeader className="bg-muted/40">
                            <TableRow className="border-border hover:bg-transparent">
                                <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Plan
                                </TableHead>
                                <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Price
                                </TableHead>
                                <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Duration
                                </TableHead>
                                <TableHead className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Active
                                </TableHead>
                                <TableHead className="hidden text-xs font-medium uppercase tracking-wider text-muted-foreground md:table-cell">
                                    Updated
                                </TableHead>
                                <TableHead className="text-right text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Actions
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-border">
                            {filteredPlans.map((plan) => (
                                <TableRow
                                    key={plan.id}
                                    className="border-border hover:bg-muted/30"
                                >
                                    <TableCell className="py-4">
                                        <div className="flex flex-col">
                                            <span className="font-medium text-foreground">
                                                {plan.name}
                                            </span>
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {plan.code}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-xs text-foreground">
                                        <div className="font-semibold">
                                            {formatPaiseToInr(plan.pricePaise)}
                                        </div>
                                        <div className="text-[11px] text-muted-foreground">
                                            {plan.pricePaise} paise ({plan.currency})
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-xs text-foreground">
                                        {plan.durationDays} days
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Switch
                                                checked={plan.isActive}
                                                onCheckedChange={() =>
                                                    setToggleTarget(plan)
                                                }
                                                aria-label={`Toggle ${plan.name} active status`}
                                            />
                                            <span
                                                className={cn(
                                                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                                    plan.isActive
                                                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                                        : "border-border bg-muted text-muted-foreground"
                                                )}
                                            >
                                                {plan.isActive ? "Active" : "Inactive"}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                                        {formatApplicationDate(plan.updatedAt)}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    void openDetailsModal(plan);
                                                }}
                                            >
                                                <Eye className="mr-1 h-3.5 w-3.5" />
                                                Details
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => openEditModal(plan)}
                                            >
                                                <Pencil className="mr-1 h-3.5 w-3.5" />
                                                Edit
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            <Dialog
                open={formMode !== null}
                onOpenChange={(open) => {
                    if (!open && !submittingForm) {
                        setFormMode(null);
                        setEditingPlan(null);
                        setFormError(null);
                    }
                }}
            >
                <DialogContent className="border-border bg-card text-foreground sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {formMode === "create"
                                ? "Create Admin Subscription Plan"
                                : "Edit Admin Subscription Plan"}
                        </DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                            {formMode === "create"
                                ? "Configure pricing in INR and integer duration days. Currency is fixed to INR."
                                : "Plan code and INR currency are immutable after creation."}
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleFormSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="plan-code" className="text-xs text-muted-foreground">
                                Plan Code
                            </Label>
                            <Input
                                id="plan-code"
                                value={formState.code}
                                disabled={formMode === "edit" || submittingForm}
                                onChange={(e) =>
                                    setFormState((prev) => ({
                                        ...prev,
                                        code: e.target.value,
                                    }))
                                }
                                placeholder="e.g. quarterly-pro"
                                className="border-border bg-input font-mono text-xs text-foreground"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                2-50 lowercase letters, numbers, or single hyphens.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="plan-name" className="text-xs text-muted-foreground">
                                Plan Name
                            </Label>
                            <Input
                                id="plan-name"
                                value={formState.name}
                                disabled={submittingForm}
                                onChange={(e) =>
                                    setFormState((prev) => ({
                                        ...prev,
                                        name: e.target.value,
                                    }))
                                }
                                placeholder="e.g. Quarterly Plan"
                                className="border-border bg-input text-xs text-foreground"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="plan-price-inr"
                                    className="text-xs text-muted-foreground"
                                >
                                    Price (INR)
                                </Label>
                                <Input
                                    id="plan-price-inr"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={formState.priceRupees}
                                    disabled={submittingForm}
                                    onChange={(e) =>
                                        setFormState((prev) => ({
                                            ...prev,
                                            priceRupees: e.target.value,
                                        }))
                                    }
                                    placeholder="999"
                                    className="border-border bg-input text-xs text-foreground"
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    {parsedPreviewPaise !== null
                                        ? `Stored as ${parsedPreviewPaise} paise (INR)`
                                        : "Positive integer paise"}
                                </p>
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="plan-duration-days"
                                    className="text-xs text-muted-foreground"
                                >
                                    Duration (Days)
                                </Label>
                                <Input
                                    id="plan-duration-days"
                                    type="number"
                                    min="1"
                                    max="36500"
                                    step="1"
                                    value={formState.durationDays}
                                    disabled={submittingForm}
                                    onChange={(e) =>
                                        setFormState((prev) => ({
                                            ...prev,
                                            durationDays: e.target.value,
                                        }))
                                    }
                                    placeholder="30"
                                    className="border-border bg-input text-xs text-foreground"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label
                                htmlFor="plan-description"
                                className="text-xs text-muted-foreground"
                            >
                                Description (Optional)
                            </Label>
                            <textarea
                                id="plan-description"
                                rows={3}
                                maxLength={500}
                                value={formState.description}
                                disabled={submittingForm}
                                onChange={(e) =>
                                    setFormState((prev) => ({
                                        ...prev,
                                        description: e.target.value,
                                    }))
                                }
                                placeholder="Describe what this Admin subscription plan provides..."
                                className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50"
                            />
                        </div>

                        {formMode === "create" && (
                            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                                <span className="text-xs text-foreground">
                                    Activate immediately for approved applicants
                                </span>
                                <Switch
                                    checked={formState.isActive}
                                    disabled={submittingForm}
                                    onCheckedChange={(checked) =>
                                        setFormState((prev) => ({
                                            ...prev,
                                            isActive: checked,
                                        }))
                                    }
                                />
                            </div>
                        )}

                        {formError && (
                            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                                {formError}
                            </p>
                        )}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={submittingForm}
                                onClick={() => {
                                    setFormMode(null);
                                    setEditingPlan(null);
                                }}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={submittingForm}>
                                {submittingForm && (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                )}
                                {formMode === "create" ? "Create Plan" : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={detailPlan !== null}
                onOpenChange={(open) => {
                    if (!open) setDetailPlan(null);
                }}
            >
                <DialogContent className="border-border bg-card text-foreground sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Subscription Plan Details</DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                            Read-only configuration and audit timestamps.
                        </DialogDescription>
                    </DialogHeader>

                    {detailPlan && (
                        <div className="space-y-3 text-xs">
                            {detailLoading && (
                                <p className="text-muted-foreground">
                                    Refreshing latest plan metadata...
                                </p>
                            )}
                            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                                <div>
                                    <p className="text-muted-foreground">Plan Name</p>
                                    <p className="font-medium text-foreground">
                                        {detailPlan.name}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Code</p>
                                    <p className="font-mono text-foreground">
                                        {detailPlan.code}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Price</p>
                                    <p className="font-semibold text-foreground">
                                        {formatPaiseToInr(detailPlan.pricePaise)} (
                                        {detailPlan.pricePaise} paise)
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Duration</p>
                                    <p className="text-foreground">
                                        {detailPlan.durationDays} days ({detailPlan.currency})
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Status</p>
                                    <p className="text-foreground">
                                        {detailPlan.isActive ? "Active" : "Inactive"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Created By</p>
                                    <p className="font-mono text-foreground">
                                        {detailPlan.createdBy ?? "System"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Created At</p>
                                    <p className="text-foreground">
                                        {formatApplicationDateTime(detailPlan.createdAt)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Updated At</p>
                                    <p className="text-foreground">
                                        {formatApplicationDateTime(detailPlan.updatedAt)}
                                    </p>
                                </div>
                            </div>
                            {detailPlan.description && (
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                    <p className="mb-1 text-muted-foreground">Description</p>
                                    <p className="text-foreground">
                                        {detailPlan.description}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDetailPlan(null)}
                        >
                            Close
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {toggleTarget && (
                <ConfirmActionModal
                    title={
                        toggleTarget.isActive
                            ? "Deactivate Subscription Plan?"
                            : "Activate Subscription Plan?"
                    }
                    message={
                        toggleTarget.isActive
                            ? `Deactivating "${toggleTarget.name}" (${toggleTarget.code}) hides it from new Admin checkouts. Existing subscriptions and pending checkouts keep their historical snapshots unaffected.`
                            : `Activating "${toggleTarget.name}" (${toggleTarget.code}) makes it available for approved Admin applicants.`
                    }
                    confirmLabel={
                        toggleTarget.isActive ? "Deactivate Plan" : "Activate Plan"
                    }
                    loading={togglingStatus}
                    onCancel={() => {
                        if (!togglingStatus) setToggleTarget(null);
                    }}
                    onConfirm={() => {
                        void handleConfirmToggleStatus();
                    }}
                />
            )}
        </div>
    );
};

export default SuperAdminSubscriptionPlansPage;
