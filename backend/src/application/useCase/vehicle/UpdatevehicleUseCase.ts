import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IFileStorageService } from "../../contracts/IFileStorageService.js";
import { UpdateVehicleDto } from "../../dtos/updateVehicleDto.js";
import { IUpdateVehicelUseCase } from "../../interfaces/vehicle/IUpdateVehicleUsecase.js";

export class UpdateVehicleUseCase implements IUpdateVehicelUseCase {
    constructor(private _vehicleRepository: IVehicleRepository,
        private _fileStoregeService : IFileStorageService
    ) { }
    async updateVehicele(vehicleId: string, userId: string, updateData: UpdateVehicleDto, files: {
        vehicleImage?: Express.Multer.File | undefined;
        insuranceCertificateImage?: Express.Multer.File | undefined;
        pucCertificateImage?: Express.Multer.File | undefined;
    }): Promise<Vehicle | null> {
        const vehicle = await this._vehicleRepository.findById(vehicleId)
        if (!vehicle) {
            throw new NotfoundError("vehicle not found", "VEHICLE_NOT_FOUND")
        }
        if (vehicle.userId !== userId) {
            throw new ForbiddenError('you do not have permission to update this vehicle', "VEHICLE_ACCESS_DENIED")
        }


        let vehicleImageUrl = vehicle.vehicleImage;
        let insuranceCertificateImageUrl = vehicle.insuranceCertificateImage;
        let pucCertificateImageUrl = vehicle.pucCertificateImage;

        if (files.vehicleImage) {
            vehicleImageUrl = await this._fileStoregeService.upload(
                files.vehicleImage.buffer,
                "roadassist/vehicles",
                files.vehicleImage.mimetype
            );
        }

        if (files.insuranceCertificateImage) {
            insuranceCertificateImageUrl = await this._fileStoregeService.upload(
                files.insuranceCertificateImage.buffer,
                "roadassist/vehicles/insurance",
                files.insuranceCertificateImage.mimetype
            );
        }

        if (files.pucCertificateImage) {
            pucCertificateImageUrl = await this._fileStoregeService.upload(
                files.pucCertificateImage.buffer,
                "roadassist/vehicles/puc",
                files.pucCertificateImage.mimetype
            );
        }

        const vehicleDataToUpdate: Partial<Vehicle> = {
            ...(updateData.registrationNumber !== undefined && {
                registrationNumber: updateData.registrationNumber,
            }),
            ...(updateData.brand !== undefined && {
                brand: updateData.brand,
            }),
            ...(updateData.vehicleType !== undefined && {
                vehicleType: updateData.vehicleType,
            }),
            ...(updateData.model !== undefined && {
                model: updateData.model,
            }),
            ...(updateData.year !== undefined && {
                year: updateData.year,
            }),
            ...(updateData.fuelType !== undefined && {
                fuelType: updateData.fuelType,
            }),
            ...(updateData.color !== undefined && {
                color: updateData.color,
            }),
            vehicleImage: vehicleImageUrl,
            insuranceCertificateImage: insuranceCertificateImageUrl,
            pucCertificateImage: pucCertificateImageUrl
        };

        const updateVehicle = await this._vehicleRepository.update(vehicleId, vehicleDataToUpdate)
        if (!updateVehicle) {
            throw new NotfoundError("Vehicle not found", "VEHICLE_NOT_FOUND")
        }
        return updateVehicle
    }

}