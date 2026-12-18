import type React from "react";
import { useState } from "react";
import { AlertTriangle, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { adminReviewService } from "@/services/admin/adminReviewService";
import { REVIEW_MAX_MODERATION_REASON_LENGTH } from "@/types/review";
import { getReviewErrorMessage } from "@/utils/reviewFormat";

export type AdminReviewActionRequest =
    | {
          kind: "hide";
          reviewId: string;
          rating?: number;
          mechanicName?: string;
          associatedReportId?: string;
      }
    | {
          kind: "restore";
          reviewId: string;
          rating?: number;
          mechanicName?: string;
      }
    | {
          kind: "dismiss_report";
          reportId: string;
          reviewId: string;
      }
    | {
          kind: "resolve_report";
          reportId: string;
          reviewId: string;
      };

interface AdminReviewModerationModalProps {
    action: AdminReviewActionRequest | null;
    onClose: () => void;
    onCompleted: () => void;
    onConflictDetected?: () => void;
}

const ACTION_COPY: Record<
    AdminReviewActionRequest["kind"],
    {
        title: string;
        confirmLabel: string;
        notice: string;
        placeholder: string;
        destructive?: boolean;
    }
> = {
    hide: {
        title: "Hide Policy-Violating Review",
        confirmLabel: "Confirm Hide Review",
        notice:
            "Hiding this review removes it from public listings, excludes its rating from published statistics, and affects mechanic discovery ranking. The original review content and full audit history remain preserved.",
        placeholder:
            "Document the policy violation or factual basis for hiding this review...",
        destructive: true,
    },
    restore: {
        title: "Restore Published Review",
        confirmLabel: "Confirm Restore Review",
        notice:
            "Restoring makes this review publicly visible again, includes its original rating in published statistics, preserves audit history, does not reset the customer editing deadline, and does not reopen previously resolved reports.",
        placeholder:
            "Document why this review is eligible to be restored...",
    },
    dismiss_report: {
        title: "Dismiss Review Report",
        confirmLabel: "Dismiss Report",
        notice:
            "Dismissing this report marks it as reviewed with no action taken. The associated review remains unchanged and its rating summary is unaffected.",
        placeholder:
            "Explain why this report does not violate review guidelines...",
    },
    resolve_report: {
        title: "Resolve Report Against Hidden Review",
        confirmLabel: "Mark Action Taken",
        notice:
            "Resolves this open report as Action Taken for a review that is already hidden. The review will not be hidden again and no duplicate moderation history entry will be created.",
        placeholder:
            "Document why this report is covered by the existing moderation action...",
    },
};

function ModerationActionForm({
    action,
    onClose,
    onCompleted,
    onConflictDetected,
    isSubmitting,
    setIsSubmitting,
}: {
    action: AdminReviewActionRequest;
    onClose: () => void;
    onCompleted: () => void;
    onConflictDetected?: () => void;
    isSubmitting: boolean;
    setIsSubmitting: (next: boolean) => void;
}) {
    const { showToast } = useOptionalToast();
    const [reason, setReason] = useState("");
    const [formError, setFormError] = useState<string | null>(null);

    const copy = ACTION_COPY[action.kind];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        const trimmedReason = reason.trim();
        if (trimmedReason.length === 0) {
            setFormError("A moderation reason is mandatory.");
            return;
        }

        if (trimmedReason.length > REVIEW_MAX_MODERATION_REASON_LENGTH) {
            setFormError(
                `Reason cannot exceed ${REVIEW_MAX_MODERATION_REASON_LENGTH} characters.`
            );
            return;
        }

        try {
            setIsSubmitting(true);
            setFormError(null);

            if (action.kind === "hide") {
                await adminReviewService.hideReview(action.reviewId, {
                    reason: trimmedReason,
                    ...(action.associatedReportId
                        ? { associatedReportId: action.associatedReportId }
                        : {}),
                });
                showToast(
                    "Review hidden and mechanic rating summary updated.",
                    "success"
                );
            } else if (action.kind === "restore") {
                await adminReviewService.restoreReview(action.reviewId, {
                    reason: trimmedReason,
                });
                showToast("Review restored to published listings.", "success");
            } else if (action.kind === "dismiss_report") {
                await adminReviewService.dismissReport(action.reportId, {
                    reason: trimmedReason,
                });
                showToast("Review report dismissed.", "success");
            } else {
                await adminReviewService.resolveReport(action.reportId, {
                    reason: trimmedReason,
                });
                showToast("Report marked as action taken.", "success");
            }

            onCompleted();
            onClose();
        } catch (err) {
            const msg = getReviewErrorMessage(err);
            setFormError(msg);
            showToast(msg, "error");
            onConflictDetected?.();
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle>{copy.title}</DialogTitle>
                <DialogDescription>
                    Review ref #{action.reviewId.slice(-8).toUpperCase()}
                    {"reportId" in action
                        ? ` · Report ref #${action.reportId.slice(-8).toUpperCase()}`
                        : action.kind === "hide" && action.associatedReportId
                          ? ` · Linked Report #${action.associatedReportId.slice(-8).toUpperCase()}`
                          : ""}
                </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
                {(action.kind === "hide" || action.kind === "restore") &&
                    (action.mechanicName || action.rating !== undefined) && (
                        <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-foreground">
                                Mechanic: {action.mechanicName ?? "Mechanic"}
                            </span>
                            {action.rating !== undefined && (
                                <span className="font-semibold text-amber-400">
                                    Current rating: {action.rating}★
                                </span>
                            )}
                        </div>
                    )}

                <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2.5 text-xs text-muted-foreground">
                    <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                    <span>{copy.notice}</span>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="admin-moderation-reason" className="text-xs font-semibold">
                            Mandatory Reason <span className="text-destructive">*</span>
                        </Label>
                        <span className="text-[11px] font-mono text-muted-foreground">
                            {reason.trim().length}/{REVIEW_MAX_MODERATION_REASON_LENGTH}
                        </span>
                    </div>
                    <textarea
                        id="admin-moderation-reason"
                        rows={4}
                        maxLength={REVIEW_MAX_MODERATION_REASON_LENGTH}
                        disabled={isSubmitting}
                        value={reason}
                        onChange={(e) => {
                            setReason(e.target.value);
                            if (formError) setFormError(null);
                        }}
                        placeholder={copy.placeholder}
                        className="w-full rounded-xl border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                    />
                </div>

                {formError && (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{formError}</span>
                    </div>
                )}

                <DialogFooter className="gap-2 pt-1">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant={copy.destructive ? "destructive" : "default"}
                        disabled={isSubmitting}
                    >
                        {isSubmitting && (
                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        )}
                        {copy.confirmLabel}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

export function AdminReviewModerationModal({
    action,
    onClose,
    onCompleted,
    onConflictDetected,
}: AdminReviewModerationModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (!action) {
        return null;
    }

    const actionKey =
        "reportId" in action
            ? `${action.kind}:${action.reportId}`
            : `${action.kind}:${action.reviewId}:${action.kind === "hide" ? action.associatedReportId ?? "" : ""}`;

    return (
        <Dialog open={true} onOpenChange={(next) => !next && !isSubmitting && onClose()}>
            <DialogContent className="sm:max-w-lg border border-border bg-card text-foreground">
                <ModerationActionForm
                    key={actionKey}
                    action={action}
                    onClose={onClose}
                    onCompleted={onCompleted}
                    onConflictDetected={onConflictDetected}
                    isSubmitting={isSubmitting}
                    setIsSubmitting={setIsSubmitting}
                />
            </DialogContent>
        </Dialog>
    );
}
