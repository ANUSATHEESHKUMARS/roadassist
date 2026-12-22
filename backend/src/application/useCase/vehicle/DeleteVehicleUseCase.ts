import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IRemoveVehicleUseCase } from "../../interfaces/vehicle/IRemoveVehicle.js";
import { isValidVehicleObjectId } from "../../validators/VehicleValidator.js";

export class DeleteVehicleUseCase implements IRemoveVehicleUseCase{
    constructor(private _vehicleRepository : IVehicleRepository){}
   async  deleteById(vehicleId: string, userId : string): Promise<string> {
        if (!isValidVehicleObjectId(vehicleId)) {
            throw new BadRequest("Invalid vehicle ID", "INVALID_VEHICLE_ID");
        }

        const vehicle = await this._vehicleRepository.findById(vehicleId)
        if(!vehicle){
            throw new NotfoundError("vehicle is not found", "VEHICLE_NOT_FOUND")
        }
        if(vehicle.userId !== userId){
            throw new ForbiddenError("you do not have the permission to delete the vehicle", "PERMISSION_REQUIRED")
        }
        const deleteData = await this._vehicleRepository.delete(vehicleId)

        if(!deleteData){
            throw new NotfoundError("Vehicle is not found", "VEHICLE_IS_NOT_FOUND")
        }
        return "Vehicle deleted succesfully"
    }
}

