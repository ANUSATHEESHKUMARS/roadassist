import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    FileCheck2,
    FileText,
    History,
    Loader2,
    ShieldAlert,
    ShieldCheck,
    Upload,
    XCircle,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { AdminPartnerTermsDialog } from "@/components/user/adminApplication/AdminPartnerTermsDialog";
import { AdminSubscriptionSection } from "@/components/user/adminSubscription/AdminSubscriptionSection";
import { AdminApplicationStatusBadge } from "@/components/superadmin/adminApplications/AdminApplicationStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast/ToastProvider";
import {
    ADMIN_PARTNER_TERMS_VERSION,
    resolveAdminPartnerTermsDocument,
} from "@/constants/adminPartnerTerms";
import { useAuthStore } from "@/store/authStore";
import { applicantAdminApplicationService } from "@/services/user/adminApplicationService";
import type {
    AdminIdentityDocumentType,
    ApplicantAdminApplication,
    ApplicantApplicationConfig,
    UploadedIdentityDocument,
} from "@/types/adminApplication";
import {
    ADMIN_APPLICATION_STATUS_META,
    ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
    ALLOWED_IDENTITY_DOCUMENT_TYPES,
    formatApplicationDateTime,
    formatDocumentTypeLabel,
    formatFileSizeBytes,
    getApprovalRemainingValidityLabel,
} from "@/utils/adminApplicationFormat";

const MAX_MB = Math.round(ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES / (1024 * 1024));

