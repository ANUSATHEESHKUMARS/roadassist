import { UpdateVehicleDto } from "../../dtos/updateVehicleDto.js";
import { VehicleDto } from "../../dtos/vehicle.js";

export interface IVehiclevalidator {
    validate(data: VehicleDto): void;
    validateCreate(rawBody: unknown): VehicleDto;
    validateUpdate(rawBody: unknown, hasFiles?: boolean): UpdateVehicleDto;
}