import { MechanicAvailability } from "../User/entities/MechanicAvailability.js";

export interface IMechanicAvailabilityRepository {
    upsert(
        mechanicId: string,
        isAvailable: boolean,
        latitude: number,
        longitude: number
    ): Promise<MechanicAvailability>;

    updateAvailabilityStatus(
        mechanicId: string,
        isAvailable: boolean
    ): Promise<MechanicAvailability | null>;

    findByMechanicId(mechanicId: string): Promise<MechanicAvailability | null>;

    findNearbyAvailableMechanics(latitude: number, longitude: number, radiusKm: number): Promise<MechanicAvailability[]>
}

