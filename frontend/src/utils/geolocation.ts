export const HIGH_ACCURACY_PREFERRED_METERS = 50;
export const USABLE_ACCURACY_THRESHOLD_METERS = 100;
export const DEFAULT_GEOLOCATION_TIMEOUT_MS = 12_000;
export const DEFAULT_ACQUISITION_DEADLINE_MS = 10_000;
export const DEFAULT_MAX_POSITION_AGE_MS = 60_000;

export type GeolocationErrorCode =
  | "UNSUPPORTED"
  | "PERMISSION_DENIED"
  | "POSITION_UNAVAILABLE"
  | "TIMEOUT"
  | "CANCELLED"
  | "INVALID_COORDINATES"
  | "STALE_POSITION";

export type GeolocationAccuracyQuality = "high" | "moderate" | "low";

export interface CurrentLocationResult {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  quality: GeolocationAccuracyQuality;
}

export class GeolocationAcquisitionError extends Error {
  readonly code: GeolocationErrorCode;

  constructor(code: GeolocationErrorCode, message: string) {
    super(message);
    this.name = "GeolocationAcquisitionError";
    this.code = code;
  }
}

export interface AcquireLocationOptions {
  preferredAccuracyMeters?: number;
  usableAccuracyMeters?: number;
  deadlineMs?: number;
  positionTimeoutMs?: number;
  maxAgeMs?: number;
  signal?: AbortSignal;
  onStatusChange?: (phase: "fetching" | "refining", bestAccuracyMeters?: number) => void;
  geolocation?: Pick<Geolocation, "watchPosition" | "clearWatch">;
  nowProvider?: () => number;
}

export interface ReverseGeocodeResult {
  address: string;
  pincode?: string;
}

export interface GeocodeSearchCandidate {
  display_name: string;
  lat: string;
  lon: string;
  pincode?: string;
}

export function isValidCoordinatePair(
  latitude: unknown,
  longitude: unknown
): latitude is number {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function classifyLocationAccuracy(
  accuracyMeters: number,
  preferredMeters = HIGH_ACCURACY_PREFERRED_METERS,
  usableMeters = USABLE_ACCURACY_THRESHOLD_METERS
): GeolocationAccuracyQuality {
  if (accuracyMeters <= preferredMeters) {
    return "high";
  }
  if (accuracyMeters <= usableMeters) {
    return "moderate";
  }
  return "low";
}

export function formatApproximateAccuracy(accuracyMeters: number): string {
  return `Location accuracy: approximately ${Math.round(accuracyMeters)} meters.`;
}

function isFreshValidPosition(
  pos: GeolocationPosition,
  maxAgeMs: number,
  nowMs: number,
  requireNonZeroOrigin: boolean
): boolean {
  if (!pos || !pos.coords) {
    return false;
  }
  const { latitude, longitude, accuracy } = pos.coords;
  if (!isValidCoordinatePair(latitude, longitude)) {
    return false;
  }
  if (requireNonZeroOrigin && latitude === 0 && longitude === 0) {
    return false;
  }
  if (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0) {
    return false;
  }
  if (
    typeof pos.timestamp !== "number" ||
    !Number.isFinite(pos.timestamp) ||
    pos.timestamp <= 0
  ) {
    return false;
  }
  // Allow slight positive clock skew (up to 5s), reject stale cached coordinates
  if (nowMs - pos.timestamp > maxAgeMs || pos.timestamp - nowMs > 5_000) {
    return false;
  }
  return true;
}

function mapPositionError(err: GeolocationPositionError): GeolocationAcquisitionError {
  if (err.code === 1) {
    return new GeolocationAcquisitionError(
      "PERMISSION_DENIED",
      "Location permission was denied. Enable location access in your browser settings."
    );
  }
  if (err.code === 2) {
    return new GeolocationAcquisitionError(
      "POSITION_UNAVAILABLE",
      "Your current location is unavailable. Ensure GPS/location services are turned on."
    );
  }
  if (err.code === 3) {
    return new GeolocationAcquisitionError(
      "TIMEOUT",
      "Location request timed out before a valid GPS fix arrived. Please retry."
    );
  }
  return new GeolocationAcquisitionError(
    "POSITION_UNAVAILABLE",
    "Unable to retrieve your current location. Please try again."
  );
}

/**
 * Acquires a fresh, validated current GPS position using bounded watchPosition refinement.
 * Retains the best valid & fresh fix until preferred accuracy (<= 50 m) is reached or the
 * acquisition deadline expires. Guarantees single-watcher cleanup on resolve, error, abort, or timeout.
 */
export function acquireAccurateCurrentLocation(
  options: AcquireLocationOptions = {}
): Promise<CurrentLocationResult> {
  const {
    preferredAccuracyMeters = HIGH_ACCURACY_PREFERRED_METERS,
    usableAccuracyMeters = USABLE_ACCURACY_THRESHOLD_METERS,
    deadlineMs = DEFAULT_ACQUISITION_DEADLINE_MS,
    positionTimeoutMs = DEFAULT_GEOLOCATION_TIMEOUT_MS,
    maxAgeMs = DEFAULT_MAX_POSITION_AGE_MS,
    signal,
    onStatusChange,
    geolocation = typeof navigator !== "undefined" ? navigator.geolocation : undefined,
    nowProvider = () => Date.now(),
  } = options;

  if (signal?.aborted) {
    return Promise.reject(
      new GeolocationAcquisitionError("CANCELLED", "Location request was cancelled.")
    );
  }

  if (!geolocation || typeof geolocation.watchPosition !== "function") {
    return Promise.reject(
      new GeolocationAcquisitionError(
        "UNSUPPORTED",
        "Geolocation is not supported by this browser."
      )
    );
  }

  return new Promise<CurrentLocationResult>((resolve, reject) => {
    let settled = false;
    let watchId: number | null = null;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    let bestPosition: GeolocationPosition | null = null;
    let sawStaleOrInvalid = false;

    const cleanup = () => {
      if (deadlineTimer !== null) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }
      if (watchId !== null) {
        try {
          geolocation.clearWatch(watchId);
        } catch {
          // Ignore browser cleanup noise
        }
        watchId = null;
      }
      if (signal) {
        signal.removeEventListener("abort", handleAbort);
      }
    };

    const finishWithPosition = (pos: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: pos.timestamp,
        quality: classifyLocationAccuracy(
          pos.coords.accuracy,
          preferredAccuracyMeters,
          usableAccuracyMeters
        ),
      });
    };

    const finishWithError = (error: GeolocationAcquisitionError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const handleAbort = () => {
      finishWithError(
        new GeolocationAcquisitionError("CANCELLED", "Location request was cancelled.")
      );
    };

    if (signal) {
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    onStatusChange?.("fetching");

    deadlineTimer = setTimeout(() => {
      if (bestPosition) {
        finishWithPosition(bestPosition);
        return;
      }
      finishWithError(
        new GeolocationAcquisitionError(
          sawStaleOrInvalid ? "STALE_POSITION" : "TIMEOUT",
          sawStaleOrInvalid
            ? "Only stale or invalid cached coordinates were received. Ensure live GPS is enabled and retry."
            : "Location request timed out before an accurate GPS fix could be obtained. Move to an open area or retry."
        )
      );
    }, deadlineMs);

    try {
      watchId = geolocation.watchPosition(
        (pos) => {
          if (settled) return;

          const nowMs = nowProvider();
          if (!isFreshValidPosition(pos, maxAgeMs, nowMs, false)) {
            sawStaleOrInvalid = true;
            return;
          }

          if (
            !bestPosition ||
            pos.coords.accuracy < bestPosition.coords.accuracy
          ) {
            bestPosition = pos;
          }

          if (pos.coords.accuracy <= preferredAccuracyMeters) {
            finishWithPosition(bestPosition);
            return;
          }

          onStatusChange?.("refining", bestPosition.coords.accuracy);
        },
        (geoErr) => {
          if (settled) return;
          if (bestPosition) {
            finishWithPosition(bestPosition);
            return;
          }
          finishWithError(mapPositionError(geoErr));
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: positionTimeoutMs,
        }
      );
    } catch {
      finishWithError(
        new GeolocationAcquisitionError(
          "POSITION_UNAVAILABLE",
          "Failed to start browser geolocation tracking."
        )
      );
    }
  });
}

