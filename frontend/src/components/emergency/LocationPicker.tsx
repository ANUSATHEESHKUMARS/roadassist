import { useCallback, useEffect, useRef, useState } from "react";
import type { EmergencyLocation } from "@/types/emergencyRequest";
import { Button } from "@/components/ui/button";
import {
    acquireAccurateCurrentLocation,
    classifyLocationAccuracy,
    formatApproximateAccuracy,
    forwardGeocodeAddress,
    GeolocationAcquisitionError,
    isValidCoordinatePair,
    reverseGeocodeCoordinates,
    type GeocodeSearchCandidate,
    type GeolocationAccuracyQuality,
} from "@/utils/geolocation";
import EmergencyLocationMap from "./EmergencyLocationMap";

interface LocationPickerProps {
    location: EmergencyLocation | null;
    onLocationChange: (location: EmergencyLocation | null) => void;
}

type PickerMode = "idle" | "gps" | "manual";

export default function LocationPicker({
    location,
    onLocationChange,
}: LocationPickerProps) {
    const [mode, setMode] = useState<PickerMode>("idle");
    const [loading, setLoading] = useState(false);
    const [statusLabel, setStatusLabel] = useState("Getting location…");
    const [error, setError] = useState("");
    const [accuracyWarning, setAccuracyWarning] = useState("");
    const [accuracy, setAccuracy] = useState<number | null>(null);
    const [accuracyQuality, setAccuracyQuality] =
        useState<GeolocationAccuracyQuality | null>(null);

    // Manual search state
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<GeocodeSearchCandidate[]>(
        []
    );
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState("");
    const searchInputRef = useRef<HTMLInputElement>(null);

    const mountedRef = useRef(true);
    const requestSeqRef = useRef(0);
    const gpsAbortRef = useRef<AbortController | null>(null);
    const geocodeAbortRef = useRef<AbortController | null>(null);
    const searchAbortRef = useRef<AbortController | null>(null);

    const cancelAllPendingOperations = useCallback(() => {
        requestSeqRef.current += 1;
        gpsAbortRef.current?.abort();
        gpsAbortRef.current = null;
        geocodeAbortRef.current?.abort();
        geocodeAbortRef.current = null;
        searchAbortRef.current?.abort();
        searchAbortRef.current = null;
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            cancelAllPendingOperations();
        };
    }, [cancelAllPendingOperations]);

    // If parent passes initial non-GPS location or switches modes cleanly, don't carry old GPS badge
    const effectiveAccuracy =
        location && location.source === "gps" ? accuracy : null;

    const getCurrentLocation = async () => {
        cancelAllPendingOperations();
        const seq = requestSeqRef.current;
        const gpsController = new AbortController();
        gpsAbortRef.current = gpsController;

        setMode("gps");
        setLoading(true);
        setStatusLabel("Fetching current location…");
        setError("");
        setAccuracyWarning("");
        setAccuracy(null);
        setAccuracyQuality(null);

        try {
            const result = await acquireAccurateCurrentLocation({
                signal: gpsController.signal,
                onStatusChange: (phase, bestAcc) => {
                    if (!mountedRef.current || requestSeqRef.current !== seq) {
                        return;
                    }
                    if (phase === "refining" && bestAcc !== undefined) {
                        setStatusLabel(
                            `Improving location accuracy (±${Math.round(bestAcc)} m)…`
                        );
                    } else {
                        setStatusLabel("Fetching current location…");
                    }
                },
            });

            if (!mountedRef.current || requestSeqRef.current !== seq) {
                return;
            }

            setAccuracy(result.accuracy);
            setAccuracyQuality(result.quality);

            if (result.quality === "low") {
                setAccuracyWarning(
                    `Location accuracy is limited (${formatApproximateAccuracy(
                        result.accuracy
                    )}) Retry outdoors or adjust your pin on the map.`
                );
            } else if (result.quality === "moderate") {
                setAccuracyWarning(
                    `Location accuracy is moderate (${formatApproximateAccuracy(
                        result.accuracy
                    )}) Verify the pin on the map or retry if needed.`
                );
            } else {
                setAccuracyWarning("");
            }

            // Immediately commit accurate GPS coordinates before reverse geocoding completes
            onLocationChange({
                latitude: result.latitude,
                longitude: result.longitude,
                address: "",
                source: "gps",
            });
            setLoading(false);

            const geocodeController = new AbortController();
            geocodeAbortRef.current = geocodeController;
            const { address, pincode } = await reverseGeocodeCoordinates(
                result.latitude,
                result.longitude,
                geocodeController.signal
            );

            if (
                !mountedRef.current ||
                requestSeqRef.current !== seq ||
                geocodeController.signal.aborted
            ) {
                return;
            }

            if (address || pincode) {
                onLocationChange({
                    latitude: result.latitude,
                    longitude: result.longitude,
                    address,
                    source: "gps",
                    ...(pincode ? { pincode } : {}),
                });
            }
        } catch (err) {
            if (!mountedRef.current || requestSeqRef.current !== seq) {
                return;
            }
            setLoading(false);
            if (
                err instanceof GeolocationAcquisitionError &&
                err.code === "CANCELLED"
            ) {
                return;
            }
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to retrieve your current location. Please retry."
            );
        } finally {
            if (gpsAbortRef.current === gpsController) {
                gpsAbortRef.current = null;
            }
        }
    };

    const handleSearch = async () => {
        if (!searchQuery.trim()) return;
        searchAbortRef.current?.abort();
        const searchController = new AbortController();
        searchAbortRef.current = searchController;

        setSearching(true);
        setSearchError("");
        setSearchResults([]);
        try {
            const results = await forwardGeocodeAddress(
                searchQuery,
                searchController.signal
            );
            if (!mountedRef.current || searchController.signal.aborted) {
                return;
            }
            if (results.length === 0) {
                setSearchError(
                    "No locations found. Try a different search term."
                );
            }
            setSearchResults(results);
        } catch {
            if (!mountedRef.current || searchController.signal.aborted) {
                return;
            }
            setSearchError(
                "Search failed. Check your connection and try again."
            );
        } finally {
            if (mountedRef.current && !searchController.signal.aborted) {
                setSearching(false);
            }
        }
    };

    const handleSelectResult = (result: GeocodeSearchCandidate) => {
        const lat = Number(result.lat);
        const lng = Number(result.lon);
        if (!isValidCoordinatePair(lat, lng)) {
            setSearchError("Selected search result returned invalid coordinates.");
            return;
        }

        // Cancel any in-flight GPS acquisition or reverse geocode before applying manual selection
        cancelAllPendingOperations();
        setLoading(false);
        setAccuracy(null);
        setAccuracyQuality(null);
        setAccuracyWarning("");
        setError("");
        setMode("manual");

        onLocationChange({
            latitude: lat,
            longitude: lng,
            address: result.display_name,
            source: "manual",
            ...(result.pincode ? { pincode: result.pincode } : {}),
        });
        setSearchResults([]);
        setSearchQuery("");
    };

    const handleMapLocationChange = async (loc: EmergencyLocation) => {
        if (!isValidCoordinatePair(loc.latitude, loc.longitude)) {
            return;
        }

        // Manual pin adjustment cancels pending GPS/older geocode so it is never overwritten
        cancelAllPendingOperations();
        const seq = requestSeqRef.current;
        const geocodeController = new AbortController();
        geocodeAbortRef.current = geocodeController;

        setLoading(false);
        setAccuracy(null);
        setAccuracyQuality(null);
        setAccuracyWarning("");
        setError("");
        setMode("manual");

        // Do not claim manual pin position as verified GPS
        onLocationChange({
            latitude: loc.latitude,
            longitude: loc.longitude,
            address: "",
            source: "map",
        });

        const { address, pincode } = await reverseGeocodeCoordinates(
            loc.latitude,
            loc.longitude,
            geocodeController.signal
        );

        if (
            !mountedRef.current ||
            requestSeqRef.current !== seq ||
            geocodeController.signal.aborted
        ) {
            return;
        }

        onLocationChange({
            latitude: loc.latitude,
            longitude: loc.longitude,
            address,
            source: "map",
            ...(pincode ? { pincode } : {}),
        });
    };

    const clearLocation = () => {
        cancelAllPendingOperations();
        onLocationChange(null);
        setLoading(false);
        setAccuracy(null);
        setAccuracyQuality(null);
        setAccuracyWarning("");
        setError("");
        setMode("idle");
        setSearchQuery("");
        setSearchResults([]);
        setSearchError("");
    };

    const displayQuality =
        effectiveAccuracy !== null
            ? accuracyQuality ?? classifyLocationAccuracy(effectiveAccuracy)
            : null;

    return (
        <div className="space-y-4">
            {/* Action buttons (shown only when no location is set) */}
            {!location && (
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Button
                        type="button"
                        onClick={() => void getCurrentLocation()}
                        disabled={loading}
                        className="flex-1"
                    >
                        {loading ? (
                            <span className="flex items-center gap-2">
                                <svg
                                    className="h-4 w-4 animate-spin"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                >
                                    <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                    />
                                    <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8v8z"
                                    />
                                </svg>
                                {statusLabel}
                            </span>
                        ) : (
                            <span className="flex items-center gap-2">
                                <svg
                                    className="h-4 w-4"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <circle cx="12" cy="12" r="3" />
                                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                                </svg>
                                Use my current location
                            </span>
                        )}
                    </Button>

                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                            cancelAllPendingOperations();
                            setLoading(false);
                            setMode("manual");
                            setError("");
                            setAccuracyWarning("");
                            setTimeout(() => searchInputRef.current?.focus(), 50);
                        }}
                        className="flex-1"
                    >
                        <span className="flex items-center gap-2">
                            <svg
                                className="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <circle cx="11" cy="11" r="8" />
                                <path d="m21 21-4.35-4.35" />
                            </svg>
                            Search for an address
                        </span>
                    </Button>
                </div>
            )}

            {/* Manual address search panel */}
            {!location && mode === "manual" && (
                <div className="space-y-2">
                    <div className="flex gap-2">
                        <input
                            ref={searchInputRef}
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSearch();
                                }
                            }}
                            placeholder="Type your address, landmark, or area…"
                            className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring placeholder:text-muted-foreground"
                        />
                        <Button
                            type="button"
                            onClick={() => void handleSearch()}
                            disabled={searching || !searchQuery.trim()}
                        >
                            {searching ? "Searching…" : "Search"}
                        </Button>
                    </div>

                    {searchError && (
                        <p className="text-sm text-destructive">{searchError}</p>
                    )}

                    {searchResults.length > 0 && (
                        <ul className="rounded-lg border border-border bg-background shadow-lg overflow-hidden">
                            {searchResults.map((result, i) => (
                                <li key={i}>
                                    <button
                                        type="button"
                                        onClick={() => handleSelectResult(result)}
                                        className="w-full px-4 py-3 text-left text-sm text-foreground hover:bg-muted/50 transition-colors border-b border-border last:border-b-0"
                                    >
                                        {result.display_name}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    <p className="text-xs text-muted-foreground">
                        Or click directly on the map below to place your pin.
                    </p>

                    <EmergencyLocationMap
                        location={location}
                        onLocationChange={(loc) => void handleMapLocationChange(loc)}
                    />
                </div>
            )}

            {/* Empty state (idle) */}
            {!location && mode === "idle" && (
                <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
                    <p className="font-medium text-foreground">No location selected</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Use your GPS or search for an address above.
                    </p>
                </div>
            )}

            {/* Location captured card */}
            {location && (
                <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                                    ✓
                                </span>
                                <p className="font-semibold text-foreground">
                                    Location selected
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => void getCurrentLocation()}
                                    className="shrink-0 text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80 disabled:opacity-50 transition-colors"
                                >
                                    {loading ? statusLabel : "Retry GPS"}
                                </button>
                                <button
                                    type="button"
                                    onClick={clearLocation}
                                    className="shrink-0 text-xs text-muted-foreground underline underline-offset-4 hover:text-destructive transition-colors"
                                >
                                    Change location
                                </button>
                            </div>
                        </div>

                        {location.address && (
                            <p className="text-sm text-foreground font-medium leading-snug">
                                📍 {location.address}
                            </p>
                        )}

                        <div className="text-xs text-muted-foreground space-y-0.5">
                            <p>
                                Latitude: {location.latitude.toFixed(6)}
                                &nbsp;&nbsp;·&nbsp;&nbsp;Longitude:{" "}
                                {location.longitude.toFixed(6)}
                            </p>
                            {effectiveAccuracy !== null && (
                                <p
                                    className={
                                        displayQuality === "low"
                                            ? "text-amber-400"
                                            : displayQuality === "moderate"
                                              ? "text-amber-300"
                                              : "text-emerald-400"
                                    }
                                >
                                    {formatApproximateAccuracy(effectiveAccuracy)}
                                </p>
                            )}
                            {location.source === "map" && (
                                <p className="text-muted-foreground">
                                    Pin placed manually on map (coordinates saved; not verified live GPS).
                                </p>
                            )}
                        </div>
                    </div>

                    {accuracyWarning && (
                        <div
                            role="status"
                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300"
                        >
                            {accuracyWarning}
                        </div>
                    )}

                    {/* Map with adjustable pin */}
                    <div className="space-y-1">
                        <h4 className="text-sm font-medium text-foreground">
                            Confirm or adjust your pin on the map
                        </h4>
                        <p className="text-xs text-muted-foreground">
                            Click anywhere on the map to move the pin to the exact spot. The address will update automatically.
                        </p>
                        <EmergencyLocationMap
                            location={location}
                            onLocationChange={(loc) => void handleMapLocationChange(loc)}
                        />
                    </div>
                </div>
            )}

            {/* Error message */}
            {error && (
                <div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
                    <p className="text-sm text-destructive">{error}</p>
                    {!location && !loading && (
                        <button
                            type="button"
                            onClick={() => void getCurrentLocation()}
                            className="text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                        >
                            Retry Location
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
