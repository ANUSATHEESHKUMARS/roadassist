import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IFileStorageService } from "../../contracts/IFileStorageService.js";
import { IGetVehicleBYIdUseCase } from "../../interfaces/vehicle/IGetvehicleByid.js";

export class GetVehicleByIdUseCase implements IGetVehicleBYIdUseCase {
  constructor(private _vehicleRepostory: IVehicleRepository,
    private _fileStorageService: IFileStorageService
  ) { }

  getVehicleById = async (vehicleId: string, userId: string): Promise<Vehicle | null> => {
    const vehicle = await this._vehicleRepostory.findById(vehicleId)


    if (!vehicle) {
      throw new NotfoundError(
        "vehicle not found",
        "VEHICLE_NOT_FOUND"
      );
    }

    if (vehicle.userId !== userId) {
      throw new ForbiddenError(
        "You do not have permission to access this vehicle",
        "VEHICLE_ACCESS_DENIED"
      );
    }
    if (vehicle.vehicleImage) {
      vehicle.vehicleImage =
        await this._fileStorageService.getUrl(
          vehicle.vehicleImage
        );
    }

    if (vehicle.insuranceCertificateImage) {
      vehicle.insuranceCertificateImage =
        await this._fileStorageService.getUrl(
          vehicle.insuranceCertificateImage
        );
    }

    if (vehicle.pucCertificateImage) {
      vehicle.pucCertificateImage =
        await this._fileStorageService.getUrl(
          vehicle.pucCertificateImage
        );
    }

    return vehicle;
  };


}