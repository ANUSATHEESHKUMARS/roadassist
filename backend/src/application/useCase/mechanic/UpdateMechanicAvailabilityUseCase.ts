import type { IMechanicAvailabilityRepository } from "../../../domain/repositories/IMechanicAvailabilityRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import {
    type MechanicAvailabilityStateDto,
    toMechanicAvailabilityStateDto,
} from "../../dtos/mechanic/MechanicAvailabilityDto.js";
import type { IUpdateMechanicAvailabilityUseCase } from "../../interfaces/IMechanicEmergencyUseCases.js";

export class UpdateMechanicAvailabilityUseCase
    implements IUpdateMechanicAvailabilityUseCase
{
    constructor(
        private readonly mechanicAvailabilityRepository: IMechanicAvailabilityRepository
    ) {}

    async execute(
        mechanicId: string,
        isAvailable: boolean,
        latitude?: number,
        longitude?: number
    ): Promise<MechanicAvailabilityStateDto> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new BadRequest("Mechanic ID is required");
        }

        if (typeof isAvailable !== "boolean") {
            throw new BadRequest(
                "Availability status must be a boolean",
                "INVALID_AVAILABILITY_STATUS"
            );
        }

        if (!isAvailable) {
            const updated =
                await this.mechanicAvailabilityRepository.updateAvailabilityStatus(
                    mechanicId,
                    false
                );

            return toMechanicAvailabilityStateDto(updated);
        }

        if (
            typeof latitude !== "number" ||
            !Number.isFinite(latitude) ||
            typeof longitude !== "number" ||
            !Number.isFinite(longitude)
        ) {
            throw new BadRequest(
                "Valid latitude and longitude are required to go online",
                "INVALID_LOCATION_COORDINATES"
            );
        }

        if (latitude < -90 || latitude > 90) {
            throw new BadRequest(
                "Invalid latitude value",
                "INVALID_LOCATION_COORDINATES"
            );
        }

        if (longitude < -180 || longitude > 180) {
            throw new BadRequest(
                "Invalid longitude value",
                "INVALID_LOCATION_COORDINATES"
            );
        }

        if (latitude === 0 && longitude === 0) {
            throw new BadRequest(
                "Zero coordinates (0, 0) are not valid for mechanic discovery",
                "INVALID_LOCATION_COORDINATES"
            );
        }

        const saved = await this.mechanicAvailabilityRepository.upsert(
            mechanicId,
            true,
            latitude,
            longitude
        );

        return toMechanicAvailabilityStateDto(saved);
    }
}
