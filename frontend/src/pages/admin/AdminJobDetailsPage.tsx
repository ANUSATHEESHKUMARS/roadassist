import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    Car,
    CheckCircle2,
    Clock,
    CreditCard,
    FileText,
    IndianRupee,
    MapPin,
    Navigation,
    RefreshCw,
    User,
    Wrench,
    XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmergencyProgressTimeline } from "@/components/emergency/EmergencyProgressTimeline";
import { EmergencyServiceReportCard } from "@/components/emergency/EmergencyServiceReportCard";
import EmergencyTrackingMap from "@/components/emergency/EmergencyTrackingMap";
import { EstimateBreakdownCard } from "@/components/emergency/EstimateBreakdownCard";
import { InspectionDetailsCard } from "@/components/emergency/InspectionDetailsCard";
import { RepairProgressSection } from "@/components/emergency/RepairProgressSection";
import {
    AdminAttentionBadge,
    AdminJobPaymentBadge,
    AdminJobStatusBadge,
    AdminJobTypeBadge,
} from "@/components/admin/jobs/AdminJobStatusBadge";
import { adminJobService } from "@/services/admin/adminJobService";
import { socket } from "@/services/socket/socket";
import type {
    AdminEmergencyJobDetails,
    AdminEmergencyLiveLocationResponse,
    AdminEmergencyServiceReport,
    AdminJobDetails,
    AdminJobTimelineEvent,
    AdminJobUpdatedSocketPayload,
} from "@/types/admin/adminJob";
import type {
    EmergencyPaymentDetail,
    EmergencyRequestDetail,
    MechanicLiveLocation,
} from "@/types/emergencyRequest";
import {
    buildGoogleMapsUrl,
    formatBookingTimingsLabel,
    formatIndiaBookingDate,
    formatIndiaBookingDateTime,
} from "@/utils/scheduledBookingFormat";

function mapToEmergencyRequestDetail(
    details: AdminEmergencyJobDetails
): EmergencyRequestDetail {
    return {
        id: details.jobId,
        userId: details.customerSummary?.userId ?? "",
        vehicleId: details.vehicleSummary?.vehicleId ?? "",
        location: details.location,
        emergencyIssueCategory: details.issueCategory,
        issueTitle: details.issueTitle,
        issueDescription: details.issueDescription,
        issueImages: details.issueImages,
        status: details.status,
        assignedMechanicId: details.mechanicSummary?.userId ?? null,
        rejectedByMechanicIds: [],
        cancellationReason: details.cancellationReason,
        createdAt: details.createdAt,
        updatedAt: details.updatedAt,
        completedAt: details.completedAt,
    };
}