export const UserAdminApplicationPage: React.FC = () => {
    const { showToast } = useToast();
    const user = useAuthStore((state) => state.user);
    const hasAdminRole = Boolean(user?.roles.includes("admin"));

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadedAtMs, setLoadedAtMs] = useState<number>(0);
    const [config, setConfig] = useState<ApplicantApplicationConfig | null>(
        null
    );
    const [currentApplication, setCurrentApplication] =
        useState<ApplicantAdminApplication | null>(null);
    const [history, setHistory] = useState<ApplicantAdminApplication[]>([]);

    // Form state
    const [showApplicationForm, setShowApplicationForm] = useState(false);
    const [address, setAddress] = useState("");
    const [occupation, setOccupation] = useState("");
    const [managementExperience, setManagementExperience] = useState("");
    const [motivation, setMotivation] = useState("");
    const [documentType, setDocumentType] =
        useState<AdminIdentityDocumentType>("driving_license");
    const [uploadedDoc, setUploadedDoc] =
        useState<UploadedIdentityDocument | null>(null);
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const [acceptedTermsVersion, setAcceptedTermsVersion] = useState<
        string | null
    >(null);
    const [termsDialogOpen, setTermsDialogOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const serverTermsVersion = config?.termsVersion?.trim() ?? "";
    const matchedTermsDocument = useMemo(
        () =>
            config?.termsAvailable
                ? resolveAdminPartnerTermsDocument(serverTermsVersion)
                : null,
        [config?.termsAvailable, serverTermsVersion]
    );
    const hasTermsVersionMismatch = Boolean(
        config?.termsAvailable && (!serverTermsVersion || !matchedTermsDocument)
    );
    const termsAccepted = Boolean(
        serverTermsVersion &&
            !hasTermsVersionMismatch &&
            acceptedTermsVersion === serverTermsVersion
    );

    // Withdraw confirmation state
    const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);

    const loadAllData = useCallback(async () => {
        try {
            setLoading(true);
            setLoadError(null);
            const [cfg, latest, hist] = await Promise.all([
                applicantAdminApplicationService.getConfig(),
                applicantAdminApplicationService.getMyApplication(),
                applicantAdminApplicationService.getApplicationHistory(1, 20),
            ]);
            setConfig(cfg);
            setCurrentApplication(latest);
            setHistory(hist.applications);
            setLoadedAtMs(Date.now());
        } catch (err) {
            setLoadError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([
            applicantAdminApplicationService.getConfig(),
            applicantAdminApplicationService.getMyApplication(),
            applicantAdminApplicationService.getApplicationHistory(1, 20),
        ])
            .then(([cfg, latest, hist]) => {
                if (!active) return;
                setConfig(cfg);
                setCurrentApplication(latest);
                setHistory(hist.applications);
                setLoadedAtMs(Date.now());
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

    const hasActiveBlockingApplication =
        currentApplication?.status === "pending" ||
        currentApplication?.status === "approved";

    const reapplicationCooldownBlocked = useMemo(() => {
        if (
            currentApplication?.status !== "rejected" ||
            !currentApplication.nextEligibleAt
        ) {
            return false;
        }
        return (
            new Date(currentApplication.nextEligibleAt).getTime() > loadedAtMs
        );
    }, [currentApplication, loadedAtMs]);

    const isFormUnlocked =
        Boolean(config?.canApplyByRole) &&
        Boolean(config?.termsAvailable) &&
        Boolean(config?.profileComplete) &&
        !hasActiveBlockingApplication &&
        !reapplicationCooldownBlocked &&
        (!currentApplication || showApplicationForm);

    const handleFileUpload = async (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setFormError(null);

        const allowedMimes = new Set([
            "application/pdf",
            "image/jpeg",
            "image/jpg",
            "image/png",
        ]);
        if (!allowedMimes.has(file.type)) {
            setFormError("Only PDF, JPEG, and PNG documents are accepted.");
            return;
        }

        if (file.size <= 0 || file.size > ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES) {
            setFormError(`Identity document size must not exceed ${MAX_MB} MB.`);
            return;
        }

        try {
            setUploadingDoc(true);
            const result =
                await applicantAdminApplicationService.uploadIdentityDocument(
                    file,
                    documentType
                );
            setUploadedDoc(result);
            showToast(
                "Identity document uploaded securely (private storage)",
                "success"
            );
        } catch (err) {
            const msg = getApiErrorMessage(err);
            setFormError(msg);
            showToast(msg, "error");
        } finally {
            setUploadingDoc(false);
        }
    };

    const handleSubmitApplication = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        if (submitting || !config?.termsAvailable || !serverTermsVersion) return;

        setFormError(null);

        if (hasTermsVersionMismatch || !matchedTermsDocument) {
            setFormError(
                `Terms version mismatch: server version (${serverTermsVersion}) does not match frontend terms version (${ADMIN_PARTNER_TERMS_VERSION}). Application submission is blocked.`
            );
            return;
        }

        if (address.trim().length < 10) {
            setFormError("Residential address must be at least 10 characters.");
            return;
        }
        if (occupation.trim().length < 2) {
            setFormError("Occupation must be at least 2 characters.");
            return;
        }
        if (motivation.trim().length < 20) {
            setFormError("Motivation must be at least 20 characters.");
            return;
        }
        if (!uploadedDoc) {
            setFormError("Please upload your identity document before applying.");
            return;
        }
        if (!termsAccepted) {
            setFormError("You must accept the Admin application terms.");
            return;
        }

        try {
            setSubmitting(true);
            await applicantAdminApplicationService.submitApplication({
                address: address.trim(),
                occupation: occupation.trim(),
                ...(managementExperience.trim()
                    ? { managementExperience: managementExperience.trim() }
                    : {}),
                motivation: motivation.trim(),
                identityDocumentId: uploadedDoc.id,
                identityDocumentType: uploadedDoc.documentType,
                termsAccepted: true,
                termsVersion: matchedTermsDocument.version,
            });
            showToast("Admin application submitted successfully", "success");
            setShowApplicationForm(false);
            setAddress("");
            setOccupation("");
            setManagementExperience("");
            setMotivation("");
            setUploadedDoc(null);
            setAcceptedTermsVersion(null);
            await loadAllData();
        } catch (err) {
            const msg = getApiErrorMessage(err);
            setFormError(msg);
            showToast(msg, "error");
        } finally {
            setSubmitting(false);
        }
    };

    const handleWithdraw = async () => {
        if (!currentApplication || withdrawing) return;
        try {
            setWithdrawing(true);
            await applicantAdminApplicationService.withdrawApplication(
                currentApplication.id
            );
            showToast("Application withdrawn successfully", "success");
            setWithdrawConfirmOpen(false);
            await loadAllData();
        } catch (err) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setWithdrawing(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>Loading Admin application portal...</span>
            </div>
        );
    }

    if (loadError) {
        return (
            <Card className="border-destructive/30 bg-card">
                <CardContent className="p-6 flex flex-col items-start gap-3 text-xs text-destructive">
                    <div className="flex items-center gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{loadError}</span>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void loadAllData()}
                        className="cursor-pointer"
                    >
                        Retry
                    </Button>
                </CardContent>
            </Card>
        );
    }

    const currentMeta = currentApplication
        ? ADMIN_APPLICATION_STATUS_META[currentApplication.status]
        : null;

    const approvalValidityText =
        currentApplication?.status === "approved"
            ? getApprovalRemainingValidityLabel(
                  currentApplication.approvalExpiresAt,
                  loadedAtMs
              )
            : null;

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            {/* Page Header */}
            <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl flex items-center gap-2.5">
                    <ShieldCheck
                        className="h-6 w-6 text-primary shrink-0"
                        aria-hidden="true"
                    />
                    <span>Admin Partner Application</span>
                </h1>
                <p className="text-sm text-muted-foreground">
                    Apply for RoadAssist Global Admin access and monitor Super Admin review results.
                </p>
            </div>

            {/* Configuration / Eligibility Notices */}
            {config &&
                (!config.profileComplete ||
                    (!config.canApplyByRole && !hasAdminRole)) && (
                <Card className="border-amber-500/30 bg-amber-500/10">
                    <CardContent className="p-4 text-xs text-amber-200 flex items-start gap-2.5">
                        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="font-semibold">
                                Account Not Currently Eligible to Apply
                            </p>
                            {!config.profileComplete ? (
                                <p>
                                    Complete your account profile details before applying. Missing field(s):{" "}
                                    {config.missingProfileFields.join(", ")}.
                                </p>
                            ) : (
                                <p>
                                    {config.roleEligibilityReason ??
                                        "Your account role cannot submit a new Admin application."}
                                </p>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {config && !config.termsAvailable && (
                <Card className="border-destructive/30 bg-destructive/10">
                    <CardContent className="p-4 text-xs text-destructive flex items-start gap-2.5">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold">
                                Admin Application Submissions Temporarily Unavailable
                            </p>
                            <p className="mt-1">
                                {config.termsUnavailableReason ??
                                    "Required approved Admin application terms are not configured."}
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Current Application Status Card */}
            {currentApplication && currentMeta && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2.5">
                                    <h2 className="text-base font-semibold text-foreground">
                                        Current Application Status
                                    </h2>
                                    <AdminApplicationStatusBadge
                                        status={currentApplication.status}
                                    />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Submitted on{" "}
                                    {formatApplicationDateTime(
                                        currentApplication.createdAt
                                    )}
                                </p>
                            </div>

                            {currentApplication.status === "pending" && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setWithdrawConfirmOpen(true)}
                                    className="border-destructive/30 text-destructive hover:bg-destructive/10 text-xs cursor-pointer"
                                >
                                    Withdraw Application
                                </Button>
                            )}
                        </div>

                        {/* Status-Specific Guidance */}
                        {currentApplication.status === "pending" && (
                            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-start gap-2.5">
                                <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                                <p className="font-medium">
                                    Your application is under review.
                                </p>
                            </div>
                        )}

                        {currentApplication.status === "approved" && (
                            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 space-y-3 text-xs text-emerald-200">
                                <div className="flex items-start gap-2.5">
                                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <p className="font-medium text-emerald-100">
                                            Your application has been approved. You are eligible to purchase an Admin subscription before the approval expires.
                                        </p>
                                        <p>
                                            Approval expires on:{" "}
                                            <strong className="text-foreground">
                                                {formatApplicationDateTime(
                                                    currentApplication.approvalExpiresAt
                                                )}
                                            </strong>{" "}
                                            {approvalValidityText
                                                ? `(${approvalValidityText})`
                                                : ""}
                                        </p>
                                    </div>
                                </div>
                                <p className="text-[11px] text-emerald-200/90">
                                    Select a subscription plan in the Admin
                                    Subscription section below to complete payment
                                    before your approval expires.
                                </p>
                            </div>
                        )}

                        {currentApplication.status === "rejected" && (
                            <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-4 space-y-2.5 text-xs text-destructive">
                                <div className="flex items-start gap-2.5">
                                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <p className="font-semibold">
                                            Application Rejected
                                        </p>
                                        {currentApplication.rejectionReason && (
                                            <p>
                                                Reason:{" "}
                                                {
                                                    currentApplication.rejectionReason
                                                }
                                            </p>
                                        )}
                                        <p className="text-muted-foreground">
                                            Reviewed on:{" "}
                                            {formatApplicationDateTime(
                                                currentApplication.reviewedAt
                                            )}
                                        </p>
                                        {currentApplication.nextEligibleAt && (
                                            <p className="text-foreground">
                                                Reapplication eligible after:{" "}
                                                <strong>
                                                    {formatApplicationDateTime(
                                                        currentApplication.nextEligibleAt
                                                    )}
                                                </strong>
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {!reapplicationCooldownBlocked &&
                                    config?.canApplyByRole &&
                                    config?.termsAvailable && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() =>
                                                setShowApplicationForm(true)
                                            }
                                            className="mt-2 text-xs cursor-pointer"
                                        >
                                            Reapply Now
                                        </Button>
                                    )}
                            </div>
                        )}

                        {currentApplication.status === "withdrawn" && (
                            <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2.5 text-xs text-muted-foreground">
                                <p>
                                    Application withdrawn on{" "}
                                    {formatApplicationDateTime(
                                        currentApplication.withdrawnAt
                                    )}
                                    .
                                </p>
                                {config?.canApplyByRole &&
                                    config?.termsAvailable && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() =>
                                                setShowApplicationForm(true)
                                            }
                                            className="text-xs cursor-pointer"
                                        >
                                            Submit New Application
                                        </Button>
                                    )}
                            </div>
                        )}

                        {currentApplication.status === "expired" && (
                            <div className="rounded-lg border border-orange-500/25 bg-orange-500/10 p-4 space-y-2.5 text-xs text-orange-200">
                                <p>
                                    Your previous 30-day approval expired on{" "}
                                    {formatApplicationDateTime(
                                        currentApplication.approvalExpiresAt
                                    )}
                                    . A new Admin application is required to obtain a fresh approval window.
                                </p>
                                {config?.canApplyByRole &&
                                    config?.termsAvailable && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() =>
                                                setShowApplicationForm(true)
                                            }
                                            className="text-xs cursor-pointer"
                                        >
                                            Start New Application
                                        </Button>
                                    )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Submission Form */}
            {isFormUnlocked && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 space-y-5">
                        <div>
                            <h2 className="text-base font-semibold text-foreground">
                                Submit Admin Application
                            </h2>
                            <p className="text-xs text-muted-foreground mt-1">
                                Provide accurate background information and a private identity proof (PDF, JPEG, or PNG up to {MAX_MB} MB).
                            </p>
                        </div>

                        <form
                            onSubmit={(e) => void handleSubmitApplication(e)}
                            className="space-y-4"
                        >
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="admin-app-address"
                                    className="text-xs"
                                >
                                    Residential Address *
                                </Label>
                                <Input
                                    id="admin-app-address"
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    placeholder="Enter complete residential address (min 10 characters)"
                                    disabled={submitting}
                                    className="bg-input border-border text-xs"
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="admin-app-occupation"
                                        className="text-xs"
                                    >
                                        Current Occupation *
                                    </Label>
                                    <Input
                                        id="admin-app-occupation"
                                        value={occupation}
                                        onChange={(e) =>
                                            setOccupation(e.target.value)
                                        }
                                        placeholder="e.g. Service Operations Manager"
                                        disabled={submitting}
                                        className="bg-input border-border text-xs"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label
                                        htmlFor="admin-app-doc-type"
                                        className="text-xs"
                                    >
                                        Identity Document Type *
                                    </Label>
                                    <select
                                        id="admin-app-doc-type"
                                        value={documentType}
                                        disabled={submitting || uploadingDoc}
                                        onChange={(e) =>
                                            setDocumentType(
                                                e.target
                                                    .value as AdminIdentityDocumentType
                                            )
                                        }
                                        className="h-9 w-full rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                    >
                                        {ALLOWED_IDENTITY_DOCUMENT_TYPES.map(
                                            (docOpt) => (
                                                <option
                                                    key={docOpt.value}
                                                    value={docOpt.value}
                                                >
                                                    {docOpt.label}
                                                </option>
                                            )
                                        )}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="admin-app-experience"
                                    className="text-xs"
                                >
                                    Management Experience (Optional)
                                </Label>
                                <textarea
                                    id="admin-app-experience"
                                    rows={2}
                                    value={managementExperience}
                                    onChange={(e) =>
                                        setManagementExperience(e.target.value)
                                    }
                                    disabled={submitting}
                                    placeholder="Briefly describe fleet, operations, or support team experience"
                                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="admin-app-motivation"
                                    className="text-xs"
                                >
                                    Motivation *
                                </Label>
                                <textarea
                                    id="admin-app-motivation"
                                    rows={3}
                                    value={motivation}
                                    onChange={(e) =>
                                        setMotivation(e.target.value)
                                    }
                                    disabled={submitting}
                                    placeholder="Explain why you want to join RoadAssist as a Global Admin (min 20 characters)"
                                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                                />
                            </div>

                            {/* Private Identity Upload */}
                            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-4">
                                <Label
                                    htmlFor="admin-app-file"
                                    className="text-xs font-medium"
                                >
                                    Private Identity Document Upload *
                                </Label>
                                <div className="flex flex-wrap items-center gap-3">
                                    <input
                                        id="admin-app-file"
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                        disabled={uploadingDoc || submitting}
                                        onChange={(e) =>
                                            void handleFileUpload(e)
                                        }
                                        className="text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/80"
                                    />
                                    {uploadingDoc && (
                                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                            <Upload className="h-3.5 w-3.5 animate-pulse" />
                                            Uploading...
                                        </span>
                                    )}
                                </div>

                                {uploadedDoc && (
                                    <div className="mt-2 inline-flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                                        <FileCheck2 className="h-3.5 w-3.5" />
                                        <span>
                                            Uploaded{" "}
                                            {formatDocumentTypeLabel(
                                                uploadedDoc.documentType
                                            )}{" "}
                                            ({uploadedDoc.verifiedMimeType},{" "}
                                            {formatFileSizeBytes(
                                                uploadedDoc.fileSizeBytes
                                            )}
                                            )
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Server-provided Terms & Conditions */}
                            <div className="space-y-3 rounded-lg border border-border bg-background/60 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-medium text-foreground">
                                            Admin Partner Terms &amp; Conditions
                                        </span>
                                        <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                                            {serverTermsVersion}
                                        </span>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            setTermsDialogOpen(true)
                                        }
                                        className="border-border text-xs gap-1.5 cursor-pointer"
                                    >
                                        <FileText
                                            className="h-3.5 w-3.5"
                                            aria-hidden="true"
                                        />
                                        <span>
                                            Read Admin Partner Terms &amp;
                                            Conditions
                                        </span>
                                    </Button>
                                </div>

                                {hasTermsVersionMismatch && (
                                    <div
                                        className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2"
                                        role="alert"
                                    >
                                        <AlertTriangle
                                            className="mt-0.5 h-4 w-4 shrink-0"
                                            aria-hidden="true"
                                        />
                                        <span>
                                            Terms version mismatch: backend
                                            version (
                                            <strong className="font-mono">
                                                {serverTermsVersion}
                                            </strong>
                                            ) does not match frontend terms (
                                            <strong className="font-mono">
                                                {ADMIN_PARTNER_TERMS_VERSION}
                                            </strong>
                                            ). Acceptance and submission are
                                            blocked.
                                        </span>
                                    </div>
                                )}

                                <div className="flex items-start gap-2.5">
                                    <Checkbox
                                        id="admin-app-terms"
                                        checked={termsAccepted}
                                        onCheckedChange={(checked) =>
                                            setAcceptedTermsVersion(
                                                checked === true &&
                                                    matchedTermsDocument
                                                    ? matchedTermsDocument.version
                                                    : null
                                            )
                                        }
                                        disabled={
                                            submitting ||
                                            hasTermsVersionMismatch
                                        }
                                        className="mt-0.5 cursor-pointer"
                                    />
                                    <Label
                                        htmlFor="admin-app-terms"
                                        className="block text-xs font-normal leading-relaxed text-muted-foreground cursor-pointer"
                                    >
                                        I confirm that the submitted details are
                                        genuine and accept the Admin Partner
                                        Terms (
                                        <strong className="text-foreground">
                                            {serverTermsVersion}
                                        </strong>
                                        ).
                                    </Label>
                                </div>
                            </div>

                            {formError && (
                                <p
                                    className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                                    role="alert"
                                >
                                    {formError}
                                </p>
                            )}

                            <div className="flex items-center gap-3">
                                <Button
                                    type="submit"
                                    disabled={
                                        submitting ||
                                        uploadingDoc ||
                                        hasTermsVersionMismatch
                                    }
                                    className="text-xs cursor-pointer"
                                >
                                    {submitting
                                        ? "Submitting Application..."
                                        : "Submit Application"}
                                </Button>
                                {showApplicationForm && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={submitting}
                                        onClick={() =>
                                            setShowApplicationForm(false)
                                        }
                                        className="border-border text-xs cursor-pointer"
                                    >
                                        Cancel
                                    </Button>
                                )}
                            </div>
                        </form>

                        <AdminPartnerTermsDialog
                            open={termsDialogOpen}
                            onOpenChange={setTermsDialogOpen}
                            termsDocument={matchedTermsDocument}
                            serverTermsVersion={serverTermsVersion}
                            accepted={termsAccepted}
                            disabled={submitting}
                            onAccept={() => {
                                if (
                                    !hasTermsVersionMismatch &&
                                    matchedTermsDocument
                                ) {
                                    setAcceptedTermsVersion(
                                        matchedTermsDocument.version
                                    );
                                    setFormError(null);
                                }
                            }}
                        />
                    </CardContent>
                </Card>
            )}

            {/* Admin Subscription Status, Checkout & Payment History */}
            <AdminSubscriptionSection
                onSubscriptionActivated={loadAllData}
            />

            {/* Application History */}
            {history.length > 0 && (
                <Card className="border-border bg-card">
                    <CardContent className="p-6 space-y-4">
                        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <History className="h-4 w-4 text-muted-foreground" />
                            <span>Previous Application History</span>
                        </h2>

                        <div className="space-y-2.5">
                            {history.map((item) => (
                                <div
                                    key={item.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-4 py-3 text-xs"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <AdminApplicationStatusBadge
                                                status={item.status}
                                            />
                                            <span className="text-muted-foreground">
                                                Submitted{" "}
                                                {formatApplicationDateTime(
                                                    item.createdAt
                                                )}
                                            </span>
                                        </div>
                                        {item.rejectionReason && (
                                            <p className="text-destructive">
                                                Reason: {item.rejectionReason}
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-muted-foreground sm:text-right">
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
                                                Approval Expires{" "}
                                                {formatApplicationDateTime(
                                                    item.approvalExpiresAt
                                                )}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {withdrawConfirmOpen && currentApplication && (
                <ConfirmActionModal
                    title="Withdraw Admin Application?"
                    message="Withdrawing your pending application cancels its review. You can submit a new application later when ready."
                    confirmLabel="Withdraw Application"
                    loading={withdrawing}
                    onCancel={() => setWithdrawConfirmOpen(false)}
                    onConfirm={() => void handleWithdraw()}
                />
            )}
        </div>
    );
};

export default UserAdminApplicationPage;
