import { useCallback, useEffect, useRef, useState } from "react";
import type { ElementType } from "react";
import type { EmergencyRequestDetail } from "@/types/emergencyRequest";
import { mechanicEmergencyService } from "@/services/mechanic/mechanicEmergencyService";
import { complaintService } from "@/services/complaint/complaintService";
import type { MechanicDisciplinaryStatus } from "@/types/complaint";
import { MechanicDisciplinaryBanner } from "@/components/mechanic/MechanicDisciplinaryBanner";
import { useToast } from "@/components/ui/toast/ToastProvider";

import {socket} from "@/services/socket/socket"
import {
    Activity,
    CalendarDays,
    CheckCircle2,
    Clock3,
    MapPin,
    MapPinned,
    Navigation,
    ShieldCheck,
    XCircle,
    BriefcaseBusiness,
    Power,
    Loader2,
} from "lucide-react";

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    acquireAccurateCurrentLocation,
    formatApproximateAccuracy,
    GeolocationAcquisitionError,
    isValidCoordinatePair,
    type GeolocationAccuracyQuality,
} from "@/utils/geolocation";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";

export default function MechanicDashboardPage() {
    const navigate = useNavigate();
    const { showToast } = useToast();

    const user = useAuthStore((state) => state.user);

    // ── Availability ──────────────────────────────────────────────
    const [isOnline, setIsOnline] = useState(false);
    const [locationFresh, setLocationFresh] = useState(false);
    const [availabilityLoading, setAvailabilityLoading] = useState(false);
    const [disciplinaryStatus, setDisciplinaryStatus] =
        useState<MechanicDisciplinaryStatus | null>(null);

    const isOperationallyRestricted =
        disciplinaryStatus?.effectiveOperationalStatus === "suspended" ||
        disciplinaryStatus?.effectiveOperationalStatus === "banned";

    // ── Location ──────────────────────────────────────────────────
    const [locationEnabled, setLocationEnabled] = useState(false);
    const [locationCoords, setLocationCoords] = useState<{
        latitude: number;
        longitude: number;
    } | null>(null);
    const [locationLabel, setLocationLabel] = useState("Location not enabled");
    const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
    const [locationQuality, setLocationQuality] =
        useState<GeolocationAccuracyQuality | null>(null);
    const [locationStatusMessage, setLocationStatusMessage] = useState("");
    const [locationWarning, setLocationWarning] = useState("");
    const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationError, setLocationError] = useState("");
    const isOnlineRef = useRef(isOnline);
    const locationFreshRef = useRef(locationFresh);
    const mountedRef = useRef(true);
    const locationRequestSeqRef = useRef(0);
    const locationAbortRef = useRef<AbortController | null>(null);
    const confirmedLocationRef = useRef<{
        locationEnabled: boolean;
        locationCoords: { latitude: number; longitude: number } | null;
        locationLabel: string;
        locationFresh: boolean;
        lastSyncedAt: string | null;
        locationAccuracy: number | null;
        locationQuality: GeolocationAccuracyQuality | null;
        locationWarning: string;
    }>({
        locationEnabled: false,
        locationCoords: null,
        locationLabel: "Location not enabled",
        locationFresh: false,
        lastSyncedAt: null,
        locationAccuracy: null,
        locationQuality: null,
        locationWarning: "",
    });

    const cancelActiveLocationAcquisition = useCallback(() => {
        locationRequestSeqRef.current += 1;
        locationAbortRef.current?.abort();
        locationAbortRef.current = null;
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            cancelActiveLocationAcquisition();
        };
    }, [cancelActiveLocationAcquisition]);

    const isLocationExpired = isOnline && !locationFresh;
    const isDiscoverableOnline =
        isOnline && locationFresh && locationEnabled && Boolean(locationCoords);
    const isDiscoverableRef = useRef(isDiscoverableOnline);

    useEffect(() => {
        isOnlineRef.current = isOnline;
        locationFreshRef.current = locationFresh;
        isDiscoverableRef.current = isDiscoverableOnline;
    }, [isOnline, locationFresh, isDiscoverableOnline]);

    const [nearbyRequests, setNearbyRequests] = useState<
        EmergencyRequestDetail[]
    >([]);
    const [nearbyLoading, setNearbyLoading] = useState(false);

    const fetchNearby = useCallback(async () => {
        if (!isDiscoverableRef.current) return;
        setNearbyLoading(true);
        try {
            const data =
                await mechanicEmergencyService.getNearbyRequests();
            setNearbyRequests(data);
        } catch {
            // Avoid wiping displayed requests on transient polling errors
        } finally {
            setNearbyLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        const restoreAvailability = async () => {
            try {
                const state = await mechanicEmergencyService.getAvailability();
                if (!active) return;

                setIsOnline(state.isAvailable);
                setLocationFresh(state.locationFresh);

                const restoredLat = state.latitude;
                const restoredLng = state.longitude;
                if (
                    typeof restoredLat === "number" &&
                    typeof restoredLng === "number" &&
                    isValidCoordinatePair(restoredLat, restoredLng) &&
                    !(restoredLat === 0 && restoredLng === 0)
                ) {
                    const coords = {
                        latitude: restoredLat,
                        longitude: restoredLng,
                    };
                    const label = `${restoredLat.toFixed(4)}, ${restoredLng.toFixed(4)}`;
                    setLocationEnabled(true);
                    setLocationCoords(coords);
                    setLocationLabel(label);
                    setLastSyncedAt(state.updatedAt ?? null);
                    confirmedLocationRef.current = {
                        locationEnabled: true,
                        locationCoords: coords,
                        locationLabel: label,
                        locationFresh: state.locationFresh,
                        lastSyncedAt: state.updatedAt ?? null,
                        locationAccuracy: null,
                        locationQuality: null,
                        locationWarning: "",
                    };
                } else {
                    setLocationEnabled(false);
                    setLocationCoords(null);
                    setLocationLabel("Location not enabled");
                    setLastSyncedAt(null);
                    confirmedLocationRef.current = {
                        locationEnabled: false,
                        locationCoords: null,
                        locationLabel: "Location not enabled",
                        locationFresh: false,
                        lastSyncedAt: null,
                        locationAccuracy: null,
                        locationQuality: null,
                        locationWarning: "",
                    };
                }

                if (state.isAvailable && !state.locationFresh) {
                    setLocationError(
                        "Your live location has expired, so discovery is paused. Click Refresh Location to become discoverable again."
                    );
                } else {
                    setLocationError("");
                }
            } catch {
                // Keep initial offline defaults if availability state fails to load
            }
        };

        void restoreAvailability();

        const loadDisciplinaryStatus = async () => {
            try {
                const status =
                    await complaintService.getMechanicDisciplinaryStatus();
                if (active) {
                    setDisciplinaryStatus(status);
                }
            } catch {
                // Non-fatal on initial load
            }
        };
        void loadDisciplinaryStatus();

        const handleComplaintSocket = () => {
            void loadDisciplinaryStatus();
        };
        socket.on("mechanic_complaint_updated", handleComplaintSocket);

        return () => {
            active = false;
            socket.off("mechanic_complaint_updated", handleComplaintSocket);
        };
    }, []);

    useEffect(() => {
        if (!isDiscoverableOnline) {
            return;
        }

        const handleNewEmergencyRequest = (
            request: EmergencyRequestDetail
        ) => {
            setNearbyRequests((previousRequests) => {
                const requestId = request.id ?? request._id;

                const alreadyExists = previousRequests.some(
                    (item) => (item.id ?? item._id) === requestId
                );

                if (alreadyExists) {
                    return previousRequests;
                }

                return [request, ...previousRequests];
            });

            showToast(
                "A new emergency request has arrived!",
                "success"
            );
        };

        // MechanicLayout owns the shared socket connection lifecycle; only manage page listeners here.
        socket.on("new_emergency_request", handleNewEmergencyRequest);

        return () => {
            socket.off("new_emergency_request", handleNewEmergencyRequest);
        };
    }, [isDiscoverableOnline, showToast]);

    useEffect(() => {
        if (!isDiscoverableOnline) {
            return;
        }

        const initialTimer = setTimeout(() => {
            void fetchNearby();
        }, 0);

        const handleVisibilityChange = () => {
            if (
                document.visibilityState === "visible" &&
                isDiscoverableRef.current
            ) {
                void fetchNearby();
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => {
            clearTimeout(initialTimer);
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };
    }, [isDiscoverableOnline, fetchNearby]);

    const restoreConfirmedLocationState = () => {
        const prev = confirmedLocationRef.current;
        setLocationEnabled(prev.locationEnabled);
        setLocationCoords(prev.locationCoords);
        setLocationLabel(prev.locationLabel);
        setLocationFresh(prev.locationFresh);
        setLastSyncedAt(prev.lastSyncedAt);
        setLocationAccuracy(prev.locationAccuracy);
        setLocationQuality(prev.locationQuality);
        setLocationWarning(prev.locationWarning);
    };

    const handleAvailabilityChange = async () => {
        if (availabilityLoading) {
            return;
        }

        if (isOnline) {
            // Cancel any in-flight GPS location acquisition so delayed callbacks cannot re-activate online state
            cancelActiveLocationAcquisition();
            setLocationLoading(false);
            setLocationStatusMessage("");
            setAvailabilityLoading(true);
            try {
                const updated =
                    await mechanicEmergencyService.updateAvailability(false);
                if (!mountedRef.current) return;
                setIsOnline(updated.isAvailable);
                setLocationFresh(updated.locationFresh);
                confirmedLocationRef.current = {
                    ...confirmedLocationRef.current,
                    locationFresh: updated.locationFresh,
                };
                setNearbyRequests([]);
                setLocationError("");
                showToast("You are now offline.", "info");
            } catch {
                if (mountedRef.current) {
                    showToast("Failed to go offline.", "error");
                }
            } finally {
                if (mountedRef.current) {
                    setAvailabilityLoading(false);
                }
            }
            return;
        }

        if (isOperationallyRestricted) {
            showToast(
                "You cannot activate availability while your mechanic services are suspended or banned.",
                "error"
            );
            return;
        }

        // Turning availability ON: always acquire fresh verified current GPS before backend activation
        cancelActiveLocationAcquisition();
        const seq = locationRequestSeqRef.current;
        const controller = new AbortController();
        locationAbortRef.current = controller;

        setAvailabilityLoading(true);
        setLocationLoading(true);
        setLocationError("");
        setLocationWarning("");
        setLocationStatusMessage("Fetching current location…");

        try {
            const acquired = await acquireAccurateCurrentLocation({
                signal: controller.signal,
                onStatusChange: (phase, bestAcc) => {
                    if (
                        !mountedRef.current ||
                        locationRequestSeqRef.current !== seq
                    ) {
                        return;
                    }
                    setLocationStatusMessage(
                        phase === "refining" && bestAcc !== undefined
                            ? `Improving location accuracy (±${Math.round(bestAcc)} m)…`
                            : "Fetching current location…"
                    );
                },
            });

            if (
                !mountedRef.current ||
                locationRequestSeqRef.current !== seq ||
                controller.signal.aborted
            ) {
                return;
            }

            if (acquired.latitude === 0 && acquired.longitude === 0) {
                throw new GeolocationAcquisitionError(
                    "INVALID_COORDINATES",
                    "Invalid GPS coordinates received (0, 0). Please retry with live GPS enabled."
                );
            }

            const updated = await mechanicEmergencyService.updateAvailability(
                true,
                acquired.latitude,
                acquired.longitude
            );

            if (
                !mountedRef.current ||
                locationRequestSeqRef.current !== seq ||
                controller.signal.aborted
            ) {
                return;
            }

            const confirmedLat = updated.latitude;
            const confirmedLng = updated.longitude;
            if (
                typeof confirmedLat !== "number" ||
                typeof confirmedLng !== "number" ||
                !isValidCoordinatePair(confirmedLat, confirmedLng) ||
                !updated.isAvailable
            ) {
                throw new Error(
                    "Server did not confirm active availability with valid coordinates."
                );
            }

            const confirmedCoords = {
                latitude: confirmedLat,
                longitude: confirmedLng,
            };
            const confirmedLabel = `${confirmedLat.toFixed(4)}, ${confirmedLng.toFixed(4)}`;
            const warningText =
                acquired.quality === "low"
                    ? `GPS accuracy is limited (${formatApproximateAccuracy(acquired.accuracy)}) Emergency requests will use this position; retry outdoors for a tighter fix.`
                    : "";

            setIsOnline(true);
            setLocationFresh(updated.locationFresh);
            setLocationEnabled(true);
            setLocationCoords(confirmedCoords);
            setLocationLabel(confirmedLabel);
            setLastSyncedAt(updated.updatedAt ?? new Date(acquired.timestamp).toISOString());
            setLocationAccuracy(acquired.accuracy);
            setLocationQuality(acquired.quality);
            setLocationWarning(warningText);
            setLocationError("");
            confirmedLocationRef.current = {
                locationEnabled: true,
                locationCoords: confirmedCoords,
                locationLabel: confirmedLabel,
                locationFresh: updated.locationFresh,
                lastSyncedAt: updated.updatedAt ?? new Date(acquired.timestamp).toISOString(),
                locationAccuracy: acquired.accuracy,
                locationQuality: acquired.quality,
                locationWarning: warningText,
            };

            showToast(
                "You are now online! Nearby requests will appear.",
                "success"
            );
        } catch (err) {
            if (!mountedRef.current || locationRequestSeqRef.current !== seq) {
                return;
            }
            if (
                err instanceof GeolocationAcquisitionError &&
                err.code === "CANCELLED"
            ) {
                return;
            }

            // Fail closed: keep mechanic offline and restore previous confirmed baseline
            setIsOnline(false);
            restoreConfirmedLocationState();
            const message =
                err instanceof GeolocationAcquisitionError
                    ? err.message
                    : "Unable to activate availability right now. Ensure GPS is enabled and backend sync succeeds, then retry.";
            setLocationError(message);
            showToast(message, "error");
        } finally {
            if (locationAbortRef.current === controller) {
                locationAbortRef.current = null;
            }
            if (mountedRef.current && locationRequestSeqRef.current === seq) {
                setAvailabilityLoading(false);
                setLocationLoading(false);
                setLocationStatusMessage("");
            }
        }
    };

    const handleEnableLocation = async () => {
        if (locationLoading || availabilityLoading) {
            return;
        }

        cancelActiveLocationAcquisition();
        const seq = locationRequestSeqRef.current;
        const controller = new AbortController();
        locationAbortRef.current = controller;

        setLocationLoading(true);
        setLocationError("");
        setLocationStatusMessage("Fetching current location…");

        try {
            const acquired = await acquireAccurateCurrentLocation({
                signal: controller.signal,
                onStatusChange: (phase, bestAcc) => {
                    if (
                        !mountedRef.current ||
                        locationRequestSeqRef.current !== seq
                    ) {
                        return;
                    }
                    setLocationStatusMessage(
                        phase === "refining" && bestAcc !== undefined
                            ? `Improving location accuracy (±${Math.round(bestAcc)} m)…`
                            : "Fetching current location…"
                    );
                },
            });

            if (
                !mountedRef.current ||
                locationRequestSeqRef.current !== seq ||
                controller.signal.aborted
            ) {
                return;
            }

            if (acquired.latitude === 0 && acquired.longitude === 0) {
                throw new GeolocationAcquisitionError(
                    "INVALID_COORDINATES",
                    "Invalid GPS coordinates received (0, 0). Please try again."
                );
            }

            const warningText =
                acquired.quality === "low"
                    ? `GPS accuracy is limited (${formatApproximateAccuracy(acquired.accuracy)}) Consider retrying outdoors.`
                    : "";

            if (isOnlineRef.current) {
                try {
                    const updated =
                        await mechanicEmergencyService.updateAvailability(
                            true,
                            acquired.latitude,
                            acquired.longitude
                        );

                    if (
                        !mountedRef.current ||
                        locationRequestSeqRef.current !== seq ||
                        controller.signal.aborted
                    ) {
                        return;
                    }

                    const syncedLat = updated.latitude;
                    const syncedLng = updated.longitude;
                    if (
                        typeof syncedLat !== "number" ||
                        typeof syncedLng !== "number" ||
                        !isValidCoordinatePair(syncedLat, syncedLng)
                    ) {
                        throw new Error("Invalid location returned from backend");
                    }

                    const syncedCoords = {
                        latitude: syncedLat,
                        longitude: syncedLng,
                    };
                    const syncedLabel = `${syncedLat.toFixed(4)}, ${syncedLng.toFixed(4)}`;
                    const syncedTime =
                        updated.updatedAt ??
                        new Date(acquired.timestamp).toISOString();

                    setIsOnline(updated.isAvailable);
                    setLocationEnabled(true);
                    setLocationCoords(syncedCoords);
                    setLocationLabel(syncedLabel);
                    setLocationFresh(updated.locationFresh);
                    setLastSyncedAt(syncedTime);
                    setLocationAccuracy(acquired.accuracy);
                    setLocationQuality(acquired.quality);
                    setLocationWarning(warningText);
                    confirmedLocationRef.current = {
                        locationEnabled: true,
                        locationCoords: syncedCoords,
                        locationLabel: syncedLabel,
                        locationFresh: updated.locationFresh,
                        lastSyncedAt: syncedTime,
                        locationAccuracy: acquired.accuracy,
                        locationQuality: acquired.quality,
                        locationWarning: warningText,
                    };
                    setLocationError("");
                    showToast("Location refreshed and synced.", "success");
                } catch {
                    if (!mountedRef.current || locationRequestSeqRef.current !== seq) {
                        return;
                    }
                    restoreConfirmedLocationState();
                    setLocationError(
                        "Failed to sync refreshed location with server. Your active location was not updated — please check your connection and try again."
                    );
                    showToast("Failed to sync refreshed location.", "error");
                }
                return;
            }

            // Offline GPS preview (clicking Go Online still re-verifies fresh GPS at activation time)
            setLocationEnabled(true);
            setLocationCoords({
                latitude: acquired.latitude,
                longitude: acquired.longitude,
            });
            setLocationLabel(
                `${acquired.latitude.toFixed(4)}, ${acquired.longitude.toFixed(4)}`
            );
            setLocationAccuracy(acquired.accuracy);
            setLocationQuality(acquired.quality);
            setLocationWarning(warningText);
        } catch (err) {
            if (!mountedRef.current || locationRequestSeqRef.current !== seq) {
                return;
            }
            if (
                err instanceof GeolocationAcquisitionError &&
                err.code === "CANCELLED"
            ) {
                return;
            }
            setLocationError(
                err instanceof Error
                    ? err.message
                    : "Unable to get your location. Please try again."
            );
        } finally {
            if (locationAbortRef.current === controller) {
                locationAbortRef.current = null;
            }
            if (mountedRef.current && locationRequestSeqRef.current === seq) {
                setLocationLoading(false);
                setLocationStatusMessage("");
            }
        }
    };

    return (
        <div className="min-h-screen bg-background text-foreground">
            <div className="flex min-h-screen">

                {/* Main Content */}
                <div className="min-w-0 flex-1">
                    {/* Header */}


                    {/* Dashboard Content */}
                    <main className="space-y-6 p-4 sm:p-6 lg:p-8">
                        {/* Welcome */}
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight">
                                    Welcome back,{" "}
                                    {user?.fullName ?? "Mechanic"}
                                </h1>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Here's what's happening with your
                                    services today.
                                </p>
                            </div>

                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <ShieldCheck className="size-4 text-primary" />
                                Verified Mechanic
                            </div>
                        </div>

                        <MechanicDisciplinaryBanner
                            status={disciplinaryStatus}
                        />

                        {/* Availability and Location */}
                        <Card className="border-primary/20">
                            <CardContent className="p-4 sm:p-5">
                                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                                    <div className="flex items-start gap-3">
                                        <div
                                            className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${isDiscoverableOnline
                                                ? "bg-emerald-500/10 text-emerald-400"
                                                : isLocationExpired
                                                    ? "bg-amber-500/10 text-amber-400"
                                                    : "bg-muted text-muted-foreground"
                                                }`}
                                        >
                                            <Power className="size-5" />
                                        </div>

                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h2 className="font-semibold">
                                                    Mechanic Availability
                                                </h2>

                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${isDiscoverableOnline
                                                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                                        : isLocationExpired
                                                            ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                                                            : "border-border bg-muted text-muted-foreground"
                                                        }`}
                                                >
                                                    {isDiscoverableOnline
                                                        ? "ONLINE"
                                                        : isLocationExpired
                                                            ? "Location Expired"
                                                            : "OFFLINE"}
                                                </span>
                                            </div>

                                            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
                                                {isDiscoverableOnline
                                                    ? "You are visible to nearby customers and can receive service requests."
                                                    : isLocationExpired
                                                        ? "Your live location has expired, so discovery is paused. Refresh your location to become discoverable again."
                                                        : "Go online when you're ready to receive nearby service requests."}
                                            </p>
                                        </div>
                                    </div>

                                    <Button
                                        onClick={handleAvailabilityChange}
                                        variant={
                                            isOnline ? "outline" : "default"
                                        }
                                        className="w-full sm:w-auto"
                                        disabled={
                                            availabilityLoading ||
                                            (!isOnline &&
                                                isOperationallyRestricted)
                                        }
                                    >
                                        {availabilityLoading ? (
                                            <Loader2 className="mr-2 size-4 animate-spin" />
                                        ) : (
                                            <Power className="mr-2 size-4" />
                                        )}
                                        {isOnline
                                            ? "Go Offline"
                                            : "Go Online"}
                                    </Button>
                                </div>

                                <div className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_auto] sm:items-center">
                                    <div className="flex min-w-0 items-start gap-3">
                                        <MapPinned className="mt-0.5 size-4 shrink-0 text-primary" />

                                        <div className="min-w-0">
                                            <p className="text-sm font-medium">
                                                Your Current Location
                                            </p>
                                            <p className="mt-1 break-all text-xs text-muted-foreground">
                                                {locationLabel}
                                            </p>
                                            {locationAccuracy !== null && (
                                                <p
                                                    className={`mt-1 text-xs ${
                                                        locationQuality === "low"
                                                            ? "text-amber-400"
                                                            : "text-emerald-400"
                                                    }`}
                                                >
                                                    {formatApproximateAccuracy(
                                                        locationAccuracy
                                                    )}
                                                </p>
                                            )}
                                            {lastSyncedAt && (
                                                <p className="mt-1 text-[11px] text-muted-foreground">
                                                    Last synced:{" "}
                                                    {new Date(
                                                        lastSyncedAt
                                                    ).toLocaleTimeString()}
                                                </p>
                                            )}
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Service radius: 5 km
                                            </p>
                                        </div>
                                    </div>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void handleEnableLocation()}
                                        disabled={
                                            locationLoading || availabilityLoading
                                        }
                                        className="w-full sm:w-auto"
                                    >
                                        <MapPin className="mr-2 size-4" />
                                        {locationLoading
                                            ? locationStatusMessage ||
                                              "Getting Location..."
                                            : isOnline || locationEnabled
                                              ? "Refresh Location"
                                              : "Fetch Location"}
                                    </Button>
                                </div>

                                {locationWarning && !locationError && (
                                    <p
                                        role="status"
                                        className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300"
                                    >
                                        {locationWarning}
                                    </p>
                                )}

                                {locationError && (
                                    <p
                                        role="alert"
                                        className="mt-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive"
                                    >
                                        {locationError}
                                    </p>
                                )}
                            </CardContent>
                        </Card>

                        {/* Statistics (real counts from nearby data) */}
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard
                                label="Nearby Requests"
                                value={
                                    nearbyLoading
                                        ? "..."
                                        : String(
                                            nearbyRequests.length
                                        ).padStart(2, "0")
                                }
                                description={
                                    isDiscoverableOnline
                                        ? "Within 5 km radius"
                                        : isLocationExpired
                                            ? "Refresh location to resume"
                                            : "Go online to see"
                                }
                                icon={BriefcaseBusiness}
                            />
                            <StatCard
                                label="Status"
                                value={
                                    isDiscoverableOnline
                                        ? "Online"
                                        : isLocationExpired
                                            ? "Paused"
                                            : "Offline"
                                }
                                description={
                                    isDiscoverableOnline
                                        ? "Receiving requests"
                                        : isLocationExpired
                                            ? "Location expired — refresh GPS"
                                            : "Not receiving"
                                }
                                icon={CheckCircle2}
                            />
                            <StatCard
                                label="Location"
                                value={
                                    isLocationExpired
                                        ? "Expired"
                                        : locationEnabled
                                            ? "Enabled"
                                            : "Disabled"
                                }
                                description={
                                    isLocationExpired
                                        ? "Click Refresh Location"
                                        : locationEnabled
                                            ? "GPS active"
                                            : "Enable to go online"
                                }
                                icon={MapPinned}
                            />
                            <StatCard
                                label="Service Radius"
                                value="5 km"
                                description="Default range"
                                icon={Navigation}
                            />
                        </div>

                        {/* Nearby Requests Overview (when online) */}
                        {isDiscoverableOnline && (
                            <div className="grid gap-4 xl:grid-cols-3">
                                <Card className="xl:col-span-2">
                                    <CardHeader className="flex flex-row items-center justify-between">
                                        <div>
                                            <CardTitle>
                                                Nearby Emergency Requests
                                            </CardTitle>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Requests within your service
                                                radius
                                            </p>
                                        </div>

                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                navigate(
                                                    "/mechanic/service-requests"
                                                )
                                            }
                                        >
                                            View All
                                        </Button>
                                    </CardHeader>

                                    <CardContent className="px-0">
                                        {nearbyRequests.length === 0 ? (
                                            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                                                No nearby requests right now.
                                            </p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full min-w-[520px] text-left text-sm">
                                                    <thead>
                                                        <tr className="border-y border-border bg-muted/40 text-xs text-muted-foreground">
                                                            <th className="px-4 py-3 font-medium">
                                                                Issue
                                                            </th>
                                                            <th className="px-4 py-3 font-medium">
                                                                Category
                                                            </th>
                                                            <th className="px-4 py-3 font-medium">
                                                                Location
                                                            </th>
                                                            <th className="px-4 py-3 font-medium">
                                                                Status
                                                            </th>
                                                        </tr>
                                                    </thead>

                                                    <tbody>
                                                        {nearbyRequests
                                                            .slice(0, 5)
                                                            .map(
                                                                (
                                                                    req
                                                                ) => (
                                                                    <tr
                                                                        key={
                                                                            req.id ??
                                                                            req._id
                                                                        }
                                                                        className="border-b border-border last:border-0"
                                                                    >
                                                                        <td className="px-4 py-3 font-medium">
                                                                            {
                                                                                req.issueTitle
                                                                            }
                                                                        </td>
                                                                        <td className="px-4 py-3 text-muted-foreground">
                                                                            {
                                                                                req.emergencyIssueCategory
                                                                            }
                                                                        </td>
                                                                        <td className="max-w-[150px] truncate px-4 py-3 text-xs text-muted-foreground">
                                                                            {req
                                                                                .location
                                                                                .address ??
                                                                                `${req.location.latitude.toFixed(3)}, ${req.location.longitude.toFixed(3)}`}
                                                                        </td>
                                                                        <td className="px-4 py-3">
                                                                            <span className="inline-flex rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-400">
                                                                                {
                                                                                    req.status
                                                                                }
                                                                            </span>
                                                                        </td>
                                                                    </tr>
                                                                )
                                                            )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>

                                {/* Job Status sidebar */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Request Overview</CardTitle>
                                        <p className="text-xs text-muted-foreground">
                                            Current request status
                                        </p>
                                    </CardHeader>

                                    <CardContent className="space-y-4">
                                        <JobStatusRow
                                            icon={Clock3}
                                            label="Pending"
                                            count={
                                                nearbyRequests.filter(
                                                    (r) =>
                                                        r.status ===
                                                        "pending"
                                                ).length
                                            }
                                            color="text-amber-400"
                                        />
                                        <JobStatusRow
                                            icon={Activity}
                                            label="Searching"
                                            count={
                                                nearbyRequests.filter(
                                                    (r) =>
                                                        r.status ===
                                                        "searching"
                                                ).length
                                            }
                                            color="text-blue-400"
                                        />
                                        <JobStatusRow
                                            icon={CheckCircle2}
                                            label="Available"
                                            count={nearbyRequests.length}
                                            color="text-emerald-400"
                                        />
                                        <JobStatusRow
                                            icon={XCircle}
                                            label="Offline"
                                            count={0}
                                            color="text-muted-foreground"
                                        />
                                    </CardContent>
                                </Card>
                            </div>
                        )}

                        {/* Quick Information */}
                        <div className="grid gap-4 md:grid-cols-2">
                            <Card>
                                <CardContent className="flex items-center gap-4 p-5">
                                    <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <Navigation className="size-5" />
                                    </div>

                                    <div>
                                        <p className="text-sm font-semibold">
                                            Nearby Assistance
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {isDiscoverableOnline
                                                ? `${nearbyRequests.length} request(s) within your radius.`
                                                : isLocationExpired
                                                    ? "Discovery is paused until you refresh your location."
                                                    : "Go online to become discoverable by customers."}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardContent className="flex items-center gap-4 p-5">
                                    <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <CalendarDays className="size-5" />
                                    </div>

                                    <div>
                                        <p className="text-sm font-semibold">
                                            Service Requests
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {isDiscoverableOnline
                                                ? "Click Service Requests to accept or reject."
                                                : isLocationExpired
                                                    ? "Refresh your location to receive new service requests."
                                                    : "Go online to view service requests."}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </main>
                </div>
            </div>
        </div>
    );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function StatCard({
    label,
    value,
    description,
    icon: Icon,
}: {
    label: string;
    value: string;
    description: string;
    icon: ElementType;
}) {
    return (
        <Card>
            <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-4" />
                    </div>
                </div>

                <p className="mt-3 text-2xl font-bold tracking-tight">
                    {value}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                    {description}
                </p>
            </CardContent>
        </Card>
    );
}

function JobStatusRow({
    icon: Icon,
    label,
    count,
    color,
}: {
    icon: ElementType;
    label: string;
    count: number;
    color: string;
}) {
    return (
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div className="flex items-center gap-3">
                <Icon className={`size-4 ${color}`} />
                <span className="text-sm">{label}</span>
            </div>

            <span className="text-sm font-semibold tabular-nums">
                {count}
            </span>
        </div>
    );
}
