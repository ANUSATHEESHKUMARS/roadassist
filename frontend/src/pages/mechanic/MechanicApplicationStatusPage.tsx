
import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
    CheckCircle2,
    Clock,
    XCircle,
    AlertCircle,
    FileText,
    RefreshCw,
    Wrench,
    Loader2,
    ArrowRight,
    MapPin,
    ShieldCheck,
    ArrowLeft,
    Eye,
} from "lucide-react";

import { useToast } from "@/components/ui/toast/ToastProvider";

import {
    getMyMechanicApplication,
    getMyMechanicApplicationDocumentUrl,
} from "@/services/mechanic/mechanicApplicaitonService";

import type {
    MyMechanicApplicationResponse,
} from "@/services/mechanic/mechanicApplicaitonService";

import { useMechanicCategories } from "@/hooks/useMechanicCategories";
import {
    MechanicDocumentPreviewModal,
    type PreviewableDocumentData,
} from "@/components/mechanic/MechanicDocumentPreviewModal";
import {
    formatDocumentTypeLabel,
    formatMimeTypeBadge,
    getDocumentStatusMeta,
    getSpecializationStatusMeta,
    resolveSpecializationDisplayGroups,
} from "@/utils/mechanicApplicationDisplay";
import { getApiErrorMessage } from "@/api/apiError";

import { useAuthStore } from "@/store/authStore";

type ApplicationData = NonNullable<MyMechanicApplicationResponse["data"]>;

const statusConfig: Record<string, {
    label: string;
    icon: React.ReactNode;
    color: string;
    bgColor: string;
    borderColor: string;
    description: string;
}> = {
    incomplete: {
        label: "Incomplete",
        icon: <AlertCircle className="h-5 w-5" />,
        color: "text-gray-400",
        bgColor: "bg-gray-500/10",
        borderColor: "border-gray-500/20",
        description: "Your application is saved as a draft. Complete all required fields and submit for review.",
    },
    pending: {
        label: "Pending Review",
        icon: <Clock className="h-5 w-5" />,
        color: "text-amber-500",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/20",
        description: "Your application has been submitted and is waiting to be reviewed by our admin team.",
    },
    under_review: {
        label: "Under Review",
        icon: <ShieldCheck className="h-5 w-5" />,
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/20",
        description: "An admin is currently reviewing your application. You'll be notified when a decision is made.",
    },
    changes_requested: {
        label: "Changes Requested",
        icon: <AlertCircle className="h-5 w-5" />,
        color: "text-orange-500",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/20",
        description: "The admin has requested changes to your application. Please update and resubmit.",
    },
    approved: {
        label: "Approved",
        icon: <CheckCircle2 className="h-5 w-5" />,
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/20",
        description: "Congratulations! Your mechanic application has been approved. You now have mechanic access.",
    },
    rejected: {
        label: "Rejected",
        icon: <XCircle className="h-5 w-5" />,
        color: "text-red-500",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/20",
        description: "Unfortunately, your application has been rejected. Check the reason below for details.",
    },
};

const formatDate = (value?: string) => {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleString();
};

