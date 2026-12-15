import React, { useEffect } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    History,
    Loader2,
    X,
    XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
    SuperAdminApplicationDetail,
    SuperAdminApplicationDocumentAccess,
    SuperAdminApplicationSummary,
} from "@/types/adminApplication";
import { formatApplicationDateTime } from "@/utils/adminApplicationFormat";
import { AdminApplicationStatusBadge } from "./AdminApplicationStatusBadge";
import { AdminIdentityDocumentReview } from "./AdminIdentityDocumentReview";

interface AdminApplicationDetailsModalProps {
    open: boolean;
    loading: boolean;
    error: string | null;
    detail: SuperAdminApplicationDetail | null;
    history: SuperAdminApplicationSummary[];
    historyLoading: boolean;
    historyError: string | null;
    documentAccessLoading: boolean;
    documentAccess: SuperAdminApplicationDocumentAccess | null;
    documentAccessError: string | null;
    verifyLoading: boolean;
    rescanLoading: boolean;
    onClose: () => void;
    onRefreshDetails: (applicationId: string) => void;
    onRequestDocumentAccess: (applicationId: string) => void;
    onClearDocumentAccess: () => void;
    onConfirmManualIdentity: (applicationId: string) => void;
    onRequestRescan: (applicationId: string) => void;
    onRequestApprove: (detail: SuperAdminApplicationDetail) => void;
    onRequestReject: (detail: SuperAdminApplicationDetail) => void;
}

export const AdminApplicationDetailsModal: React.FC<
    AdminApplicationDetailsModalProps
