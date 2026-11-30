import React from "react";
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    CreditCard,
    Info,
    Loader2,
    Mail,
    UserRound,
    XCircle,
} from "lucide-react";

import { BankVerificationHistoryTimeline } from "@/components/common/BankVerificationHistoryTimeline";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import type { AdminBankSubmissionDetail } from "@/types/admin/adminBank";
import {
    BANK_STATUS_META,
    formatBankDateTime,
} from "@/utils/mechanicBankValidation";
import type { AdminBankActionType } from "./AdminBankActionModals";

interface AdminBankVerificationDialogProps {
    open: boolean;
    loading: boolean;
    actionLoading: boolean;
    error: string | null;
    detail: AdminBankSubmissionDetail | null;
    onOpenChange: (open: boolean) => void;
    onTriggerAction: (action: Exclude<AdminBankActionType, null>) => void;
}

export const AdminBankVerificationDialog: React.FC<
    AdminBankVerificationDialogProps
> = ({
    open,
    loading,
    actionLoading,
    error,
    detail,
    onOpenChange,
    onTriggerAction,
}) => {
    const statusMeta = detail ? BANK_STATUS_META[detail.status] : null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto border border-border bg-card text-foreground sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Bank Verification Details</DialogTitle>
                    <DialogDescription>
                        Review masked mechanic payout details, remarks, and the
                        full verification audit trail.
                    </DialogDescription>
                </DialogHeader>

                {loading && (
                    <div className="flex items-center justify-center gap-2.5 py-12 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span>Loading submission details...</span>
                    </div>
                )}

                {!loading && error && (
                    <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-red-300">
                        {error}
                    </div>
                )}

                {!loading && !error && detail && statusMeta && (
                    <div className="space-y-5 text-xs">
                        {/* Status Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/50 p-3.5">
                            <div className="space-y-0.5">
                                <p className="font-semibold text-foreground">
                                    {detail.mechanicName}
                                </p>
                                <p className="flex items-center gap-1.5 text-muted-foreground">
                                    <Mail className="h-3 w-3" />
                                    {detail.mechanicEmail || "No email"}
                                </p>
                            </div>
                            <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClassName}`}
                            >
                                {statusMeta.label}
                            </span>
                        </div>

                        {/* Internal RoadAssist Verification Notice */}
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-200">
                            <Info className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{detail.verificationNotice}</span>
                        </div>

                        {/* Bank Fields Grid */}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    Account Holder Name
                                </p>
                                <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                                    <UserRound className="h-3.5 w-3.5 text-muted-foreground" />
                                    {detail.accountHolderName}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    Bank Name
                                </p>
                                <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
                                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                                    {detail.bankName}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    Masked Account Number
                                </p>
                                <p className="mt-1 flex items-center gap-1.5 font-mono font-semibold text-foreground">
                                    <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                                    {detail.maskedAccountNumber}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    IFSC Code
                                </p>
                                <p className="mt-1 font-mono font-medium text-foreground">
                                    {detail.ifscCode}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    UPI ID
                                </p>
                                <p className="mt-1 font-medium text-foreground">
                                    {detail.upiId ?? "Not provided"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-border bg-secondary/40 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    Submitted / Last Reviewed
                                </p>
                                <p className="mt-1 font-medium text-foreground">
                                    Submitted:{" "}
                                    {formatBankDateTime(
                                        detail.updatedAt ?? detail.createdAt
                                    )}
                                </p>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    Reviewed:{" "}
                                    {formatBankDateTime(detail.reviewedAt)}
                                </p>
                            </div>
                        </div>

                        {detail.rejectionReason && (
                            <div className="rounded-xl border border-border bg-secondary/50 p-3.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Latest Admin Remarks
                                </p>
                                <p className="mt-1 text-xs text-foreground">
                                    {detail.rejectionReason}
                                </p>
                            </div>
                        )}

                        {/* Verification History */}
                        <div className="space-y-2.5">
                            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Verification History (
                                {detail.verificationHistory.length})
                            </h3>
                            <BankVerificationHistoryTimeline
                                history={detail.verificationHistory}
                            />
                        </div>
                    </div>
                )}

                <DialogFooter className="mt-2 flex-wrap gap-2 border-border bg-secondary/40">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={actionLoading}
                        onClick={() => onOpenChange(false)}
                    >
                        Close
                    </Button>

                    {detail && !loading && (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={actionLoading}
                                onClick={() =>
                                    onTriggerAction("request_corrections")
                                }
                            >
                                <AlertTriangle className="mr-1.5 h-3.5 w-3.5 text-amber-400" />
                                Request Corrections
                            </Button>

                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={actionLoading}
                                onClick={() => onTriggerAction("reject")}
                            >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Reject
                            </Button>

                            {detail.status !== "approved" && (
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={actionLoading}
                                    onClick={() => onTriggerAction("approve")}
                                >
                                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                    Approve
                                </Button>
                            )}
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

