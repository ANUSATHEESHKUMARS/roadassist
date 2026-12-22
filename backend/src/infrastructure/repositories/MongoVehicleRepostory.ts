import { Types } from "mongoose";
import { VehicleMapper } from "../../application/mappers/VehicleMapper.js";
import { normalizeRegistrationNumber } from "../../application/validators/VehicleValidator.js";
import {
    IUserVehicleDashboardRepository,
    IVehicleRepository,
} from "../../domain/repositories/IVehicleRepository.js";
import { Vehicle } from "../../domain/vehilce/Vehilce.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import { IVehicleDocument, VehicleModel } from "../databases/models/VehicleModel.js";
import { MongoBasRepository } from "./MongoBaseRepostory.js";

function isMongoDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
    );
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildRegistrationMatchRegex(normalizedReg: string): RegExp {
    const pattern = normalizedReg
        .split("")
        .map((ch) => escapeRegex(ch))
        .join("[\\s-]*");
    return new RegExp(`^\\s*${pattern}\\s*$`, "i");
}

export class VehicleRepostory
    extends MongoBasRepository<IVehicleDocument>
    implements IVehicleRepository, IUserVehicleDashboardRepository {
constructor(){
    super(VehicleModel)
}
    async create(vehicle: Vehicle): Promise<Vehicle> {
        try {
            const document = await this.createDocument({
                userId: vehicle.userId,
                registrationNumber: normalizeRegistrationNumber(vehicle.registrationNumber),
                vehicleType:vehicle.vehicleType,
                brand: vehicle.brand,
                model: vehicle.model,
                year: vehicle.year,
                fuelType: vehicle.fuelType,
                color: vehicle.color,
                vehicleImage:vehicle.vehicleImage,
                insuranceCertificateImage:vehicle.insuranceCertificateImage,
                pucCertificateImage:vehicle.pucCertificateImage

            })
            return VehicleMapper.toDomain(document)
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new ConflictError(
                    "This registration number is already registered",
                    "DUPLICATE_REGISTRATION_NUMBER"
                );
            }
            throw error;
        }
    }


    async findByUserId(userId: string): Promise<Vehicle[]> {
        const document = await this.model.find({
            userId: userId
        })
     return document.map((document) =>VehicleMapper.toDomain(document))
    }

    async countByUserId(userId: string): Promise<number> {
        return this.model.countDocuments({ userId }).exec();
    }

    async findPreviewByUserId(userId: string, limit: number): Promise<Vehicle[]> {
        const safeLimit = Math.max(1, Math.min(20, Math.trunc(limit)));
        const documents = await this.model
            .find({ userId })
            .select(
                "userId registrationNumber vehicleType brand model year fuelType color vehicleImage"
            )
            .sort({ _id: -1 })
            .limit(safeLimit)
            .exec();
        return documents.map((document) => VehicleMapper.toDomain(document));
    }

    async findById(vehicleId: string): Promise<Vehicle | null> {
        if (!Types.ObjectId.isValid(vehicleId)) {
            return null;
        }
        const vehicleDetail = await this.findByIdDocument(vehicleId)
        if (!vehicleDetail) {
            return null
        }
     return VehicleMapper.toDomain(vehicleDetail)
    }

    async findByRegistrationNumber(
        registrationNumber: string,
        excludeVehicleId?: string
    ): Promise<Vehicle | null> {
        const normalized = normalizeRegistrationNumber(registrationNumber);
        if (!normalized) {
            return null;
        }

        const query: Record<string, unknown> = {
            registrationNumber: { $regex: buildRegistrationMatchRegex(normalized) },
        };

        if (excludeVehicleId && Types.ObjectId.isValid(excludeVehicleId)) {
            query._id = { $ne: new Types.ObjectId(excludeVehicleId) };
        }

        const doc = await this.model.findOne(query).exec();
        return doc ? VehicleMapper.toDomain(doc) : null;
    }

    async findByIds(vehicleIds: string[]): Promise<Vehicle[]> {
        const validIds = vehicleIds.filter((id) => Types.ObjectId.isValid(id));
        if (validIds.length === 0) {
            return [];
        }
        const documents = await this.model.find({
            _id: { $in: validIds.map((id) => new Types.ObjectId(id)) },
        }).exec();
        return documents.map((document) => VehicleMapper.toDomain(document));
    }

    async update(vehicleId: string, vehicle: Partial<Vehicle>): Promise<Vehicle | null> {
        if (!Types.ObjectId.isValid(vehicleId)) {
            return null;
        }

        const safeUpdate: Partial<IVehicleDocument> = {
            ...(vehicle.registrationNumber !== undefined && {
                registrationNumber: normalizeRegistrationNumber(vehicle.registrationNumber),
            }),
            ...(vehicle.vehicleType !== undefined && { vehicleType: vehicle.vehicleType }),
            ...(vehicle.brand !== undefined && { brand: vehicle.brand }),
            ...(vehicle.model !== undefined && { model: vehicle.model }),
            ...(vehicle.year !== undefined && { year: vehicle.year }),
            ...(vehicle.fuelType !== undefined && { fuelType: vehicle.fuelType }),
            ...(vehicle.color !== undefined && { color: vehicle.color }),
            ...(vehicle.vehicleImage !== undefined && { vehicleImage: vehicle.vehicleImage }),
            ...(vehicle.insuranceCertificateImage !== undefined && {
                insuranceCertificateImage: vehicle.insuranceCertificateImage,
            }),
            ...(vehicle.pucCertificateImage !== undefined && {
                pucCertificateImage: vehicle.pucCertificateImage,
            }),
        };

        try {
            const document = await this.updateDocument(vehicleId, safeUpdate)
            if (!document) {
                return null
            }

            return VehicleMapper.toDomain(document)
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new ConflictError(
                    "This registration number is already registered",
                    "DUPLICATE_REGISTRATION_NUMBER"
                );
            }
            throw error;
        }
    }
  async delete(vehicleId: string): Promise<boolean> {
      if (!Types.ObjectId.isValid(vehicleId)) {
          return false;
      }
      const document = await this.model.findByIdAndDelete(vehicleId)
      
    if (!document) {
        return false;
    }

    return true;
}
  
}

