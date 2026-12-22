import { Vehicle } from "../vehilce/Vehilce.js";

export interface IVehicleRepository {
    create(vehilce:Vehicle):Promise<Vehicle>
    findByUserId(userId : string):Promise<Vehicle[]>
    findById(vehicleId:string):Promise<Vehicle | null>
    findByRegistrationNumber(registrationNumber: string, excludeVehicleId?: string): Promise<Vehicle | null>
    findByIds(vehicleIds: string[]):Promise<Vehicle[]>
    update(vehicleId : string , vehicle : Partial<Vehicle>):Promise<Vehicle|null>
    delete(vehicleId: string):Promise<boolean>
}

export interface IUserVehicleDashboardRepository {
    countByUserId(userId: string): Promise<number>;
    findPreviewByUserId(userId: string, limit: number): Promise<Vehicle[]>;
    findByIds(vehicleIds: string[]): Promise<Vehicle[]>;
}


