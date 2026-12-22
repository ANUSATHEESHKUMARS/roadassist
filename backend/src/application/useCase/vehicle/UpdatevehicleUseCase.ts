import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IFileStorageService } from "../../contracts/IFileStorageService.js";
import { UpdateVehicleDto } from "../../dtos/updateVehicleDto.js";
import { IUpdateVehicelUseCase } from "../../interfaces/vehicle/IUpdateVehicleUsecase.js";
import type { IVehiclevalidator } from "../../validators/interfaces/IVehicleValidator.js";
import { validateVehicleFiles } from "../../validators/VehicleFileValidator.js";
import {
    isValidVehicleObjectId,
    VehicleValidator,
} from "../../validators/VehicleValidator.js";

export class UpdateVehicleUseCase implements IUpdateVehicelUseCase {
    constructor(
        private _vehicleRepository: IVehicleRepository,
        private _fileStoregeService: IFileStorageService,
        private _vehicleValidator: IVehiclevalidator = new VehicleValidator()
    ) {}

    private async cleanupFiles(keys: Array<string | undefined>): Promise<void> {
        await Promise.allSettled(
            keys
                .filter((key): key is string => Boolean(key))
                .map((key) => this._fileStoregeService.delete(key))
        );
    }

    async updateVehicele(
        vehicleId: string,
        userId: string,
        updateData: UpdateVehicleDto,
        files: {
            vehicleImage?: Express.Multer.File | undefined;
            insuranceCertificateImage?: Express.Multer.File | undefined;
            pucCertificateImage?: Express.Multer.File | undefined;
        }
    ): Promise<Vehicle | null> {
        if (!isValidVehicleObjectId(vehicleId)) {
            throw new BadRequest("Invalid vehicle ID", "INVALID_VEHICLE_ID");
        }

        const hasFiles = Boolean(
            files.vehicleImage ||
                files.insuranceCertificateImage ||
                files.pucCertificateImage
        );
        const sanitizedUpdate = this._vehicleValidator.validateUpdate(
            updateData,
            hasFiles
        );
        validateVehicleFiles(files);

        const vehicle = await this._vehicleRepository.findById(vehicleId);
        if (!vehicle) {
            throw new NotfoundError("Vehicle not found", "VEHICLE_NOT_FOUND");
        }
        if (vehicle.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to modify this vehicle",
                "VEHICLE_ACCESS_DENIED"
            );
        }

        if (sanitizedUpdate.registrationNumber) {
            const conflictingVehicle =
                await this._vehicleRepository.findByRegistrationNumber(
                    sanitizedUpdate.registrationNumber,
                    vehicleId
                );
            if (conflictingVehicle) {
                throw new ConflictError(
                    "This registration number is already registered",
                    "DUPLICATE_REGISTRATION_NUMBER"
                );
            }
        }

        let uploadedVehicleImage: string | undefined;
        let uploadedInsuranceImage: string | undefined;
        let uploadedPucImage: string | undefined;

        try {
            if (files.vehicleImage) {
                uploadedVehicleImage = await this._fileStoregeService.upload(
                    files.vehicleImage.buffer,
                    "roadassist/vehicles",
                    files.vehicleImage.mimetype
                );
            }

            if (files.insuranceCertificateImage) {
                uploadedInsuranceImage = await this._fileStoregeService.upload(
                    files.insuranceCertificateImage.buffer,
                    "roadassist/vehicles/insurance",
                    files.insuranceCertificateImage.mimetype
                );
            }

            if (files.pucCertificateImage) {
                uploadedPucImage = await this._fileStoregeService.upload(
                    files.pucCertificateImage.buffer,
                    "roadassist/vehicles/puc",
                    files.pucCertificateImage.mimetype
                );
            }

            const vehicleDataToUpdate: Partial<Vehicle> = {
                ...(sanitizedUpdate.registrationNumber !== undefined && {
                    registrationNumber: sanitizedUpdate.registrationNumber,
                }),
                ...(sanitizedUpdate.brand !== undefined && {
                    brand: sanitizedUpdate.brand,
                }),
                ...(sanitizedUpdate.vehicleType !== undefined && {
                    vehicleType: sanitizedUpdate.vehicleType,
                }),
                ...(sanitizedUpdate.model !== undefined && {
                    model: sanitizedUpdate.model,
                }),
                ...(sanitizedUpdate.year !== undefined && {
                    year: sanitizedUpdate.year,
                }),
                ...(sanitizedUpdate.fuelType !== undefined && {
                    fuelType: sanitizedUpdate.fuelType,
                }),
                ...(sanitizedUpdate.color !== undefined && {
                    color: sanitizedUpdate.color,
                }),
                ...(uploadedVehicleImage !== undefined && {
                    vehicleImage: uploadedVehicleImage,
                }),
                ...(uploadedInsuranceImage !== undefined && {
                    insuranceCertificateImage: uploadedInsuranceImage,
                }),
                ...(uploadedPucImage !== undefined && {
                    pucCertificateImage: uploadedPucImage,
                }),
            };

            const updatedVehicle = await this._vehicleRepository.update(
                vehicleId,
                vehicleDataToUpdate
            );
            if (!updatedVehicle) {
                throw new NotfoundError("Vehicle not found", "VEHICLE_NOT_FOUND");
            }

            // Delete replaced previous keys only after persistence succeeds
            const replacedOldKeys: Array<string | undefined> = [
                uploadedVehicleImage && vehicle.vehicleImage !== uploadedVehicleImage
                    ? vehicle.vehicleImage
                    : undefined,
                uploadedInsuranceImage &&
                vehicle.insuranceCertificateImage !== uploadedInsuranceImage
                    ? vehicle.insuranceCertificateImage
                    : undefined,
                uploadedPucImage && vehicle.pucCertificateImage !== uploadedPucImage
                    ? vehicle.pucCertificateImage
                    : undefined,
            ];
            await this.cleanupFiles(replacedOldKeys);

            return updatedVehicle;
        } catch (error) {
            await this.cleanupFiles([
                uploadedVehicleImage,
                uploadedInsuranceImage,
                uploadedPucImage,
            ]);
            throw error;
        }
    }
}