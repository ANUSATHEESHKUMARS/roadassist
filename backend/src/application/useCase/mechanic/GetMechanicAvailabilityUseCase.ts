import type { IMechanicAvailabilityRepository } from "../../../domain/repositories/IMechanicAvailabilityRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import {
    type MechanicAvailabilityStateDto,
    toMechanicAvailabilityStateDto,
} from "../../dtos/mechanic/MechanicAvailabilityDto.js";
import type { IGetMechanicAvailabilityUseCase } from "../../interfaces/IMechanicEmergencyUseCases.js";

export class GetMechanicAvailabilityUseCase
    implements IGetMechanicAvailabilityUseCase
{
    constructor(
        private readonly mechanicAvailabilityRepository: IMechanicAvailabilityRepository
    ) {}

    async execute(mechanicId: string): Promise<MechanicAvailabilityStateDto> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new BadRequest("Mechanic ID is required");
        }

        const availability =
            await this.mechanicAvailabilityRepository.findByMechanicId(
                mechanicId
            );

        return toMechanicAvailabilityStateDto(availability);
    }
}

