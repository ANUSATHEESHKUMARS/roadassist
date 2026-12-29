import React, { useEffect, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Download,
    FileText,
    Loader2,
    RefreshCw,
    RotateCw,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type {
    AdminIdentityScanStatus,
    AdminIdentityVerificationStatus,
    SuperAdminApplicationDocumentAccess,
    SuperAdminIdentityDocumentMetadata,
} from "@/types/adminApplication";
import {
    formatApplicationDateTime,
    formatDocumentTypeLabel,
    formatFileSizeBytes,
} from "@/utils/adminApplicationFormat";

interface AdminIdentityDocumentReviewProps {
    applicationId: string;
    isApplicationPending: boolean;
    document: SuperAdminIdentityDocumentMetadata;
    modalOpen: boolean;
    documentAccessLoading: boolean;
    documentAccess: SuperAdminApplicationDocumentAccess | null;
    documentAccessError: string | null;
    verifyLoading: boolean;
    rescanLoading: boolean;
    onRefreshStatus: (applicationId: string) => void;
    onRequestDocumentAccess: (applicationId: string) => void;
    onClearDocumentAccess: () => void;
    onConfirmManualIdentity: (applicationId: string) => void;
    onRequestRescan: (applicationId: string) => void;
}

const SCAN_STATUS_META: Record<
    AdminIdentityScanStatus,
    { label: string; className: string; icon: React.ReactNode }
> = {
    pending: {
        label: "Pending security scan",
        className: "bg-amber-500/10 text-amber-300 border border-amber-500/20",
        icon: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
    scanning: {
        label: "Security scan in progress",
        className: "bg-amber-500/10 text-amber-300 border border-amber-500/20",
        icon: (
            <Loader2
                className="h-3.5 w-3.5 animate-spin shrink-0"
                aria-hidden="true"
            />
        ),
    },
    clean: {
        label: "Security scan passed",
        className:
            "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20",
        icon: (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ),
    },
    infected: {
        label: "Security threat detected",
        className:
            "bg-destructive/10 text-destructive border border-destructive/20",
        icon: <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
    failed: {
        label: "Security scan failed",
        className:
            "bg-orange-500/10 text-orange-300 border border-orange-500/20",
        icon: (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ),
    },
};

const IDENTITY_STATUS_META: Record<
    AdminIdentityVerificationStatus,
    { label: string; className: string }
> = {
    pending: {
        label: "Identity verification pending",
        className: "bg-muted text-muted-foreground border border-border",
    },
    verified: {
        label: "Identity verified",
        className:
            "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20",
    },
    failed: {
        label: "Identity verification failed",
        className:
            "bg-destructive/10 text-destructive border border-destructive/20",
    },
};

export const AdminIdentityDocumentReview: React.FC<
    AdminIdentityDocumentReviewProps
> = ({
    applicationId,
    isApplicationPending,
    document,
    modalOpen,
    documentAccessLoading,
    documentAccess,
    documentAccessError,
    verifyLoading,
    rescanLoading,
    onRefreshStatus,
    onRequestDocumentAccess,
    onClearDocumentAccess,
    onConfirmManualIdentity,
    onRequestRescan,
}) => {
    const [attestationChecked, setAttestationChecked] = useState(false);

    // Bounded polling only in GuardDuty mode when modal is open, pending app, and scan pending/scanning
    useEffect(() => {
        const isManualMode = document.reviewMode === "manual";
        const scannerUnavailable =
            document.unavailabilityCode === "DOCUMENT_REVIEW_UNAVAILABLE";
        const shouldPoll =
            !isManualMode &&
            modalOpen &&
            isApplicationPending &&
            !scannerUnavailable &&
            (document.scanStatus === "pending" ||
                document.scanStatus === "scanning");

        if (!shouldPoll) return;

        const intervalId = window.setInterval(() => {
            onRefreshStatus(applicationId);
        }, 8000);

        return () => window.clearInterval(intervalId);
    }, [
        applicationId,
        document.reviewMode,
        document.scanStatus,
        document.unavailabilityCode,
        isApplicationPending,
        modalOpen,
        onRefreshStatus,
    ]);

    // Clear short-lived signed attachment URL once it expires
    useEffect(() => {
        if (!documentAccess?.expiresAt) return;
        const remainingMs =
            new Date(documentAccess.expiresAt).getTime() - Date.now();
        if (remainingMs <= 0) {
            onClearDocumentAccess();
            return;
        }
        const timeoutId = window.setTimeout(() => {
            onClearDocumentAccess();
        }, remainingMs);
        return () => window.clearTimeout(timeoutId);
    }, [documentAccess?.expiresAt, onClearDocumentAccess]);

    const scanMeta =
        SCAN_STATUS_META[document.scanStatus] ?? SCAN_STATUS_META.pending;
    const identityMeta =
        IDENTITY_STATUS_META[document.identityVerificationStatus] ??
        IDENTITY_STATUS_META.pending;

    const isManualMode = document.reviewMode === "manual";
    const isInfected = document.scanStatus === "infected";
    const isScannerUnavailable =
        !isManualMode &&
        document.unavailabilityCode === "DOCUMENT_REVIEW_UNAVAILABLE";
    const isReviewAccessible =
        document.documentReviewAvailable &&
        !isInfected &&
        (isManualMode || document.scanStatus === "clean");
    const isAlreadyVerified =
        document.identityVerificationStatus === "verified";
    const canSubmitVerification =
        isApplicationPending &&
        isReviewAccessible &&
        !isAlreadyVerified &&
        attestationChecked &&
        !verifyLoading;

    const resolvedDownloadUrl =
        documentAccess?.accessUrl ?? documentAccess?.signedUrl;

    return (
        <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Identity Document Security & Verification</span>
            </h3>

            <div className="rounded-lg border border-border bg-background/60 p-4 space-y-4 text-xs">
                {/* Metadata Grid (Never shows raw S3 keys) */}
                <div
                    className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                        isManualMode ? "lg:grid-cols-3" : "lg:grid-cols-4"
                    }`}
                >
                    <div>
                        <span className="text-muted-foreground">
                            Document Type
                        </span>
                        <p className="mt-0.5 font-medium text-foreground">
                            {formatDocumentTypeLabel(document.documentType)}
                        </p>
                    </div>
                    <div>
                        <span className="text-muted-foreground">
                            File Format & Size
                        </span>
                        <p className="mt-0.5 font-medium text-foreground">
                            {document.verifiedMimeType ?? "—"} ·{" "}
                            {formatFileSizeBytes(document.fileSizeBytes)}
                        </p>
                    </div>
                    <div>
                        <span className="text-muted-foreground">
                            Upload State
                        </span>
                        <p className="mt-0.5 font-medium text-foreground capitalize">
                            {document.uploadStatus ?? "unknown"}
                        </p>
                    </div>
                    {!isManualMode && (
                        <div>
                            <span className="text-muted-foreground">
                                Scan Completed
                            </span>
                            <p className="mt-0.5 font-medium text-foreground">
                                {formatApplicationDateTime(document.scannedAt)}
                            </p>
                        </div>
                    )}
                </div>

                {/* Scan (when relevant) + Manual Verification Status Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
                    {isManualMode && !isInfected ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                            />
                            <span>Not malware scanned</span>
                        </span>
                    ) : (
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${scanMeta.className}`}
                        >
                            {scanMeta.icon}
                            <span>{scanMeta.label}</span>
                        </span>
                    )}

                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${identityMeta.className}`}
                    >
                        <ShieldCheck
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                        />
                        <span>{identityMeta.label}</span>
                    </span>
                </div>

                {/* Status / Security Notice */}
                <div
                    className={`rounded-lg border p-3 text-xs space-y-2 ${
                        isInfected
                            ? "border-destructive/30 bg-destructive/10 text-destructive"
                            : isManualMode && isReviewAccessible
                              ? "border-border bg-muted text-foreground"
                              : !isManualMode && isReviewAccessible
                                ? "border-border bg-card text-foreground"
                                : "border-border bg-muted text-muted-foreground"
                    }`}
                >
                    <div className="flex items-start gap-2">
                        <ShieldAlert
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                                isInfected ? "text-destructive" : "text-primary"
                            }`}
                            aria-hidden="true"
                        />
                        <div className="space-y-1">
                            <p className="font-semibold">
                                {isScannerUnavailable
                                    ? "Identity Document Review Unavailable (Fail-Closed Policy)"
                                    : isManualMode && isReviewAccessible
                                      ? "Manual document review. This document has not undergone automated malware scanning."
                                      : document.securityNotice}
                            </p>
                            {isScannerUnavailable && (
                                <p>{document.securityNotice}</p>
                            )}
                            {isManualMode &&
                                isReviewAccessible &&
                                isAlreadyVerified && (
                                    <p className="text-muted-foreground">
                                        Identity proof confirmed by reviewer.
                                    </p>
                                )}
                            {document.scanFailureReason && (
                                <p className="text-muted-foreground">
                                    Details: {document.scanFailureReason}
                                </p>
                            )}
                            {document.identityVerifiedAt && (
                                <p className="text-foreground font-medium">
                                    Verified by reviewer{" "}
                                    {document.identityVerifiedBy} on{" "}
                                    {formatApplicationDateTime(
                                        document.identityVerifiedAt
                                    )}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Controls Row */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isReviewAccessible ? (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={documentAccessLoading}
                                onClick={() =>
                                    onRequestDocumentAccess(applicationId)
                                }
                                className="h-8 gap-1.5 border-border bg-background text-xs text-foreground hover:bg-card cursor-pointer"
                            >
                                {documentAccessLoading ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Download className="h-3.5 w-3.5" />
                                )}
                                <span>
                                    {documentAccessLoading
                                        ? "Generating Link..."
                                        : "Download Identity Proof"}
                                </span>
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled
                                className="h-8 gap-1.5 border-border text-xs opacity-50"
                            >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download Identity Proof</span>
                            </Button>
                        )}

                        {!isManualMode && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => onRefreshStatus(applicationId)}
                                className="h-8 gap-1.5 border-border text-xs cursor-pointer"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>Refresh Scan Status</span>
                            </Button>
                        )}

                        {!isManualMode &&
                            !isScannerUnavailable &&
                            !isInfected &&
                            isApplicationPending && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={rescanLoading}
                                    onClick={() =>
                                        onRequestRescan(applicationId)
                                    }
                                    className="h-8 gap-1.5 border-border text-xs cursor-pointer"
                                >
                                    <RotateCw
                                        className={`h-3.5 w-3.5 ${rescanLoading ? "animate-spin" : ""}`}
                                    />
                                    <span>
                                        {rescanLoading
                                            ? "Queueing..."
                                            : "Request Rescan"}
                                    </span>
                                </Button>
                            )}
                    </div>
                </div>

                {documentAccessError && (
                    <div
                        className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
                        role="alert"
                    >
                        {documentAccessError}
                    </div>
                )}

                {resolvedDownloadUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-xs">
                        <div className="space-y-0.5">
                            <p className="font-medium text-foreground">
                                Temporary Secure Attachment Ready (
                                {documentAccess?.deliveryMode ?? "attachment"})
                            </p>
                            <p className="text-muted-foreground">
                                Link expires in{" "}
                                {documentAccess?.expiresInSeconds ?? 120}s. Do
                                not forward or store this link.
                            </p>
                        </div>
                        <a
                            href={resolvedDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                        >
                            <Download className="h-3.5 w-3.5" />
                            <span>Open Secure Download</span>
                        </a>
                    </div>
                )}

                {/* Manual Identity Confirmation */}
                {isApplicationPending && !isAlreadyVerified && (
                    <div className="rounded-lg border border-border bg-card p-3.5 space-y-3">
                        <p className="text-[11px] text-muted-foreground">
                            {isManualMode
                                ? "Note: Download and inspect the identity proof in an updated or isolated viewer before confirming applicant identity."
                                : "Note: Malware screening verifies file safety only and does not authenticate government records or establish applicant identity."}
                        </p>

                        <div className="flex items-start gap-2.5">
                            <Checkbox
                                id={`verify-identity-checkbox-${applicationId}`}
                                checked={attestationChecked}
                                disabled={!isReviewAccessible || verifyLoading}
                                onCheckedChange={(checked) =>
                                    setAttestationChecked(checked === true)
                                }
                            />
                            <Label
                                htmlFor={`verify-identity-checkbox-${applicationId}`}
                                className={`text-xs leading-relaxed ${
                                    isReviewAccessible
                                        ? "text-foreground cursor-pointer"
                                        : "text-muted-foreground cursor-not-allowed"
                                }`}
                            >
                                I have reviewed the submitted identity proof and verified that it matches the applicant&apos;s information.
                            </Label>
                        </div>

                        <div>
                            <Button
                                type="button"
                                size="sm"
                                disabled={!canSubmitVerification}
                                onClick={() =>
                                    onConfirmManualIdentity(applicationId)
                                }
                                className="h-8 gap-1.5 text-xs cursor-pointer"
                            >
                                {verifyLoading && (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>
                                    {verifyLoading
                                        ? "Recording Confirmation..."
                                        : "Confirm Identity Verification"}
                                </span>
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
};