function TimelineListCard({ events }: { events: AdminJobTimelineEvent[] }) {
    return (
        <Card className="border-border bg-card">
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                    <Clock className="size-4 text-primary" />
                    Persisted Lifecycle Events
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
                {events.length === 0 ? (
                    <p className="text-muted-foreground">No recorded timestamps yet.</p>
                ) : (
                    events.map((event) => (
                        <div
                            key={`${event.key}-${event.timestamp ?? "na"}`}
                            className="flex items-start justify-between gap-3 rounded-lg border border-border/60 bg-background/50 p-2.5"
                        >
                            <div className="flex items-start gap-2.5">
                                {event.status === "cancelled" ? (
                                    <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                                ) : event.status === "current" ? (
                                    <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
                                ) : (
                                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                                )}
                                <div>
                                    <p className="font-medium text-foreground">
                                        {event.label}
                                    </p>
                                    {event.detail && (
                                        <p className="text-[11px] text-muted-foreground">
                                            {event.detail}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                {formatIndiaBookingDateTime(event.timestamp)}
                            </span>
                        </div>
                    ))
                )}
            </CardContent>
        </Card>
    );
}

export const AdminJobDetailsPage: React.FC = () => {
    const params = useParams<{ jobType: string; jobId: string }>();
    const jobType =
        params.jobType === "emergency" || params.jobType === "scheduled"
            ? params.jobType
            : null;
    const jobId = params.jobId ?? "";

    const [details, setDetails] = useState<AdminJobDetails | null>(null);
    const [loading, setLoading] = useState<boolean>(Boolean(jobType && jobId));
    const [error, setError] = useState<string | null>(
        jobType && jobId ? null : "Invalid job URL parameters."
    );

    const [liveLocationState, setLiveLocationState] =
        useState<AdminEmergencyLiveLocationResponse | null>(null);
    const [liveSocketLocation, setLiveSocketLocation] =
        useState<MechanicLiveLocation | null>(null);
    const [trackingError, setTrackingError] = useState<string | null>(null);

    const [serviceReport, setServiceReport] =
        useState<AdminEmergencyServiceReport | null>(null);
    const [reportLoading, setReportLoading] = useState<boolean>(false);
    const [reportError, setReportError] = useState<string | null>(null);

    const seqRef = useRef<number>(0);

    const fetchAllDetails = useCallback(async () => {
        if (!jobType || !jobId) return;
        const seq = ++seqRef.current;
        try {
            const loaded = await adminJobService.getJobDetails(jobType, jobId);
            if (seq !== seqRef.current) return;
            setDetails(loaded);
            setError(null);

            if (loaded.jobType === "emergency" && loaded.liveTrackingEligible) {
                try {
                    const live = await adminJobService.getEmergencyLiveLocation(
                        loaded.jobId
                    );
                    if (seq === seqRef.current) {
                        setLiveLocationState(live);
                        setLiveSocketLocation(live.mechanicLocation);
                    }
                } catch {
                    // Non-blocking fallback
                }
            } else {
                setLiveLocationState(null);
                setLiveSocketLocation(null);
            }

            if (loaded.jobType === "emergency" && loaded.serviceReportAvailable) {
                setReportLoading(true);
                adminJobService
                    .getEmergencyServiceReport(loaded.jobId)
                    .then((report) => {
                        if (seq === seqRef.current) {
                            setServiceReport(report);
                            setReportError(null);
                        }
                    })
                    .catch((err: unknown) => {
                        if (seq === seqRef.current) {
                            setReportError(
                                err instanceof Error
                                    ? err.message
                                    : "Unable to load service report"
                            );
                        }
                    })
                    .finally(() => {
                        if (seq === seqRef.current) {
                            setReportLoading(false);
                        }
                    });
            }
        } catch (err: unknown) {
            if (seq !== seqRef.current) return;
            const message =
                (err as { response?: { data?: { message?: string } } })
                    ?.response?.data?.message ??
                (err instanceof Error
                    ? err.message
                    : "Failed to load job details");
            setError(message);
        } finally {
            if (seq === seqRef.current) {
                setLoading(false);
            }
        }
    }, [jobId, jobType]);

    useEffect(() => {
        if (!jobType || !jobId) return;
        let active = true;

        adminJobService
            .getJobDetails(jobType, jobId)
            .then(async (loaded) => {
                if (!active) return;
                setDetails(loaded);
                setError(null);

                if (
                    loaded.jobType === "emergency" &&
                    loaded.liveTrackingEligible
                ) {
                    const live = await adminJobService.getEmergencyLiveLocation(
                        loaded.jobId
                    );
                    if (!active) return;
                    setLiveLocationState(live);
                    setLiveSocketLocation(live.mechanicLocation);
                }

                if (
                    loaded.jobType === "emergency" &&
                    loaded.serviceReportAvailable
                ) {
                    const report =
                        await adminJobService.getEmergencyServiceReport(
                            loaded.jobId
                        );
                    if (!active) return;
                    setServiceReport(report);
                }
            })
            .catch((err: unknown) => {
                if (!active) return;
                const message =
                    (err as { response?: { data?: { message?: string } } })
                        ?.response?.data?.message ??
                    (err instanceof Error
                        ? err.message
                        : "Failed to load job details");
                setError(message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [jobId, jobType]);

    // Real-time monitoring refresh on status transition
    useEffect(() => {
        if (!jobId) return;
        if (!socket.connected) {
            socket.connect();
        }

        const handleAdminUpdate = (payload: AdminJobUpdatedSocketPayload) => {
            if (!payload.jobId || payload.jobId === jobId) {
                void fetchAllDetails();
            }
        };

        socket.on("admin_job_updated", handleAdminUpdate);
        return () => {
            socket.off("admin_job_updated", handleAdminUpdate);
        };
    }, [fetchAllDetails, jobId]);

    // Read-only Admin emergency live tracking subscription strictly when status === "on_the_way"
    const emergencyTrackingEligible = Boolean(
        details?.jobType === "emergency" && details.liveTrackingEligible
    );

    useEffect(() => {
        if (!emergencyTrackingEligible || !jobId) return;
        if (!socket.connected) {
            socket.connect();
        }

        const joinRoom = () => {
            socket.emit("join_admin_emergency_tracking", { requestId: jobId });
        };

        const handleJoined = () => setTrackingError(null);
        const handleLocationUpdated = (location: MechanicLiveLocation) => {
            if (location.requestId === jobId) {
                setLiveSocketLocation(location);
                setTrackingError(null);
            }
        };
        const handleTrackingError = (errPayload: { message?: string }) => {
            setTrackingError(
                errPayload?.message ?? "Live location stream unavailable"
            );
        };

        socket.on("connect", joinRoom);
        socket.on("admin_emergency_tracking_joined", handleJoined);
        socket.on("mechanic_location_updated", handleLocationUpdated);
        socket.on("admin_emergency_tracking_error", handleTrackingError);

        if (socket.connected) {
            joinRoom();
        }

        return () => {
            socket.emit("leave_admin_emergency_tracking", { requestId: jobId });
            socket.off("connect", joinRoom);
            socket.off("admin_emergency_tracking_joined", handleJoined);
            socket.off("mechanic_location_updated", handleLocationUpdated);
            socket.off("admin_emergency_tracking_error", handleTrackingError);
        };
    }, [emergencyTrackingEligible, jobId]);

    const mappedEmergencyPayment: EmergencyPaymentDetail | null = useMemo(() => {
        if (!details || details.jobType !== "emergency" || !details.payment) {
            return null;
        }
        return {
            paymentId: details.payment.paymentId,
            estimateId: details.payment.estimateId,
            estimateRevision: details.payment.estimateRevision,
            amount: details.payment.amount,
            currency: details.payment.currency,
            status: details.payment.status,
            razorpayOrderId: details.payment.razorpayOrderId,
            razorpayPaymentId: details.payment.razorpayPaymentId,
            paidAt: details.payment.paidAt,
            failureReason: details.payment.failureReason,
        };
    }, [details]);

    if (loading) {
        return (
            <div className="space-y-4">
                <div className="h-10 w-48 animate-pulse rounded bg-muted" />
                <div className="h-44 animate-pulse rounded-xl bg-muted/60" />
                <div className="h-64 animate-pulse rounded-xl bg-muted/60" />
            </div>
        );
    }

    if (error || !details) {
        return (
            <Card className="border-destructive/30 bg-card">
                <CardContent className="space-y-4 p-6">
                    <p className="text-sm font-medium text-destructive">
                        {error ?? "Job details could not be loaded."}
                    </p>
                    <Link
                        to="/admin/jobs"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                        <ArrowLeft className="size-4" />
                        Back to Job Monitoring
                    </Link>
                </CardContent>
            </Card>
        );
    }

    const activeMechanicLocation =
        liveSocketLocation ?? liveLocationState?.mechanicLocation ?? null;

    return (
        <div className="space-y-6">
            {/* Top Navigation & Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                    <Link
                        to="/admin/jobs"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                        <ArrowLeft className="size-3.5" />
                        Back to Job Monitoring
                    </Link>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="font-mono text-2xl font-bold text-foreground">
                            {details.jobReference}
                        </h1>
                        <AdminJobTypeBadge jobType={details.jobType} />
                        <AdminJobStatusBadge
                            jobType={details.jobType}
                            status={details.status}
                        />
                        {details.needsAttention && (
                            <AdminAttentionBadge
                                reason={details.needsAttentionReason}
                            />
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Job ID:{" "}
                        <span className="font-mono">{details.jobId}</span> • Created{" "}
                        {formatIndiaBookingDateTime(details.createdAt)}
                    </p>
                </div>

                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        setLoading(true);
                        void fetchAllDetails();
                    }}
                    className="gap-1.5 self-start"
                >
                    <RefreshCw className="size-3.5" />
                    Refresh Details
                </Button>
            </div>

            {details.needsAttention && details.needsAttentionReason && (
                <div className="flex items-center gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
                    <AlertTriangle className="size-4 shrink-0 text-amber-400" />
                    <span>
                        <strong>Attention Required:</strong>{" "}
                        {details.needsAttentionReason}
                    </span>
                </div>
            )}

            {/* Participants & Vehicle Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Card className="border-border bg-card">
                    <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <User className="size-4 text-primary" />
                            Customer
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs">
                        {details.customerSummary ? (
                            <>
                                <p className="font-semibold text-foreground">
                                    {details.customerSummary.fullName}
                                </p>
                                <p className="text-muted-foreground">
                                    {details.customerSummary.email}
                                </p>
                                {details.customerSummary.phoneNumber && (
                                    <p className="font-mono text-muted-foreground">
                                        {details.customerSummary.phoneNumber}
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="text-muted-foreground">
                                Customer profile unavailable
                            </p>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Wrench className="size-4 text-primary" />
                            Assigned Mechanic
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs">
                        {details.mechanicSummary ? (
                            <>
                                <p className="font-semibold text-foreground">
                                    {details.mechanicSummary.fullName}
                                </p>
                                {details.mechanicSummary.workshopName && (
                                    <p className="text-foreground/80">
                                        {details.mechanicSummary.workshopName}
                                    </p>
                                )}
                                <p className="text-muted-foreground">
                                    {details.mechanicSummary.email}
                                </p>
                                {details.mechanicSummary.phoneNumber && (
                                    <p className="font-mono text-muted-foreground">
                                        {details.mechanicSummary.phoneNumber}
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="text-amber-400">
                                Not yet assigned to any mechanic
                            </p>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-border bg-card">
                    <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Car className="size-4 text-primary" />
                            Vehicle
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs">
                        {details.vehicleSummary ? (
                            <>
                                <p className="font-semibold text-foreground">
                                    {details.vehicleSummary.brand}{" "}
                                    {details.vehicleSummary.model} (
                                    {details.vehicleSummary.year})
                                </p>
                                <p className="font-mono text-foreground/90">
                                    {details.vehicleSummary.registrationNumber}
                                </p>
                                <p className="capitalize text-muted-foreground">
                                    {details.vehicleSummary.vehicleType} •{" "}
                                    {details.vehicleSummary.fuelType} •{" "}
                                    {details.vehicleSummary.color}
                                </p>
                            </>
                        ) : (
                            <p className="text-muted-foreground">
                                Vehicle details unavailable
                            </p>
                        )}
                    </CardContent>
                </Card>
            </div>

            {details.jobType === "emergency" ? (
                <>
                    {/* Emergency Summary + Location */}
                    <Card className="border-border bg-card">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <MapPin className="size-4 text-primary" />
                                Emergency Request Summary &amp; Location
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
                            <div className="space-y-1.5">
                                <p className="text-muted-foreground">Issue Title</p>
                                <p className="text-sm font-semibold text-foreground">
                                    {details.issueTitle}
                                </p>
                                <p className="capitalize text-muted-foreground">
                                    Category:{" "}
                                    {details.issueCategory.replace(/_/g, " ")}
                                </p>
                                {details.issueDescription && (
                                    <p className="pt-1 text-foreground/90">
                                        {details.issueDescription}
                                    </p>
                                )}
                                {details.cancellationReason && (
                                    <p className="pt-1 text-destructive">
                                        Cancellation reason:{" "}
                                        {details.cancellationReason}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <p className="text-muted-foreground">
                                    Customer Location
                                </p>
                                <p className="font-medium text-foreground">
                                    {details.location.address ??
                                        "Pinned coordinates"}
                                </p>
                                <p className="font-mono text-muted-foreground">
                                    {details.location.latitude.toFixed(5)},{" "}
                                    {details.location.longitude.toFixed(5)}
                                </p>
                                <a
                                    href={buildGoogleMapsUrl(
                                        details.location.latitude,
                                        details.location.longitude
                                    )}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                                >
                                    Open in Google Maps
                                </a>
                            </div>

                            {details.issueImages.length > 0 && (
                                <div className="md:col-span-2">
                                    <p className="mb-2 text-muted-foreground">
                                        Submitted Issue Photos
                                    </p>
                                    <div className="flex flex-wrap gap-3">
                                        {details.issueImages.map((src, idx) => (
                                            <a
                                                key={`${src}-${idx}`}
                                                href={src}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="block overflow-hidden rounded-lg border border-border"
                                            >
                                                <img
                                                    src={src}
                                                    alt={`Issue ${idx + 1}`}
                                                    className="h-24 w-32 object-cover"
                                                />
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Read-Only Live Location Tracking Section */}
                    <Card className="border-border bg-card">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Navigation className="size-4 text-primary" />
                                Live Mechanic Location Monitoring
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 text-xs">
                            {!details.liveTrackingEligible ? (
                                <div className="rounded-lg border border-border/60 bg-background/50 p-4 text-muted-foreground">
                                    {details.status === "arrived" ||
                                    details.status === "completed"
                                        ? "Live tracking ended once the mechanic arrived at the breakdown location."
                                        : "Live tracking is only active while the mechanic status is On The Way."}
                                </div>
                            ) : activeMechanicLocation ? (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                                        <span>
                                            Last GPS ping:{" "}
                                            <strong className="text-foreground">
                                                {formatIndiaBookingDateTime(
                                                    activeMechanicLocation.updatedAt
                                                )}
                                            </strong>
                                        </span>
                                        <span className="font-mono">
                                            Accuracy: ±
                                            {Math.round(
                                                activeMechanicLocation.accuracy
                                            )}
                                            m
                                        </span>
                                    </div>
                                    <EmergencyTrackingMap
                                        customerLocation={details.location}
                                        mechanicLocation={activeMechanicLocation}
                                    />
                                </>
                            ) : (
                                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-300">
                                    {trackingError ??
                                        liveLocationState?.unavailableReason ??
                                        "Waiting for mechanic live GPS broadcast (cached GPS expires after 5 minutes without movement)."}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Progress Timeline & Sub-workflow Components */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <EmergencyProgressTimeline
                            request={mapToEmergencyRequestDetail(details)}
                            inspection={details.inspection}
                            latestEstimate={details.latestEstimate}
                            payment={mappedEmergencyPayment}
                            repair={details.repair}
                        />
                        <TimelineListCard events={details.timeline} />
                    </div>

                    {details.inspection && (
                        <InspectionDetailsCard inspection={details.inspection} />
                    )}

                    {details.latestEstimate && (
                        <EstimateBreakdownCard
                            estimate={details.latestEstimate}
                            history={details.estimateHistory}
                            canCustomerRespond={false}
                        />
                    )}

                    {details.payment && (
                        <Card className="border-border bg-card">
                            <CardHeader className="pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <CreditCard className="size-4 text-primary" />
                                        Emergency Payment Status
                                    </CardTitle>
                                    <AdminJobPaymentBadge
                                        paymentStatus={details.payment.status}
                                    />
                                </div>
                            </CardHeader>
                            <CardContent className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                                <div>
                                    <p className="text-muted-foreground">Amount</p>
                                    <p className="font-mono text-sm font-semibold text-foreground">
                                        ₹{details.payment.amount}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">
                                        Estimate Rev
                                    </p>
                                    <p className="font-mono text-foreground">
                                        #{details.payment.estimateRevision}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Order ID</p>
                                    <p className="truncate font-mono text-foreground">
                                        {details.payment.razorpayOrderId}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-muted-foreground">Paid At</p>
                                    <p className="text-foreground">
                                        {formatIndiaBookingDateTime(
                                            details.payment.paidAt
                                        )}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {details.repair && (
                        <RepairProgressSection
                            repair={details.repair}
                            isMechanic={false}
                            canStartRepair={false}
                        />
                    )}

                    {details.serviceReportAvailable && (
                        <div className="space-y-3">
                            {reportLoading && (
                                <div className="h-40 animate-pulse rounded-xl bg-muted/60" />
                            )}
                            {reportError && (
                                <Card className="border-destructive/30 bg-card">
                                    <CardContent className="p-4 text-xs text-destructive">
                                        {reportError}
                                    </CardContent>
                                </Card>
                            )}
                            {serviceReport && (
                                <EmergencyServiceReportCard
                                    report={serviceReport}
                                />
                            )}
                        </div>
                    )}
                </>
            ) : (
                <>
                    {/* Scheduled Booking Details */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <Card className="border-border bg-card">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <FileText className="size-4 text-primary" />
                                    Scheduled Service Information
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-xs">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <p className="text-muted-foreground">
                                            Service Type
                                        </p>
                                        <p className="font-semibold text-foreground">
                                            {details.serviceType}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">
                                            Booking Fee
                                        </p>
                                        <p className="font-mono text-sm font-semibold text-foreground">
                                            ₹{details.bookingAmount}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">
                                            Scheduled Date
                                        </p>
                                        <p className="text-foreground">
                                            {formatIndiaBookingDate(
                                                details.scheduledDate
                                            )}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-muted-foreground">
                                            Shift Slot
                                        </p>
                                        <p className="text-foreground">
                                            {formatBookingTimingsLabel(
                                                details.slot
                                            )}
                                        </p>
                                    </div>
                                </div>

                                <div>
                                    <p className="text-muted-foreground">
                                        Service Address
                                    </p>
                                    <p className="font-medium text-foreground">
                                        {details.serviceAddress}
                                    </p>
                                    {details.latitude !== undefined &&
                                        details.longitude !== undefined && (
                                            <a
                                                href={buildGoogleMapsUrl(
                                                    details.latitude,
                                                    details.longitude
                                                )}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-1 inline-block text-primary underline-offset-4 hover:underline"
                                            >
                                                Open Coordinates in Google Maps
                                            </a>
                                        )}
                                </div>

                                {details.problemDescription && (
                                    <div>
                                        <p className="text-muted-foreground">
                                            Customer Notes
                                        </p>
                                        <p className="text-foreground/90">
                                            {details.problemDescription}
                                        </p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <TimelineListCard events={details.timeline} />
                    </div>

                    {/* Scheduled Payment & Dynamic Allocation Split */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <Card className="border-border bg-card">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <CreditCard className="size-4 text-primary" />
                                        Payment Summary
                                    </CardTitle>
                                    <AdminJobPaymentBadge
                                        paymentStatus={
                                            details.payment?.status ?? "unpaid"
                                        }
                                    />
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2 text-xs">
                                {details.payment ? (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <p className="text-muted-foreground">
                                                Amount
                                            </p>
                                            <p className="font-mono text-sm font-semibold text-foreground">
                                                ₹{details.payment.amount}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">
                                                Order ID
                                            </p>
                                            <p className="truncate font-mono text-foreground">
                                                {
                                                    details.payment
                                                        .razorpayOrderId
                                                }
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">
                                                Payment ID
                                            </p>
                                            <p className="truncate font-mono text-foreground">
                                                {details.payment
                                                    .razorpayPaymentId ?? "-"}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">
                                                Paid At
                                            </p>
                                            <p className="text-foreground">
                                                {formatIndiaBookingDateTime(
                                                    details.payment.paidAt
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-muted-foreground">
                                        No captured payment record yet.
                                    </p>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-border bg-card">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <IndianRupee className="size-4 text-primary" />
                                    Wallet Allocation Split (Read-Only)
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-xs">
                                {details.allocation ? (
                                    <>
                                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                            <div className="rounded-lg border border-border/60 bg-background/50 p-2.5">
                                                <p className="text-muted-foreground">
                                                    Total
                                                </p>
                                                <p className="font-mono text-sm font-bold text-foreground">
                                                    ₹
                                                    {
                                                        details.allocation
                                                            .totalAmount
                                                    }
                                                </p>
                                            </div>
                                            <div className="rounded-lg border border-border/60 bg-background/50 p-2.5">
                                                <p className="text-muted-foreground">
                                                    Mechanic
                                                </p>
                                                <p className="font-mono text-sm font-bold text-emerald-400">
                                                    ₹
                                                    {
                                                        details.allocation
                                                            .mechanicShare
                                                    }
                                                </p>
                                            </div>
                                            <div className="rounded-lg border border-border/60 bg-background/50 p-2.5">
                                                <p className="text-muted-foreground">
                                                    Admin Pool
                                                </p>
                                                <p className="font-mono text-sm font-bold text-blue-400">
                                                    ₹
                                                    {
                                                        details.allocation
                                                            .adminShare
                                                    }
                                                </p>
                                            </div>
                                            <div className="rounded-lg border border-border/60 bg-background/50 p-2.5">
                                                <p className="text-muted-foreground">
                                                    Platform
                                                </p>
                                                <p className="font-mono text-sm font-bold text-primary">
                                                    ₹
                                                    {
                                                        details.allocation
                                                            .superAdminShare
                                                    }
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                                            <span>
                                                Allocation:{" "}
                                                <strong className="capitalize text-foreground">
                                                    {details.allocation.status}
                                                </strong>
                                            </span>
                                            <span>
                                                Settlement:{" "}
                                                <strong className="capitalize text-foreground">
                                                    {(
                                                        details.allocation
                                                            .settlementStatus ??
                                                        "pending"
                                                    ).replace(/_/g, " ")}
                                                </strong>
                                            </span>
                                        </div>
                                    </>
                                ) : (
                                    <p className="text-muted-foreground">
                                        Payment allocation record will appear once booking payment is captured.
                                    </p>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}
        </div>
    );
};

export default AdminJobDetailsPage;
