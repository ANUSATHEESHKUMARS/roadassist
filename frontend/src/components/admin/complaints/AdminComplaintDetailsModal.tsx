import { useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Loader2,
    MessageSquareReply,
    ShieldAlert,
    UserCheck,
    X,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { ComplaintEvidenceGallery } from "@/components/complaint/ComplaintEvidenceGallery";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { complaintService } from "@/services/complaint/complaintService";
import {
    COMPLAINT_CATEGORY_LABELS,
    COMPLAINT_STATUS_META,
    DISCIPLINARY_ACTION_LABELS,
    OPERATIONAL_STATUS_META,
    type AdminComplaintDetail,
    type ComplaintDecision,
    type ResolveComplaintResponse,
} from "@/types/complaint";

function formatDateTime(iso?: string): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }).format(d);
}

interface AdminComplaintDetailsModalProps {
    detail: AdminComplaintDetail | null;
    onClose: () => void;
    onUpdated: (updated: AdminComplaintDetail) => void;
}

export function AdminComplaintDetailsModal({
    detail,
    onClose,
    onUpdated,
}: AdminComplaintDetailsModalProps) {
    const { showToast } = useToast();
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [responseNote, setResponseNote] = useState("");
    const [decisionReason, setDecisionReason] = useState("");
    const [pendingDecision, setPendingDecision] =
        useState<ComplaintDecision | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [resolutionBanner, setResolutionBanner] =
        useState<ResolveComplaintResponse | null>(null);

    if (!detail) return null;

    const isResolved =
        detail.status === "substantiated" || detail.status === "dismissed";
    const statusMeta = COMPLAINT_STATUS_META[detail.status];
    const opMeta =
        OPERATIONAL_STATUS_META[detail.mechanic.effectiveOperationalStatus];

    const handleClaim = async () => {
        setBusyAction("claim");
        try {
            const updated = await complaintService.claimAdminComplaint(detail.id);
            onUpdated(updated);
            showToast("Investigation claimed.", "success");
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
        } finally {
            setBusyAction(null);
        }
    };

    const handleRequestResponse = async () => {
        setBusyAction("request-response");
        try {
            const updated = await complaintService.requestMechanicResponse(
                detail.id,
                responseNote.trim() || undefined
            );
            setResponseNote("");
            onUpdated(updated);
            showToast("Mechanic response requested.", "success");
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
        } finally {
            setBusyAction(null);
        }
    };

    const handleOpenConfirm = (decision: ComplaintDecision) => {
        if (decisionReason.trim().length < 5) {
            showToast(
                "Please enter an investigation decision reason (at least 5 characters).",
                "error"
            );
            return;
        }
        setPendingDecision(decision);
        setConfirmOpen(true);
    };

    const handleConfirmResolve = async () => {
        if (!pendingDecision) return;
        setBusyAction("resolve");
        try {
            const result = await complaintService.resolveAdminComplaint(
                detail.id,
                {
                    decision: pendingDecision,
                    reason: decisionReason.trim(),
                }
            );
            setConfirmOpen(false);
            setPendingDecision(null);
            setDecisionReason("");
            setResolutionBanner(result);
            onUpdated(result.complaint);
            showToast(
                result.committedAction
                    ? `Complaint substantiated · ${DISCIPLINARY_ACTION_LABELS[result.committedAction]} committed.`
                    : "Complaint dismissed cleanly.",
                "success"
            );
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
        } finally {
            setBusyAction(null);
        }
    };

    return (
        <>
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-complaint-detail-title"
            >
                <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
                    {/* Header */}
                    <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-6 py-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2
                                    id="admin-complaint-detail-title"
                                    className="font-mono text-base font-bold text-foreground"
                                >
                                    {detail.complaintRef}
                                </h2>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                                >
                                    {statusMeta.label}
                                </span>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${opMeta.badgeClass}`}
                                >
                                    Mechanic: {opMeta.label}
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {COMPLAINT_CATEGORY_LABELS[detail.category]} ·{" "}
                                <span className="capitalize">
                                    {detail.serviceType}
                                </span>{" "}
                                · Submitted {formatDateTime(detail.createdAt)}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            aria-label="Close complaint investigation dialog"
                        >
                            <X className="size-4" />
                        </button>
                    </div>

                    <div className="space-y-5 p-6 text-xs">
                        {resolutionBanner && (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-300">
                                <p className="font-semibold">
                                    Resolution Committed Successfully
                                </p>
                                <p className="mt-1">
                                    {resolutionBanner.committedAction
                                        ? `Action Applied: ${DISCIPLINARY_ACTION_LABELS[resolutionBanner.committedAction]} (Verified Violation #${resolutionBanner.committedViolationNumber}) · Operational Status: ${resolutionBanner.mechanicOperationalStatus}`
                                        : "Complaint dismissed with zero violation increment."}
                                </p>
                            </div>
                        )}

                        {/* Customer, Mechanic, Service & Payment Grid */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Customer Details
                                </p>
                                <p className="font-semibold text-foreground">
                                    {detail.customer.fullName}
                                </p>
                                <p className="text-muted-foreground">
                                    {detail.customer.email}
                                </p>
                                {detail.customer.phoneNumber && (
                                    <p className="text-muted-foreground">
                                        {detail.customer.phoneNumber}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Mechanic Disciplinary Profile
                                </p>
                                <p className="font-semibold text-foreground">
                                    {detail.mechanic.fullName} (
                                    {detail.mechanic.violationCount} verified
                                    violations)
                                </p>
                                <p className="text-muted-foreground">
                                    {detail.mechanic.email}
                                </p>
                                {detail.mechanic.suspendedUntil && (
                                    <p className="text-amber-400">
                                        Suspended until:{" "}
                                        {formatDateTime(
                                            detail.mechanic.suspendedUntil
                                        )}
                                    </p>
                                )}
                                {detail.mechanic.bannedAt && (
                                    <p className="text-destructive">
                                        Permanently banned on{" "}
                                        {formatDateTime(
                                            detail.mechanic.bannedAt
                                        )}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Original Service
                                </p>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                    ID: {detail.originalServiceId}
                                </p>
                                {detail.serviceDetails ? (
                                    <>
                                        <p className="font-semibold text-foreground">
                                            {
                                                detail.serviceDetails
                                                    .titleOrServiceType
                                            }
                                        </p>
                                        <p className="text-muted-foreground capitalize">
                                            Status:{" "}
                                            {detail.serviceDetails.status.replace(
                                                "_",
                                                " "
                                            )}
                                        </p>
                                        {detail.serviceDetails.address && (
                                            <p className="text-muted-foreground">
                                                {detail.serviceDetails.address}
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <p className="text-muted-foreground">
                                        Service metadata unavailable
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Payment Summary (Read-Only)
                                </p>
                                {detail.paymentSummary ? (
                                    <>
                                        <p className="font-semibold text-foreground">
                                            ₹{detail.paymentSummary.amount}{" "}
                                            {detail.paymentSummary.currency}
                                        </p>
                                        <p className="capitalize text-muted-foreground">
                                            Status:{" "}
                                            {detail.paymentSummary.status.replace(
                                                "_",
                                                " "
                                            )}
                                        </p>
                                        {detail.paymentSummary.paidAt && (
                                            <p className="text-muted-foreground">
                                                Paid:{" "}
                                                {formatDateTime(
                                                    detail.paymentSummary.paidAt
                                                )}
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <p className="text-muted-foreground">
                                        No payment recorded for this service.
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Customer Complaint & Private Evidence */}
                        <div className="space-y-3 rounded-lg border border-border p-4">
                            <p className="font-semibold text-foreground">
                                Customer Complaint Description
                            </p>
                            <p className="whitespace-pre-line rounded-lg bg-muted/20 p-3 text-foreground">
                                {detail.description}
                            </p>

                            <div>
                                <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                                    Customer Private Evidence
                                </p>
                                <ComplaintEvidenceGallery
                                    attachments={detail.customerEvidence}
                                    emptyText="Customer did not upload evidence files."
                                />
                            </div>
                        </div>

                        {/* Mechanic Response & Evidence */}
                        <div className="space-y-3 rounded-lg border border-border p-4">
                            <div className="flex items-center justify-between">
                                <p className="font-semibold text-foreground">
                                    Mechanic Explanation &amp; Evidence
                                </p>
                                {detail.mechanicRespondedAt && (
                                    <span className="text-[11px] text-muted-foreground">
                                        Submitted{" "}
                                        {formatDateTime(
                                            detail.mechanicRespondedAt
                                        )}
                                    </span>
                                )}
                            </div>

                            {detail.responseRequestNote && (
                                <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                                    Admin Request Note:{" "}
                                    {detail.responseRequestNote}
                                </p>
                            )}

                            {detail.mechanicResponse ? (
                                <>
                                    <p className="whitespace-pre-line rounded-lg bg-muted/20 p-3 text-foreground">
                                        {detail.mechanicResponse}
                                    </p>
                                    <ComplaintEvidenceGallery
                                        attachments={detail.mechanicEvidence}
                                        emptyText="Mechanic did not attach supporting files."
                                    />
                                </>
                            ) : (
                                <p className="text-muted-foreground">
                                    No mechanic response submitted yet.
                                </p>
                            )}
                        </div>

                        {/* Prior Verified Violations */}
                        <div className="space-y-2 rounded-lg border border-border p-4">
                            <p className="font-semibold text-foreground">
                                Prior Verified Violations (
                                {detail.previousViolations.length})
                            </p>
                            {detail.previousViolations.length === 0 ? (
                                <p className="text-muted-foreground">
                                    No previous verified violations recorded against this mechanic.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {detail.previousViolations.map((v) => (
                                        <div
                                            key={v.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-2"
                                        >
                                            <div>
                                                <span className="font-mono font-semibold text-foreground">
                                                    {v.complaintRef}
                                                </span>{" "}
                                                · Violation #{v.violationNumber} ·{" "}
                                                {
                                                    COMPLAINT_CATEGORY_LABELS[
                                                        v.category
                                                    ]
                                                }
                                            </div>
                                            <span className="font-semibold text-primary">
                                                {
                                                    DISCIPLINARY_ACTION_LABELS[
                                                        v.disciplinaryAction
                                                    ]
                                                }
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Investigation & Resolution Controls */}
                        {!isResolved ? (
                            <div className="space-y-4 rounded-lg border border-primary/20 bg-primary/5 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="font-semibold text-foreground">
                                            Backend Policy Preview (If Verified)
                                        </p>
                                        <p className="text-xs text-primary">
                                            Violation #
                                            {
                                                detail.recommendedAction
                                                    .nextViolationNumber
                                            }{" "}
                                            →{" "}
                                            {
                                                DISCIPLINARY_ACTION_LABELS[
                                                    detail.recommendedAction
                                                        .action
                                                ]
                                            }
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            {
                                                detail.recommendedAction
                                                    .consequenceDescription
                                            }
                                        </p>
                                    </div>

                                    {(!detail.assignedAdminId ||
                                        detail.status === "pending") && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => void handleClaim()}
                                            disabled={busyAction !== null}
                                            className="gap-1.5"
                                        >
                                            {busyAction === "claim" ? (
                                                <Loader2 className="size-3.5 animate-spin" />
                                            ) : (
                                                <UserCheck className="size-3.5" />
                                            )}
                                            Start Investigation
                                        </Button>
                                    )}
                                </div>

                                {detail.status !==
                                    "awaiting_mechanic_response" && (
                                    <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row">
                                        <input
                                            type="text"
                                            value={responseNote}
                                            onChange={(e) =>
                                                setResponseNote(e.target.value)
                                            }
                                            placeholder="Optional note to mechanic requesting explanation..."
                                            disabled={busyAction !== null}
                                            className="h-9 flex-1 rounded-lg border border-border bg-input px-3 text-xs text-foreground placeholder:text-muted-foreground"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                void handleRequestResponse()
                                            }
                                            disabled={busyAction !== null}
                                            className="gap-1.5"
                                        >
                                            {busyAction ===
                                            "request-response" ? (
                                                <Loader2 className="size-3.5 animate-spin" />
                                            ) : (
                                                <MessageSquareReply className="size-3.5" />
                                            )}
                                            Request Mechanic Response
                                        </Button>
                                    </div>
                                )}

                                <div className="space-y-2 border-t border-border/60 pt-3">
                                    <label
                                        htmlFor="admin-decision-reason"
                                        className="block font-medium text-foreground"
                                    >
                                        Mandatory Investigation Decision Reason
                                    </label>
                                    <textarea
                                        id="admin-decision-reason"
                                        rows={3}
                                        value={decisionReason}
                                        onChange={(e) =>
                                            setDecisionReason(e.target.value)
                                        }
                                        disabled={busyAction !== null}
                                        placeholder="Summarize the verified facts, evidence reviewed, and justification for your final decision..."
                                        className="w-full rounded-lg border border-border bg-input p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                        maxLength={1000}
                                    />

                                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={busyAction !== null}
                                            onClick={() =>
                                                handleOpenConfirm("dismissed")
                                            }
                                            className="gap-1.5"
                                        >
                                            <CheckCircle2 className="size-3.5" />
                                            Dismiss Complaint
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="sm"
                                            disabled={busyAction !== null}
                                            onClick={() =>
                                                handleOpenConfirm(
                                                    "substantiated"
                                                )
                                            }
                                            className="gap-1.5"
                                        >
                                            <ShieldAlert className="size-3.5" />
                                            Verify &amp; Apply Disciplinary Policy
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-4">
                                <p className="font-semibold text-foreground">
                                    Final Investigation Resolution
                                </p>
                                <p>
                                    Decision:{" "}
                                    <span className="font-semibold uppercase">
                                        {detail.status}
                                    </span>{" "}
                                    {detail.disciplinaryAction
                                        ? `· ${DISCIPLINARY_ACTION_LABELS[detail.disciplinaryAction]} (Violation #${detail.violationNumber})`
                                        : ""}
                                </p>
                                <p className="text-muted-foreground">
                                    Reason: {detail.investigationDecisionReason}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    Reviewed by{" "}
                                    {detail.reviewingAdminName ?? "Admin"} on{" "}
                                    {formatDateTime(detail.reviewedAt)}
                                </p>
                            </div>
                        )}

                        {/* Audit History */}
                        <div className="space-y-2 rounded-lg border border-border p-4">
                            <p className="font-semibold text-foreground">
                                Investigation Audit Trail
                            </p>
                            <div className="space-y-1.5">
                                {detail.investigationHistory.map((h, i) => (
                                    <div
                                        key={`${h.action}-${i}`}
                                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground"
                                    >
                                        <span>
                                            <span className="font-semibold capitalize text-foreground">
                                                {h.action.replace("_", " ")}
                                            </span>{" "}
                                            by {h.actorName ?? h.actorRole}
                                            {h.note ? ` — ${h.note}` : ""}
                                        </span>
                                        <span>
                                            {formatDateTime(h.timestamp)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Confirmation Dialog showing exact disciplinary consequence */}
            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="size-4 text-primary" />
                            {pendingDecision === "substantiated"
                                ? "Confirm Verified Violation & Disciplinary Action"
                                : "Confirm Complaint Dismissal"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingDecision === "substantiated"
                                ? `${detail.recommendedAction.consequenceDescription} The backend will atomically compute and persist the final violation count at commit time.`
                                : "This complaint will be marked as dismissed. No disciplinary strike or violation count increment will be applied."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busyAction === "resolve"}>
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={busyAction === "resolve"}
                            onClick={(e) => {
                                e.preventDefault();
                                void handleConfirmResolve();
                            }}
                            className={
                                pendingDecision === "substantiated"
                                    ? "bg-destructive text-white hover:bg-destructive/90"
                                    : undefined
                            }
                        >
                            {busyAction === "resolve"
                                ? "Committing Decision…"
                                : pendingDecision === "substantiated"
                                  ? "Confirm Verification"
                                  : "Confirm Dismissal"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
