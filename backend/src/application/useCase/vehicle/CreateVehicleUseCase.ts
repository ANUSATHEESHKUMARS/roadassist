import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { IFileStorageService } from "../../contracts/IFileStorageService.js";
import { VehicleDto } from "../../dtos/vehicle.js";
import { ICreateVehicleUseCase } from "../../interfaces/vehicle/ICreateVehicle.js";
import { IVehiclevalidator } from "../../validators/interfaces/IVehicleValidator.js";
import { validateVehicleFiles } from "../../validators/VehicleFileValidator.js";

export class CreateVehicleUseCase implements ICreateVehicleUseCase {
     constructor(private _vehicleRepository: IVehicleRepository,
          private _vehicleValidator: IVehiclevalidator,
          private _fileStorageService: IFileStorageService
     ) { }

     private async cleanupUploadedFiles(keys: Array<string | undefined>): Promise<void> {
          await Promise.allSettled(
               keys
                    .filter((key): key is string => Boolean(key))
                    .map((key) => this._fileStorageService.delete(key))
          );
     }

     async execute(vehicleDto: VehicleDto, userId: string, files: {
          vehicleImage?: Express.Multer.File | undefined,
          insuranceCertificateImage?: Express.Multer.File | undefined;
          pucCertificateImage?: Express.Multer.File | undefined;
     }): Promise<Vehicle> {
          const sanitizedDto = this._vehicleValidator.validateCreate(vehicleDto);
          validateVehicleFiles(files);

          const existing = await this._vehicleRepository.findByRegistrationNumber(
               sanitizedDto.registrationNumber
          );
          if (existing) {
               throw new ConflictError(
                    "This registration number is already registered",
                    "DUPLICATE_REGISTRATION_NUMBER"
               );
          }

          let vehicleImageUrl: string | undefined;
          let insuranceCertificateImageUrl: string | undefined;
          let pucCertificateImageUrl: string | undefined;

          try {
               if (files.vehicleImage) {
                    vehicleImageUrl = await this._fileStorageService.upload(
                         files.vehicleImage.buffer,
                         "roadassist/vehicles",
                         files.vehicleImage.mimetype
                    );
               }

               if (files.insuranceCertificateImage) {
                    insuranceCertificateImageUrl = await this._fileStorageService.upload(
                         files.insuranceCertificateImage.buffer,
                         "roadassist/vehicles/insurance",
                         files.insuranceCertificateImage.mimetype
                    );
               }

               if (files.pucCertificateImage) {
                    pucCertificateImageUrl = await this._fileStorageService.upload(
                         files.pucCertificateImage.buffer,
                         "roadassist/vehicles/puc",
                         files.pucCertificateImage.mimetype
                    );
               }

               const vehicle = new Vehicle(
                    userId,
                    sanitizedDto.registrationNumber,
                    sanitizedDto.vehicleType,
                    sanitizedDto.brand,
                    sanitizedDto.model,
                    sanitizedDto.year,
                    sanitizedDto.fuelType,
                    sanitizedDto.color,
                    vehicleImageUrl,
                    insuranceCertificateImageUrl,
                    pucCertificateImageUrl
               );

               return await this._vehicleRepository.create(vehicle);
          } catch (error) {
               await this.cleanupUploadedFiles([
                    vehicleImageUrl,
                    insuranceCertificateImageUrl,
                    pucCertificateImageUrl,
               ]);
               throw error;
          }
     }
}