export default function MechanicApplicationStatusPage() {
    const navigate = useNavigate();
    const { showToast } = useToast();

    const refreshUser = useAuthStore((state) => state.refreshUser);
    const switchRole = useAuthStore((state) => state.switchRole);
    const isSwitchingRole = useAuthStore((state) => state.isSwitchingRole);

    const [loading, setLoading] = useState(true);
    const [application, setApplication] = useState<ApplicationData | null>(null);

    const [dashboardLoading, setDashboardLoading] = useState(false);

    const { categories, fetchCategories } = useMechanicCategories({
        initialIncludeInactive: true,
        autoFetch: false,
    });

    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewDocType, setPreviewDocType] = useState<string | null>(null);
    const [previewDoc, setPreviewDoc] = useState<PreviewableDocumentData | null>(null);

    const fetchApplication = useCallback(async () => {
        setLoading(true);

        try {
            const response = await getMyMechanicApplication();
            setApplication(response.data ?? null);
        } catch (error) {
            console.error("Failed to fetch application status:", error);
            showToast("Failed to load application status.", "error");
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        let active = true;

        const init = async () => {
            try {
                const response = await getMyMechanicApplication();
                if (active) {
                    setApplication(response.data ?? null);
                }
            } catch (error) {
                console.error("Failed to fetch application status:", error);
                if (active) {
                    showToast("Failed to load application status.", "error");
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        void init();
        void fetchCategories(true);

        return () => {
            active = false;
        };
    }, [showToast, fetchCategories]);

    const openDocumentPreview = useCallback(async (documentType: string) => {
        setPreviewDocType(documentType);
        setPreviewOpen(true);
        setPreviewLoading(true);
        setPreviewError(null);
        setPreviewDoc(null);

        try {
            const response = await getMyMechanicApplicationDocumentUrl(documentType);
            setPreviewDoc(response.data);
        } catch (error) {
            console.error("Failed to load document preview:", error);
            setPreviewError(getApiErrorMessage(error));
        } finally {
            setPreviewLoading(false);
        }
    }, []);

    // Navigate to mechanic dashboard after approval
    const handleGoToMechanicDashboard = async () => {
        if (dashboardLoading || isSwitchingRole) return;

        try {
            setDashboardLoading(true);

            // Step 1: Get the latest user information from backend
            await refreshUser();

            // Step 2: Read the refreshed user from Zustand
            const updatedUser = useAuthStore.getState().user;

            // Step 3: Verify mechanic role
            if (!updatedUser?.roles.includes("mechanic")) {
                throw new Error(
                    "Mechanic access has not been assigned to your account yet."
                );
            }

            // Step 4: Switch active role to mechanic
            await switchRole("mechanic");

            // Step 5: Navigate to mechanic dashboard
            navigate("/mechanic/dashboard", { replace: true });

        } catch (error) {
            console.error("Mechanic dashboard navigation failed:", error);

            showToast(
                error instanceof Error
                    ? error.message
                    : "Unable to open mechanic dashboard.",
                "error"
            );
        } finally {
            setDashboardLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="flex items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span className="text-sm">Loading application status...</span>
                </div>
            </div>
        );
    }

    if (!application) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center p-4">
                <div className="w-full max-w-md text-center space-y-5">
                    <div className="h-16 w-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
                        <Wrench className="h-8 w-8 text-primary" />
                    </div>

                    <div>
                        <h2 className="text-xl font-bold tracking-tight">
                            Become a Mechanic
                        </h2>

                        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                            You haven't started a mechanic application yet.
                            Apply now to join our network of verified mechanics.
                        </p>
                    </div>

                    <Link
                        to="/mechanic/onboarding"
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                        Start Application
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </div>
        );
    }

    const config = statusConfig[application.status] ?? statusConfig.incomplete;

    return (
        <div className="space-y-6 max-w-4xl mx-auto">

            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Wrench className="h-4 w-4" />
                        Mechanic Application
                    </div>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight">
                        Application Status
                    </h1>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => navigate("/mechanic/onboarding")}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted transition-colors"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </button>

                    <button
                        type="button"
                        onClick={() => void fetchApplication()}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50 transition-colors"
                    >
                        <RefreshCw
                            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Status Card */}
            <div className={`rounded-xl border ${config.borderColor} ${config.bgColor} p-6`}>
                <div className="flex items-start gap-4">
                    <div className={`h-12 w-12 rounded-xl ${config.bgColor} border ${config.borderColor} flex items-center justify-center shrink-0 ${config.color}`}>
                        {config.icon}
                    </div>

                    <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-3">
                            <h2 className="text-lg font-bold">{config.label}</h2>

                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${config.bgColor} ${config.color}`}>
                                {application.status.replace(/_/g, " ").toUpperCase()}
                            </span>
                        </div>

                        <p className="text-sm text-muted-foreground leading-relaxed">
                            {config.description}
                        </p>
                    </div>
                </div>
            </div>

            {/* Rejection / Review Reason */}
            {application.reviewReason && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-5">
                    <div className="flex items-start gap-3">
                        <XCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />

                        <div>
                            <h3 className="text-sm font-semibold text-red-500">
                                Review Reason
                            </h3>

                            <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                                {application.reviewReason}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Application Details */}
            <div className="rounded-xl border border-border bg-card">
                <div className="border-b border-border p-4">
                    <h3 className="text-sm font-semibold">Application Details</h3>
                </div>

                <div className="p-4 sm:p-5 space-y-6">
                    {/* General & Service Model Information */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Service & Location Details
                        </h4>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <DetailItem label="Application ID" value={application.id} />
                            <DetailItem
                                label="Experience"
                                value={
                                    application.experienceYears !== undefined
                                        ? `${application.experienceYears} years`
                                        : undefined
                                }
                            />
                            <DetailItem
                                label="Service Model"
                                value={
                                    application.serviceModel === "mobile"
                                        ? "Mobile Roadside Service"
                                        : application.serviceModel === "workshop"
                                            ? "Workshop Service"
                                            : application.serviceModel === "both"
                                                ? "Mobile & Workshop"
                                                : application.serviceModel
                                }
                            />
                            <DetailItem label="PIN Code" value={application.pincode} />

                            <DetailItem
                                label="Service Address"
                                value={application.serviceAddress}
                                icon={<MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                            />

                            {(application.serviceModel !== "mobile" || Boolean(application.workshopName)) && (
                                <DetailItem label="Workshop Name" value={application.workshopName} />
                            )}
                            {(application.serviceModel !== "mobile" || Boolean(application.workshopAddress)) && (
                                <DetailItem label="Workshop Address" value={application.workshopAddress} />
                            )}

                            <DetailItem label="Submitted At" value={formatDate(application.submittedAt)} />
                            <DetailItem label="Reviewed At" value={formatDate(application.reviewedAt)} />
                        </div>
                    </div>

                    {/* Specializations */}
                    <div className="space-y-3 border-t border-border pt-5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Specializations
                        </h4>

                        {(() => {
                            const specializationGroups = resolveSpecializationDisplayGroups(
                                application.specializations,
                                categories
                            );

                            if (specializationGroups.length === 0) {
                                return (
                                    <p className="text-sm text-muted-foreground">
                                        No specializations selected.
                                    </p>
                                );
                            }

                            return (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {specializationGroups.map((group) => (
                                        <div
                                            key={group.categoryId}
                                            className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2.5"
                                        >
                                            <p className="text-sm font-semibold text-foreground">
                                                {group.categoryName}
                                            </p>

                                            {group.subcategories.length > 0 && (
                                                <div className="flex flex-wrap gap-2">
                                                    {group.subcategories.map((sub) => {
                                                        const statusMeta = getSpecializationStatusMeta(
                                                            sub.verificationStatus
                                                        );
                                                        return (
                                                            <div
                                                                key={sub.subcategoryId}
                                                                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/70 px-2.5 py-1 text-xs"
                                                            >
                                                                <span className="font-medium text-foreground">
                                                                    {sub.subcategoryName}
                                                                </span>
                                                                {application.status !== "incomplete" && (
                                                                    <span
                                                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                                                                    >
                                                                        {statusMeta.label}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {group.subcategories.some((sub) => sub.rejectionReason) && (
                                                <div className="space-y-1 pt-1">
                                                    {group.subcategories
                                                        .filter((sub) => sub.rejectionReason)
                                                        .map((sub) => (
                                                            <p
                                                                key={`${sub.subcategoryId}-reason`}
                                                                className="text-xs text-red-400"
                                                            >
                                                                {sub.subcategoryName}: {sub.rejectionReason}
                                                            </p>
                                                        ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            );
                        })()}
                    </div>

                    {/* Supported Vehicles & Services */}
                    <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                        <div className="space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">
                                Supported Vehicles
                            </p>
                            {(application.supportedVehicleTypes ?? []).length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {(application.supportedVehicleTypes ?? []).map((vehicle) => (
                                        <span
                                            key={vehicle}
                                            className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-foreground"
                                        >
                                            {vehicle}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-sm text-muted-foreground">—</p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">
                                Services Offered
                            </p>
                            {(application.serviceOffered ?? []).length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {(application.serviceOffered ?? []).map((service) => (
                                        <span
                                            key={service}
                                            className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-foreground"
                                        >
                                            {service}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-sm text-muted-foreground">—</p>
                            )}
                        </div>
                    </div>

                    {application.professionalDescription && (
                        <div className="space-y-1 border-t border-border pt-5">
                            <p className="text-xs font-medium text-muted-foreground">
                                Professional Description
                            </p>

                            <p className="text-sm whitespace-pre-wrap">
                                {application.professionalDescription}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Documents */}
            {(application.documents ?? []).length > 0 && (
                <div className="rounded-xl border border-border bg-card">
                    <div className="border-b border-border p-4">
                        <h3 className="text-sm font-semibold">Submitted Documents</h3>
                    </div>

                    <div className="divide-y divide-border">
                        {(application.documents ?? []).map((doc, index) => {
                            const statusMeta = getDocumentStatusMeta(doc.verificationStatus);
                            const formatBadge = formatMimeTypeBadge(doc.mimeType);

                            return (
                                <div
                                    key={`${doc.documentType}-${index}`}
                                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="flex min-w-0 items-start gap-3">
                                        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />

                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="text-sm font-medium">
                                                    {formatDocumentTypeLabel(doc.documentType)}
                                                </p>
                                                <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                    {formatBadge}
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                                                >
                                                    {statusMeta.label}
                                                </span>
                                            </div>

                                            <p className="truncate text-xs text-muted-foreground">
                                                {doc.originalName}
                                                {doc.uploadedAt ? ` · Uploaded ${formatDate(doc.uploadedAt)}` : ""}
                                            </p>

                                            {doc.rejectionReason && (
                                                <p className="text-xs text-red-400">
                                                    Rejection reason: {doc.rejectionReason}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => void openDocumentPreview(doc.documentType)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                        >
                                            <Eye className="h-3.5 w-3.5" />
                                            View Document
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Approved Application - Go to Mechanic Dashboard */}
            {application.status === "approved" && (
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={handleGoToMechanicDashboard}
                        disabled={dashboardLoading || isSwitchingRole}
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {dashboardLoading || isSwitchingRole ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Switching Role...
                            </>
                        ) : (
                            <>
                                Go to Mechanic Dashboard
                                <ArrowRight className="h-4 w-4" />
                            </>
                        )}
                    </button>
                </div>
            )}

            {/* Action buttons */}
            {(application.status === "incomplete" || application.status === "changes_requested") && (
                <div className="flex justify-end">
                    <Link
                        to="/mechanic/onboarding"
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                        {application.status === "changes_requested"
                            ? "Update Application"
                            : "Continue Application"}
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            )}

            <MechanicDocumentPreviewModal
                open={previewOpen}
                onOpenChange={(open) => {
                    setPreviewOpen(open);
                    if (!open) {
                        setPreviewError(null);
                    }
                }}
                loading={previewLoading}
                error={previewError}
                document={previewDoc}
                onRetry={
                    previewDocType
                        ? () => void openDocumentPreview(previewDocType)
                        : undefined
                }
            />
        </div>
    );
}

function DetailItem({
    label,
    value,
    icon,
}: {
    label: string;
    value?: string;
    icon?: React.ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>

            <div className="flex items-start gap-2 text-sm">
                {icon}
                <span className="break-words">{value || "—"}</span>
            </div>
        </div>
    );
}