> = ({
    open,
    loading,
    error,
    detail,
    history,
    historyLoading,
    historyError,
    documentAccessLoading,
    documentAccess,
    documentAccessError,
    verifyLoading,
    rescanLoading,
    onClose,
    onRefreshDetails,
    onRequestDocumentAccess,
    onClearDocumentAccess,
    onConfirmManualIdentity,
    onRequestRescan,
    onRequestApprove,
    onRequestReject,
}) => {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);

    if (!open) {
        return null;
    }

    const app = detail?.application;
    const doc = detail?.identityDocument;
    const isPending = app?.status === "pending";
    const isManualMode = doc?.reviewMode === "manual";
    const canApprove = Boolean(
        isPending &&
            doc?.documentReviewAvailable &&
            doc?.canApproveApplication &&
            (isManualMode || doc?.scanStatus === "clean") &&
            !verifyLoading
    );

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto"
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-app-details-title"
                className="relative my-8 w-full max-w-3xl rounded-xl border border-border bg-card text-foreground shadow-2xl"
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
                    <div className="space-y-1">
                        <h2
                            id="admin-app-details-title"
                            className="text-lg font-semibold text-foreground"
                        >
                            Admin Application Details
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Review applicant profile, identity metadata, and previous submission records.
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        aria-label="Close application details"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                {/* Body */}
                <div className="max-h-[75vh] overflow-y-auto px-6 py-5 space-y-6">
                    {loading && (
                        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            <span>Loading application details...</span>
                        </div>
                    )}

                    {!loading && error && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex items-start gap-2.5">
                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>{error}</span>
                        </div>
                    )}

                    {!loading && !error && app && doc && (
                        <>
                            {/* Applicant Info */}
                            <section className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        Applicant Information
                                    </h3>
                                    <AdminApplicationStatusBadge status={app.status} />
                                </div>

                                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-2 text-xs">
                                    <div>
                                        <span className="text-muted-foreground">Full Name</span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {app.fullName}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Email Address</span>
                                        <p className="mt-0.5 font-medium text-foreground break-all">
                                            {app.email}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Phone Number</span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {app.phoneNumber}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Occupation</span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {app.occupation}
                                        </p>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <span className="text-muted-foreground">
                                            Residential Address
                                        </span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {app.address}
                                        </p>
                                    </div>
                                    {app.managementExperience && (
                                        <div className="sm:col-span-2">
                                            <span className="text-muted-foreground">
                                                Management Experience
                                            </span>
                                            <p className="mt-0.5 text-foreground whitespace-pre-line">
                                                {app.managementExperience}
                                            </p>
                                        </div>
                                    )}
                                    <div className="sm:col-span-2">
                                        <span className="text-muted-foreground">Motivation</span>
                                        <p className="mt-0.5 text-foreground whitespace-pre-line">
                                            {app.motivation}
                                        </p>
                                    </div>
                                </div>
                            </section>

                            {/* Application & Review Metadata */}
                            <section className="space-y-3">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    Application & Review Information
                                </h3>
                                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-2 text-xs">
                                    <div>
                                        <span className="text-muted-foreground">Application ID</span>
                                        <p className="mt-0.5 font-mono text-foreground break-all">
                                            {app.id}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Submitted At</span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {formatApplicationDateTime(app.createdAt)}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">
                                            Terms Accepted
                                        </span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {app.termsVersion} (
                                            {formatApplicationDateTime(app.termsAcceptedAt)})
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Reviewed At</span>
                                        <p className="mt-0.5 font-medium text-foreground">
                                            {formatApplicationDateTime(app.reviewedAt)}
                                        </p>
                                    </div>
                                    {app.reviewedBy && (
                                        <div>
                                            <span className="text-muted-foreground">
                                                Reviewer ID
                                            </span>
                                            <p className="mt-0.5 font-mono text-foreground break-all">
                                                {app.reviewedBy}
                                            </p>
                                        </div>
                                    )}
                                    {app.approvalExpiresAt && (
                                        <div>
                                            <span className="text-muted-foreground">
                                                Approval Validity Expires
                                            </span>
                                            <p className="mt-0.5 font-medium text-foreground">
                                                {formatApplicationDateTime(
                                                    app.approvalExpiresAt
                                                )}
                                            </p>
                                        </div>
                                    )}
                                    {app.missingApprovalExpiryMetadata && (
                                        <div className="sm:col-span-2 rounded-md border border-orange-500/30 bg-orange-500/10 p-2.5 text-orange-300">
                                            Missing approval expiration metadata on legacy approved record.
                                        </div>
                                    )}
                                    {app.rejectionReason && (
                                        <div className="sm:col-span-2">
                                            <span className="text-muted-foreground">
                                                Rejection Reason
                                            </span>
                                            <p className="mt-0.5 rounded-md border border-destructive/20 bg-destructive/10 p-2.5 text-destructive">
                                                {app.rejectionReason}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Identity Document Security Checkpoint */}
                            <AdminIdentityDocumentReview
                                key={`${app.id}:${doc.id}:${doc.reviewMode ?? ""}:${doc.scanStatus}`}
                                applicationId={app.id}
                                isApplicationPending={isPending}
                                document={doc}
                                modalOpen={open}
                                documentAccessLoading={documentAccessLoading}
                                documentAccess={documentAccess}
                                documentAccessError={documentAccessError}
                                verifyLoading={verifyLoading}
                                rescanLoading={rescanLoading}
                                onRefreshStatus={onRefreshDetails}
                                onRequestDocumentAccess={onRequestDocumentAccess}
                                onClearDocumentAccess={onClearDocumentAccess}
                                onConfirmManualIdentity={onConfirmManualIdentity}
                                onRequestRescan={onRequestRescan}
                            />

                            {/* Applicant Previous Records */}
                            <section className="space-y-3">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Applicant Submission History</span>
                                </h3>

                                {historyLoading ? (
                                    <div className="flex items-center gap-2 rounded-lg border border-border bg-background/60 p-4 text-xs text-muted-foreground">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        <span>Loading applicant history...</span>
                                    </div>
                                ) : historyError ? (
                                    <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                                        {historyError}
                                    </div>
                                ) : history.length === 0 ? (
                                    <div className="rounded-lg border border-border bg-background/60 p-4 text-xs text-muted-foreground">
                                        No submission history found for this applicant.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {history.map((item) => (
                                            <div
                                                key={item.id}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3.5 py-2.5 text-xs"
                                            >
                                                <div className="space-y-0.5">
                                                    <div className="flex items-center gap-2">
                                                        <AdminApplicationStatusBadge
                                                            status={item.status}
                                                        />
                                                        <span className="text-muted-foreground">
                                                            Submitted{" "}
                                                            {formatApplicationDateTime(
                                                                item.submittedAt
                                                            )}
                                                        </span>
                                                    </div>
                                                    {item.rejectionReason && (
                                                        <p className="text-destructive mt-1">
                                                            Reason: {item.rejectionReason}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="text-muted-foreground text-left sm:text-right">
                                                    {item.reviewedAt && (
                                                        <p>
                                                            Reviewed{" "}
                                                            {formatApplicationDateTime(
                                                                item.reviewedAt
                                                            )}
                                                        </p>
                                                    )}
                                                    {item.approvalExpiresAt && (
                                                        <p>
                                                            Expires{" "}
                                                            {formatApplicationDateTime(
                                                                item.approvalExpiresAt
                                                            )}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        className="border-border text-xs cursor-pointer"
                    >
                        Close
                    </Button>

                    {detail && isPending && (
                        <div className="flex items-center gap-2.5">
                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => onRequestReject(detail)}
                                className="gap-1.5 text-xs cursor-pointer"
                            >
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Reject Application</span>
                            </Button>

                            <Button
                                type="button"
                                disabled={!canApprove}
                                title={
                                    !canApprove
                                        ? doc?.securityNotice
                                        : "Approve application"
                                }
                                onClick={() => onRequestApprove(detail)}
                                className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 text-xs cursor-pointer"
                            >
                                <CheckCircle2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                                <span>Approve Application</span>
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

