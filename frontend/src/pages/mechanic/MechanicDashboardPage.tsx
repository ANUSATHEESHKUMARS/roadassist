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
    Bell,
    CalendarDays,
    CheckCircle2,
    Clock3,
    MapPin,
    MapPinned,
    Navigation,
    Settings,
    ShieldCheck,
    UserRound,
    Wrench,
    XCircle,
    BriefcaseBusiness,
    Power,
    ArrowLeftRight,
    Loader2,
} from "lucide-react";

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";

type ActivePage = "dashboard" | "service-requests";

export default function MechanicDashboardPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const { showToast } = useToast();

    const user = useAuthStore((state) => state.user);
    const switchRole = useAuthStore((state) => state.switchRole);

    const canSwitchToUser = user?.roles?.includes("user") ?? false;

    const handleRoleSwitch = () => {
        if (!canSwitchToUser) return;
        void switchRole("user");
        navigate("/user", { replace: true });
    };

    // Determine active page from URL
    const activePage: ActivePage = location.pathname.includes(
        "service-requests"
    )
        ? "service-requests"
        : "dashboard";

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
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationError, setLocationError] = useState("");
    const isOnlineRef = useRef(isOnline);
    const locationFreshRef = useRef(locationFresh);
    const confirmedLocationRef = useRef<{
        locationEnabled: boolean;
        locationCoords: { latitude: number; longitude: number } | null;
        locationLabel: string;
        locationFresh: boolean;
    }>({
        locationEnabled: false,
        locationCoords: null,
        locationLabel: "Location not enabled",
        locationFresh: false,
    });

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

                if (
                    typeof state.latitude === "number" &&
                    typeof state.longitude === "number" &&
                    Number.isFinite(state.latitude) &&
                    Number.isFinite(state.longitude) &&
                    !(state.latitude === 0 && state.longitude === 0)
                ) {
                    const coords = {
                        latitude: state.latitude,
                        longitude: state.longitude,
                    };
                    const label = `${state.latitude.toFixed(4)}, ${state.longitude.toFixed(4)}`;
                    setLocationEnabled(true);
                    setLocationCoords(coords);
                    setLocationLabel(label);
                    confirmedLocationRef.current = {
                        locationEnabled: true,
                        locationCoords: coords,
                        locationLabel: label,
                        locationFresh: state.locationFresh,
                    };
                } else {
                    setLocationEnabled(false);
                    setLocationCoords(null);
                    setLocationLabel("Location not enabled");
                    confirmedLocationRef.current = {
                        locationEnabled: false,
                        locationCoords: null,
                        locationLabel: "Location not enabled",
                        locationFresh: false,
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

    const handleAvailabilityChange = async () => {
        if (isOnline) {
            setAvailabilityLoading(true);
            try {
                const updated =
                    await mechanicEmergencyService.updateAvailability(false);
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
                showToast("Failed to go offline.", "error");
            } finally {
                setAvailabilityLoading(false);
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

        if (!locationEnabled || !locationCoords) {
            setLocationError(
                "Enable your location before going online."
            );
            return;
        }

        setAvailabilityLoading(true);
        try {
            const updated = await mechanicEmergencyService.updateAvailability(
                true,
                locationCoords.latitude,
                locationCoords.longitude
            );
            setIsOnline(updated.isAvailable);
            setLocationFresh(updated.locationFresh);
            if (
                typeof updated.latitude === "number" &&
                typeof updated.longitude === "number" &&
                Number.isFinite(updated.latitude) &&
                Number.isFinite(updated.longitude)
            ) {
                const confirmedCoords = {
                    latitude: updated.latitude,
                    longitude: updated.longitude,
                };
                const confirmedLabel = `${updated.latitude.toFixed(4)}, ${updated.longitude.toFixed(4)}`;
                setLocationEnabled(true);
                setLocationCoords(confirmedCoords);
                setLocationLabel(confirmedLabel);
                confirmedLocationRef.current = {
                    locationEnabled: true,
                    locationCoords: confirmedCoords,
                    locationLabel: confirmedLabel,
                    locationFresh: updated.locationFresh,
                };
            }
            setLocationError("");
            showToast(
                "You are now online! Nearby requests will appear.",
                "success"
            );
        } catch {
            showToast("Failed to go online.", "error");
        } finally {
            setAvailabilityLoading(false);
        }
    };

    const handleEnableLocation = () => {
        if (!navigator.geolocation) {
            setLocationError(
                "Geolocation is not supported by this browser."
            );
            return;
        }

        setLocationLoading(true);
        setLocationError("");

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude) ||
                    (latitude === 0 && longitude === 0)
                ) {
                    setLocationLoading(false);
                    setLocationError(
                        "Invalid GPS coordinates received. Please try again."
                    );
                    return;
                }

                if (isOnlineRef.current) {
                    const previousConfirmed = confirmedLocationRef.current;
                    try {
                        const updated =
                            await mechanicEmergencyService.updateAvailability(
                                true,
                                latitude,
                                longitude
                            );
                        if (
                            typeof updated.latitude !== "number" ||
                            typeof updated.longitude !== "number" ||
                            !Number.isFinite(updated.latitude) ||
                            !Number.isFinite(updated.longitude)
                        ) {
                            throw new Error("Invalid location returned from backend");
                        }

                        const syncedCoords = {
                            latitude: updated.latitude,
                            longitude: updated.longitude,
                        };
                        const syncedLabel = `${updated.latitude.toFixed(4)}, ${updated.longitude.toFixed(4)}`;

                        setIsOnline(updated.isAvailable);
                        setLocationEnabled(true);
                        setLocationCoords(syncedCoords);
                        setLocationLabel(syncedLabel);
                        setLocationFresh(updated.locationFresh);
                        confirmedLocationRef.current = {
                            locationEnabled: true,
                            locationCoords: syncedCoords,
                            locationLabel: syncedLabel,
                            locationFresh: updated.locationFresh,
                        };
                        setLocationError("");
                        showToast("Location refreshed and synced.", "success");
                    } catch {
                        setLocationEnabled(previousConfirmed.locationEnabled);
                        setLocationCoords(previousConfirmed.locationCoords);
                        setLocationLabel(previousConfirmed.locationLabel);
                        setLocationFresh(previousConfirmed.locationFresh);
                        setLocationError(
                            "Failed to sync refreshed location with server. Your active location was not updated — please check your connection and try again."
                        );
                        showToast("Failed to sync refreshed location.", "error");
                    } finally {
                        setLocationLoading(false);
                    }
                    return;
                }

                setLocationEnabled(true);
                setLocationCoords({ latitude, longitude });
                setLocationLabel(
                    `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
                );
                setLocationLoading(false);
            },
            (err) => {
                setLocationLoading(false);
                if (err.code === err.PERMISSION_DENIED) {
                    setLocationError(
                        "Location permission was denied. Allow location access in your browser settings."
                    );
                } else if (err.code === err.POSITION_UNAVAILABLE) {
                    setLocationError(
                        "Device GPS location is unavailable. Ensure location services are turned on."
                    );
                } else if (err.code === err.TIMEOUT) {
                    setLocationError(
                        "Location request timed out. Please try again."
                    );
                } else {
                    setLocationError(
                        "Unable to get your location. Please try again."
                    );
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0,
            }
        );
    };

    // Navigate sidebar
    const handleSidebarClick = (page: ActivePage) => {
        if (page === "service-requests") {
            navigate("/mechanic/service-requests");
        } else {
            navigate("/mechanic/dashboard");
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
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Service radius: 5 km
                                            </p>
                                        </div>
                                    </div>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleEnableLocation}
                                        disabled={locationLoading}
                                        className="w-full sm:w-auto"
                                    >
                                        <MapPin className="mr-2 size-4" />
                                        {locationLoading
                                            ? "Getting Location..."
                                            : locationEnabled
                                                ? "Refresh Location"
                                                : "Enable Location"}
                                    </Button>
                                </div>

                                {locationError && (
                                    <p className="mt-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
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

function SidebarItem({
    icon: Icon,
    label,
    active = false,
    onClick,
    badge,
}: {
    icon: ElementType;
    label: string;
    active?: boolean;
    onClick?: () => void;
    badge?: number;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
        >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1">{label}</span>
            {badge !== undefined && badge > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {badge}
                </span>
            )}
        </button>
    );
}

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
