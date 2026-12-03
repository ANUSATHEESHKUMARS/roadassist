import { MechanicAvailability } from "../../../domain/User/entities/MechanicAvailability.js";
import { EmergencyEligibilityService } from "../../services/EmergencyEligibilityService.js";

export interface MechanicAvailabilityStateDto {
    isAvailable: boolean;
    latitude: number | null;
    longitude: number | null;
    updatedAt: string | null;
    locationFresh: boolean;
}

export function toMechanicAvailabilityStateDto(
    availability: MechanicAvailability | null,
    now: Date = new Date()
): MechanicAvailabilityStateDto {
    if (!availability) {
        return {
            isAvailable: false,
            latitude: null,
            longitude: null,
            updatedAt: null,
            locationFresh: false,
        };
    }

    const hasValidCoordinates =
        Number.isFinite(availability.latitude) &&
        Number.isFinite(availability.longitude) &&
        !(availability.latitude === 0 && availability.longitude === 0);

    const updatedAtIso =
        availability.updatedAt && !Number.isNaN(availability.updatedAt.getTime())
            ? availability.updatedAt.toISOString()
            : null;

    const locationFresh =
        hasValidCoordinates &&
        EmergencyEligibilityService.isLocationFresh(availability.updatedAt, now);

    return {
        isAvailable: availability.isAvailable,
        latitude: hasValidCoordinates ? availability.latitude : null,
        longitude: hasValidCoordinates ? availability.longitude : null,
        updatedAt: updatedAtIso,
        locationFresh,
    };
}

