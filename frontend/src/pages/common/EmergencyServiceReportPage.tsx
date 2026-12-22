import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    Loader2,
    RefreshCw,
} from "lucide-react";
import { getApiErrorMessage } from "@/api/apiError";
import { EmergencyServiceReportCard } from "@/components/emergency/EmergencyServiceReportCard";
import { ServiceReviewSection } from "@/components/review/ServiceReviewSection";
import { Button } from "@/components/ui/button";
import { emergencyRequestService } from "@/services/EmergencyRequestService";
import { mechanicEmergencyService } from "@/services/mechanic/mechanicEmergencyService";
import type { EmergencyServiceReport } from "@/types/emergencyRequest";

interface EmergencyServiceReportPageProps {
    portal: "mechanic" | "user";
}

export default function EmergencyServiceReportPage({
    portal,
}: EmergencyServiceReportPageProps) {
    const { requestId } = useParams<{ requestId: string }>();
    const location = useLocation();
    const initialReport =
        (location.state as { report?: EmergencyServiceReport } | null)?.report ??
        null;

    const [report, setReport] = useState<EmergencyServiceReport | null>(
        initialReport
    );
    const [loading, setLoading] = useState(Boolean(requestId) && !initialReport);
    const [error, setError] = useState(() =>
        requestId ? "" : "Emergency request ID is missing."
    );

    const detailsPath =
        portal === "mechanic"
            ? `/mechanic/emergency-requests/${requestId}`
            : `/user/emergency-requests/${requestId}`;
    const listPath =
        portal === "mechanic"
            ? "/mechanic/service-requests"
            : "/user/emergency-requests";

    const loadReport = useCallback(async () => {
        if (!requestId) {
            setError("Emergency request ID is missing.");
            setLoading(false);
            return;
        }
        setLoading(true);
        setError("");
        try {
            const fetched =
                portal === "mechanic"
                    ? await mechanicEmergencyService.getServiceReport(requestId)
                    : await emergencyRequestService.getServiceReport(requestId);
            setReport(fetched);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [portal, requestId]);

    useEffect(() => {
        if (!requestId) {
            return;
        }
        let cancelled = false;

        const initReport = async () => {
            try {
                const fetched =
                    portal === "mechanic"
                        ? await mechanicEmergencyService.getServiceReport(requestId)
                        : await emergencyRequestService.getServiceReport(requestId);
                if (!cancelled) {
                    setReport(fetched);
                    setError("");
                }
            } catch (err) {
                if (!cancelled) {
                    setError(getApiErrorMessage(err));
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void initReport();

        return () => {
            cancelled = true;
        };
    }, [portal, requestId]);

    if (loading && !report) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <Loader2 className="size-6 animate-spin text-primary" />
                <span className="ml-3 text-sm text-muted-foreground">
                    Loading service report…
                </span>
            </div>
        );
    }

    if (error && !report) {
        return (
            <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
                <div className="flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                    <div className="space-y-1">
                        <p className="text-sm font-semibold text-destructive">
                            Unable to load service report
                        </p>
                        <p className="text-xs text-muted-foreground">{error}</p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void loadReport()}
                        className="gap-1.5"
                    >
                        <RefreshCw className="size-3.5" />
                        Retry
                    </Button>
                    <Link to={listPath}>
                        <Button variant="ghost" size="sm" className="gap-1.5">
                            <ArrowLeft className="size-3.5" />
                            Back to Requests
                        </Button>
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Link to={detailsPath}>
                    <Button variant="ghost" size="sm" className="gap-2">
                        <ArrowLeft className="size-4" />
                        Back to Request Details
                    </Button>
                </Link>

                <Link to={listPath}>
                    <Button variant="outline" size="sm">
                        {portal === "mechanic"
                            ? "All Service Requests"
                            : "My Emergency History"}
                    </Button>
                </Link>
            </div>

            {report && <EmergencyServiceReportCard report={report} />}

            {portal === "user" && report && requestId && (
                <div className="print:hidden">
                    <ServiceReviewSection
                        serviceType="emergency"
                        serviceId={requestId}
                        serviceStatus="completed"
                        mechanicName={
                            report.mechanic.workshopName ??
                            report.mechanic.fullName
                        }
                    />
                </div>
            )}
        </div>
    );
}

