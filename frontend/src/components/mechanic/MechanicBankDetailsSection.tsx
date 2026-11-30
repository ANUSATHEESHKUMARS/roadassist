import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    Clock,
    CreditCard,
    Eye,
    EyeOff,
    Info,
    Landmark,
    Loader2,
    Pencil,
    RefreshCw,
    ShieldAlert,
    XCircle,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { BankVerificationHistoryTimeline } from "@/components/common/BankVerificationHistoryTimeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { mechanicBankService } from "@/services/mechanic/mechanicBankService";
import type {
    BankVerificationStatus,
    MechanicBankFormValues,
    MechanicBankValidationErrors,
    SafeMechanicBankAccount,
    UpsertMechanicBankPayload,
} from "@/types/mechanic/mechanicBank";
import {
    BANK_STATUS_META,
    formatBankDateTime,
    validateMechanicBankForm,
} from "@/utils/mechanicBankValidation";

const INITIAL_FORM_VALUES: MechanicBankFormValues = {
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    confirmAccountNumber: "",
    ifscCode: "",
    upiId: "",
};

const STATUS_ICON_MAP: Record<BankVerificationStatus, React.ReactNode> = {
    pending: <Clock className="mt-0.5 h-4 w-4 shrink-0" />,
    approved: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />,
    rejected: <XCircle className="mt-0.5 h-4 w-4 shrink-0" />,
    changes_requested: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />,
};

