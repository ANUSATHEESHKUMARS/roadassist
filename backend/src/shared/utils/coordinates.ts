import { BadRequest } from "../errors/BadRequestError.js";

/**
 * Parses a strictly numeric coordinate input.
 * Accepts finite numbers (including 0) or non-empty trimmed numeric strings when allowNumericString is enabled.
 * Rejects booleans, null/undefined, empty/whitespace strings, NaN, and Infinity.
 */
export function parseStrictCoordinate(
    value: unknown,
    options?: { allowNumericString?: boolean }
): number | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }

    if (typeof value === "boolean") {
        return NaN;
    }

    if (typeof value === "number") {
        return Number.isFinite(value) ? value : NaN;
    }

    if (options?.allowNumericString && typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.length === 0) {
            return undefined;
        }
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : NaN;
    }

    return NaN;
}

export function isValidLatitude(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= -90 &&
        value <= 90
    );
}

export function isValidLongitude(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= -180 &&
        value <= 180
    );
}

export function assertValidCoordinatePair(
    rawLatitude: unknown,
    rawLongitude: unknown,
    options?: {
        allowNumericString?: boolean;
        rejectZeroOrigin?: boolean;
        errorCode?: string;
    }
): { latitude: number; longitude: number } {
    const code = options?.errorCode ?? "INVALID_COORDINATES";
    const latitude = parseStrictCoordinate(rawLatitude, {
        ...(options?.allowNumericString !== undefined
            ? { allowNumericString: options.allowNumericString }
            : {}),
    });
    const longitude = parseStrictCoordinate(rawLongitude, {
        ...(options?.allowNumericString !== undefined
            ? { allowNumericString: options.allowNumericString }
            : {}),
    });

    if (
        latitude === undefined ||
        longitude === undefined ||
        !isValidLatitude(latitude) ||
        !isValidLongitude(longitude)
    ) {
        throw new BadRequest("Valid latitude and longitude are required", code);
    }

    if (options?.rejectZeroOrigin && latitude === 0 && longitude === 0) {
        throw new BadRequest(
            "Zero coordinates (0, 0) are not valid for this location",
            code
        );
    }

    return { latitude, longitude };
}

