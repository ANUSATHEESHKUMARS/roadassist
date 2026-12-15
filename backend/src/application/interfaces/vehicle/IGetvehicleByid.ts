import { Vehicle } from "../../../domain/vehilce/Vehilce.js";

export interface IGetVehicleBYIdUseCase{
    getVehicleById(vehicleId:string, userId:string):Promise<Vehicle|null>
}