export const MechanicBankDetailsSection: React.FC = () => {
    const { showToast } = useToast();

    const [bankAccount, setBankAccount] =
        useState<SafeMechanicBankAccount | null>(null);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState<string | null>(null);

    const [isEditing, setIsEditing] = useState(false);
    const [formValues, setFormValues] =
        useState<MechanicBankFormValues>(INITIAL_FORM_VALUES);
    const [fieldErrors, setFieldErrors] =
        useState<MechanicBankValidationErrors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [showAccountNumber, setShowAccountNumber] = useState(false);
    const [pendingReverifyPayload, setPendingReverifyPayload] =
        useState<UpsertMechanicBankPayload | null>(null);

    const loadBankDetails = useCallback(async () => {
        try {
            setLoading(true);
            setFetchError(null);
            const data = await mechanicBankService.getMyBankDetails();
            setBankAccount(data);
            setIsEditing(!data);
            if (data) {
                setFormValues({
                    accountHolderName: data.accountHolderName,
                    bankName: data.bankName,
                    accountNumber: "",
                    confirmAccountNumber: "",
                    ifscCode: data.ifscCode,
                    upiId: data.upiId ?? "",
                });
            } else {
                setFormValues(INITIAL_FORM_VALUES);
            }
        } catch (error) {
            setFetchError(getApiErrorMessage(error));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        mechanicBankService
            .getMyBankDetails()
            .then((data) => {
                if (!active) return;
                setBankAccount(data);
                setFetchError(null);
                setIsEditing(!data);
                if (data) {
                    setFormValues({
                        accountHolderName: data.accountHolderName,
                        bankName: data.bankName,
                        accountNumber: "",
                        confirmAccountNumber: "",
                        ifscCode: data.ifscCode,
                        upiId: data.upiId ?? "",
                    });
                } else {
                    setFormValues(INITIAL_FORM_VALUES);
                }
            })
            .catch((error) => {
                if (!active) return;
                setFetchError(getApiErrorMessage(error));
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const handleFieldChange = (
        field: keyof MechanicBankFormValues,
        value: string
    ) => {
        const nextValue =
            field === "ifscCode"
                ? value.toUpperCase()
                : field === "accountNumber" || field === "confirmAccountNumber"
                  ? value.replace(/[^\d]/g, "")
                  : value;

        setFormValues((prev) => ({
            ...prev,
            [field]: nextValue,
        }));

        setFieldErrors((prev) => {
            if (!prev[field]) return prev;
            const copy = { ...prev };
            delete copy[field];
            return copy;
        });
        setSubmitError(null);
    };

    const startEditing = () => {
        if (bankAccount) {
            setFormValues({
                accountHolderName: bankAccount.accountHolderName,
                bankName: bankAccount.bankName,
                accountNumber: "",
                confirmAccountNumber: "",
                ifscCode: bankAccount.ifscCode,
                upiId: bankAccount.upiId ?? "",
            });
        }
        setFieldErrors({});
        setSubmitError(null);
        setShowAccountNumber(false);
        setIsEditing(true);
    };

    const cancelEditing = () => {
        setFieldErrors({});
        setSubmitError(null);
        setShowAccountNumber(false);
        setFormValues((prev) => ({
            ...prev,
            accountNumber: "",
            confirmAccountNumber: "",
        }));
        setIsEditing(false);
    };

    const performPersist = async (payload: UpsertMechanicBankPayload) => {
        try {
            setIsSubmitting(true);
            setSubmitError(null);

            const saved = bankAccount
                ? await mechanicBankService.updateBankDetails(payload)
                : await mechanicBankService.submitBankDetails(payload);

            setBankAccount(saved);
            setIsEditing(false);
            setPendingReverifyPayload(null);
            setShowAccountNumber(false);
            setFormValues({
                accountHolderName: saved.accountHolderName,
                bankName: saved.bankName,
                accountNumber: "",
                confirmAccountNumber: "",
                ifscCode: saved.ifscCode,
                upiId: saved.upiId ?? "",
            });

            showToast(
                bankAccount
                    ? "Bank details updated and submitted for admin verification."
                    : "Bank details submitted and pending admin verification.",
                "success"
            );
        } catch (error) {
            const message = getApiErrorMessage(error);
            setSubmitError(message);
            showToast(message, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const validation = validateMechanicBankForm(formValues);
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            return;
        }

        if (bankAccount?.status === "approved") {
            setPendingReverifyPayload(validation.normalizedPayload);
            return;
        }

        await performPersist(validation.normalizedPayload);
    };

    if (loading) {
        return (
            <Card className="border-border bg-card">
                <CardContent className="flex items-center justify-center gap-3 py-12 text-sm text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span>Loading your bank verification details...</span>
                </CardContent>
            </Card>
        );
    }

    if (fetchError) {
        return (
            <Card className="border-destructive/30 bg-card">
                <CardContent className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                        <div>
                            <p className="text-sm font-semibold text-foreground">
                                Could not load bank details
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {fetchError}
                            </p>
                        </div>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void loadBankDetails()}
                    >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Retry
                    </Button>
                </CardContent>
            </Card>
        );
    }

    const statusMeta = bankAccount
        ? BANK_STATUS_META[bankAccount.status]
        : null;

    return (
        <div className="space-y-6">
            <Card className="border-border bg-card">
                <CardContent className="space-y-6 pt-6">
                    {/* Section Header */}
                    <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
                        <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                <Landmark className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-semibold text-foreground">
                                    Bank Account &amp; Payout Details
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Submit your settlement bank account for Admin
                                    review ahead of RazorpayX payout onboarding.
                                </p>
                            </div>
                        </div>

                        {bankAccount && !isEditing && (
                            <Button
                                type="button"
                                variant={
                                    bankAccount.status === "rejected" ||
                                    bankAccount.status === "changes_requested"
                                        ? "default"
                                        : "outline"
                                }
                                size="sm"
                                onClick={startEditing}
                            >
                                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                                {bankAccount.status === "approved"
                                    ? "Update Bank Details"
                                    : bankAccount.status === "pending"
                                      ? "Edit Submission"
                                      : "Update & Resubmit"}
                            </Button>
                        )}
                    </div>

                    {/* Verification Status Banner */}
                    {bankAccount && statusMeta && (
                        <div
                            role="status"
                            className={`rounded-xl border p-4 text-xs ${statusMeta.bannerClassName}`}
                        >
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                                <div className="flex items-start gap-2.5">
                                    {STATUS_ICON_MAP[bankAccount.status]}
                                    <div className="space-y-1">
                                        <p className="font-semibold">
                                            Status: {statusMeta.label}
                                        </p>
                                        <p className="opacity-90">
                                            {statusMeta.mechanicMessage}
                                        </p>
                                    </div>
                                </div>
                                <span
                                    className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClassName}`}
                                >
                                    {statusMeta.label}
                                </span>
                            </div>

                            {bankAccount.rejectionReason && (
                                <div className="mt-3 rounded-lg border border-border/60 bg-background/60 p-3 text-foreground">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                        Admin Feedback
                                    </p>
                                    <p className="mt-1 text-xs">
                                        {bankAccount.rejectionReason}
                                    </p>
                                </div>
                            )}

                            <div className="mt-3 flex items-start gap-2 border-t border-current/15 pt-2.5 text-[11px] opacity-85">
                                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{bankAccount.verificationNotice}</span>
                            </div>
                        </div>
                    )}

                    {/* Empty State Banner when no account exists yet */}
                    {!bankAccount && (
                        <div className="rounded-xl border border-border bg-secondary/50 p-4 text-xs text-muted-foreground">
                            <p className="font-medium text-foreground">
                                No bank account linked yet
                            </p>
                            <p className="mt-1">
                                Add your active bank account below. Your account
                                number is encrypted with AES-256-GCM before
                                storage and masked on every screen after saving.
                            </p>
                        </div>
                    )}

                    {/* Masked Summary View */}
                    {bankAccount && !isEditing && (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    Account Holder Name
                                </p>
                                <p className="mt-1 text-sm font-medium text-foreground">
                                    {bankAccount.accountHolderName}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    Bank Name
                                </p>
                                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                                    {bankAccount.bankName}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    Account Number (Masked)
                                </p>
                                <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold text-foreground">
                                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                                    {bankAccount.maskedAccountNumber}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    IFSC Code
                                </p>
                                <p className="mt-1 font-mono text-sm font-medium text-foreground">
                                    {bankAccount.ifscCode}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    UPI ID (Optional)
                                </p>
                                <p className="mt-1 text-sm font-medium text-foreground">
                                    {bankAccount.upiId ?? "Not provided"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                                <p className="text-[11px] text-muted-foreground">
                                    Submitted / Last Reviewed
                                </p>
                                <p className="mt-1 text-xs font-medium text-foreground">
                                    Submitted:{" "}
                                    {formatBankDateTime(
                                        bankAccount.updatedAt ??
                                            bankAccount.createdAt
                                    )}
                                </p>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    Reviewed:{" "}
                                    {formatBankDateTime(bankAccount.reviewedAt)}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Create / Edit Bank Details Form */}
                    {isEditing && (
                        <form onSubmit={handleFormSubmit} className="space-y-5">
                            {bankAccount?.status === "approved" && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>
                                        Updating your approved bank account will
                                        invalidate your current approval and
                                        require fresh Admin verification before
                                        payouts can use the new account.
                                    </span>
                                </div>
                            )}

                            {bankAccount?.status === "pending" && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/50 p-3.5 text-xs text-muted-foreground">
                                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                    <span>
                                        Your submission is currently pending
                                        review. Saving changes replaces your
                                        pending details and keeps the status in
                                        Pending Review.
                                    </span>
                                </div>
                            )}

                            {submitError && (
                                <div
                                    role="alert"
                                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-red-300"
                                >
                                    {submitError}
                                </div>
                            )}

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-holder-name">
                                        Account Holder Name *
                                    </Label>
                                    <Input
                                        id="bank-holder-name"
                                        placeholder="e.g., Rajesh Kumar"
                                        value={formValues.accountHolderName}
                                        onChange={(e) =>
                                            handleFieldChange(
                                                "accountHolderName",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            fieldErrors.accountHolderName
                                        )}
                                        disabled={isSubmitting}
                                    />
                                    {fieldErrors.accountHolderName && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.accountHolderName}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-name">
                                        Bank Name *
                                    </Label>
                                    <Input
                                        id="bank-name"
                                        placeholder="e.g., State Bank of India"
                                        value={formValues.bankName}
                                        onChange={(e) =>
                                            handleFieldChange(
                                                "bankName",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            fieldErrors.bankName
                                        )}
                                        disabled={isSubmitting}
                                    />
                                    {fieldErrors.bankName && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.bankName}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-account-number">
                                        Account Number *
                                    </Label>
                                    <div className="relative">
                                        <Input
                                            id="bank-account-number"
                                            type={
                                                showAccountNumber
                                                    ? "text"
                                                    : "password"
                                            }
                                            inputMode="numeric"
                                            autoComplete="off"
                                            placeholder="Enter 9 to 18 digit account number"
                                            value={formValues.accountNumber}
                                            onChange={(e) =>
                                                handleFieldChange(
                                                    "accountNumber",
                                                    e.target.value
                                                )
                                            }
                                            aria-invalid={Boolean(
                                                fieldErrors.accountNumber
                                            )}
                                            disabled={isSubmitting}
                                            className="pr-9 font-mono"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setShowAccountNumber(
                                                    (prev) => !prev
                                                )
                                            }
                                            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                            aria-label={
                                                showAccountNumber
                                                    ? "Hide account number"
                                                    : "Show account number"
                                            }
                                        >
                                            {showAccountNumber ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                    {fieldErrors.accountNumber && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.accountNumber}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-confirm-account-number">
                                        Confirm Account Number *
                                    </Label>
                                    <Input
                                        id="bank-confirm-account-number"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        placeholder="Re-enter account number"
                                        value={formValues.confirmAccountNumber}
                                        onChange={(e) =>
                                            handleFieldChange(
                                                "confirmAccountNumber",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            fieldErrors.confirmAccountNumber
                                        )}
                                        disabled={isSubmitting}
                                        className="font-mono"
                                    />
                                    {fieldErrors.confirmAccountNumber && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.confirmAccountNumber}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-ifsc">
                                        IFSC Code *
                                    </Label>
                                    <Input
                                        id="bank-ifsc"
                                        maxLength={11}
                                        placeholder="e.g., SBIN0001234"
                                        value={formValues.ifscCode}
                                        onChange={(e) =>
                                            handleFieldChange(
                                                "ifscCode",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            fieldErrors.ifscCode
                                        )}
                                        disabled={isSubmitting}
                                        className="font-mono uppercase"
                                    />
                                    {fieldErrors.ifscCode && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.ifscCode}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="bank-upi">
                                        UPI ID (Optional)
                                    </Label>
                                    <Input
                                        id="bank-upi"
                                        placeholder="e.g., name@oksbi"
                                        value={formValues.upiId}
                                        onChange={(e) =>
                                            handleFieldChange(
                                                "upiId",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            fieldErrors.upiId
                                        )}
                                        disabled={isSubmitting}
                                    />
                                    {fieldErrors.upiId && (
                                        <p className="text-[11px] text-red-400">
                                            {fieldErrors.upiId}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
                                {bankAccount && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={cancelEditing}
                                        disabled={isSubmitting}
                                    >
                                        Cancel
                                    </Button>
                                )}
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && (
                                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                    )}
                                    {bankAccount
                                        ? "Save & Submit for Verification"
                                        : "Submit Bank Details"}
                                </Button>
                            </div>
                        </form>
                    )}

                    {/* Verification History Timeline */}
                    {bankAccount && (
                        <div className="space-y-3 border-t border-border pt-5">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Verification History
                            </h3>
                            <BankVerificationHistoryTimeline
                                history={bankAccount.verificationHistory}
                            />
                        </div>
                    )}
                </CardContent>
            </Card>

            {pendingReverifyPayload && (
                <ConfirmActionModal
                    title="Replace Approved Bank Details?"
                    message="Your current bank account is approved. Replacing it will remove the existing approval and reset your status to Pending Review until an Admin approves the updated details."
                    confirmLabel="Confirm & Resubmit"
                    loading={isSubmitting}
                    onCancel={() => setPendingReverifyPayload(null)}
                    onConfirm={() => {
                        void performPersist(pendingReverifyPayload);
                    }}
                />
            )}
        </div>
    );
};