function extractIndianPincode(rawPostcode: unknown): string | undefined {
  if (typeof rawPostcode !== "string") {
    return undefined;
  }
  const digits = rawPostcode.replace(/\D/g, "");
  return /^\d{6}$/.test(digits) ? digits : undefined;
}

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<ReverseGeocodeResult> {
  if (!isValidCoordinatePair(latitude, longitude)) {
    return { address: "" };
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(latitude)
      )}&lon=${encodeURIComponent(String(longitude))}&addressdetails=1`,
      {
        headers: { "Accept-Language": "en" },
        ...(signal ? { signal } : {}),
      }
    );
    if (!res.ok) {
      return { address: "" };
    }
    const data = (await res.json()) as {
      display_name?: unknown;
      address?: { postcode?: unknown };
    };
    const pincode = extractIndianPincode(data?.address?.postcode);
    return {
      address: typeof data?.display_name === "string" ? data.display_name : "",
      ...(pincode ? { pincode } : {}),
    };
  } catch {
    return { address: "" };
  }
}

export async function forwardGeocodeAddress(
  query: string,
  signal?: AbortSignal
): Promise<GeocodeSearchCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      trimmed
    )}&limit=5&addressdetails=1`,
    {
      headers: { "Accept-Language": "en" },
      ...(signal ? { signal } : {}),
    }
  );
  if (!res.ok) {
    throw new Error("Search failed");
  }

  const rawList = (await res.json()) as Array<{
    display_name?: unknown;
    lat?: unknown;
    lon?: unknown;
    address?: { postcode?: unknown };
  }>;

  if (!Array.isArray(rawList)) {
    return [];
  }

  return rawList
    .filter((item) => {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      return (
        typeof item.display_name === "string" &&
        isValidCoordinatePair(lat, lon)
      );
    })
    .map((item) => {
      const pincode = extractIndianPincode(item.address?.postcode);
      return {
        display_name: String(item.display_name),
        lat: String(item.lat),
        lon: String(item.lon),
        ...(pincode ? { pincode } : {}),
      };
    });
}
