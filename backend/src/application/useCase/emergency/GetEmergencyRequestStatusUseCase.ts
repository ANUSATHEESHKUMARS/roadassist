import { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
    IEmergencyRepairRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { EmergencyRequest } from "../../../domain/User/entities/EmergencyRequest.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type { StoredMechanicLocation } from "../../dtos/mechanic/MechanicLiveLocationDto.js";
import { IGetEmergencyRequestStatusUseCase } from "../../interfaces/IMechanicEmergencyUseCases.js";
import type { IMechanicLocationStore } from "../../interfaces/mechanic/IMechanicLocationStore.js";
import { withResolvedIssueImages } from "../../services/resolveIssueImageUrls.js";

export class GetEmergencyRequestStatusUseCase
    implements IGetEmergencyRequestStatusUseCase
{
    constructor(
        private readonly _emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly _vehicleRepository?: IVehicleRepository,
        private readonly _mechanicLocationStore?: IMechanicLocationStore,
        private readonly _inspectionRepository?: IEmergencyInspectionRepository,
        private readonly _estimateRepository?: IEmergencyEstimateRepository,
        private readonly _emergencyPaymentRepository?: IEmergencyPaymentRepository,
        private readonly _repairRepository?: IEmergencyRepairRepository,
        private readonly _fileStorageService?: IFileStorageService
    ) {}

    async execute(
        requestId: string,
        userId: string
    ): Promise<{
        request: EmergencyRequest;
        mechanicDetails: {
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;
        vehicleDetails?: {
            vehicleId: string;
            brand: string;
            model: string;
            registrationNumber: string;
            vehicleType: string;
            year: number;
            fuelType: string;
            color: string;
            vehicleImage?: string;
        } | null;
        lastKnownLocation?: StoredMechanicLocation | null;
        inspection?: unknown | null;
        latestEstimate?: unknown | null;
        estimateHistory?: unknown[];
        payment?: unknown | null;
        repair?: unknown | null;
    }> {
        if (!requestId || !requestId.trim()) {
            throw new BadRequest("Request ID is required");
        }

        const result =
            await this._emergencyRequestRepository.findByIdPopulated(requestId);

        if (!result) {
            throw new NotfoundError("Emergency request not found");
        }

        if (result.request.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to view this request"
            );
        }

        const isTrackingActive = ["assigned", "on_the_way", "arrived"].includes(
            result.request.status
        );

        const [
            resolvedRequest,
            vehicle,
            lastKnownLocation,
            inspection,
            estimates,
            payment,
            repair,
        ] = await Promise.all([
            withResolvedIssueImages(result.request, this._fileStorageService),
            this._vehicleRepository
                ? this._vehicleRepository.findById(result.request.vehicleId)
                : Promise.resolve(null),
            isTrackingActive && this._mechanicLocationStore
                ? this._mechanicLocationStore.get(requestId)
                : Promise.resolve(null),
            this._inspectionRepository
                ? this._inspectionRepository.findByEmergencyRequestId(requestId)
                : Promise.resolve(null),
            this._estimateRepository
                ? this._estimateRepository.findAllByEmergencyRequestId(requestId)
                : Promise.resolve([]),
            this._emergencyPaymentRepository
                ? this._emergencyPaymentRepository.findLatestByEmergencyRequestId(
                      requestId
                  )
                : Promise.resolve(null),
            this._repairRepository
                ? this._repairRepository.findByEmergencyRequestId(requestId)
                : Promise.resolve(null),
        ]);

        let vehicleImage = vehicle?.vehicleImage;
        if (
            vehicleImage &&
            this._fileStorageService &&
            !/^https?:\/\//i.test(vehicleImage)
        ) {
            try {
                vehicleImage = await this._fileStorageService.getUrl(vehicleImage);
            } catch {
                // Keep raw key fallback
            }
        }

        const vehicleDetails = vehicle
            ? {
                  vehicleId: vehicle.id!,
                  brand: vehicle.brand,
                  model: vehicle.model,
                  registrationNumber: vehicle.registrationNumber,
                  vehicleType: vehicle.vehicleType,
                  year: vehicle.year,
                  fuelType: vehicle.fuelType,
                  color: vehicle.color,
                  ...(vehicleImage ? { vehicleImage } : {}),
              }
            : null;

        return {
            ...result,
            request: resolvedRequest,
            ...(this._vehicleRepository ? { vehicleDetails } : {}),
            ...(this._mechanicLocationStore ? { lastKnownLocation } : {}),
            ...(this._inspectionRepository
                ? { inspection: inspection ? inspection.toObject() : null }
                : {}),
            ...(this._estimateRepository
                ? {
                      latestEstimate: estimates[0]
                          ? estimates[0].toObject()
                          : null,
                      estimateHistory: estimates.map((e) => e.toObject()),
                  }
                : {}),
            ...(this._emergencyPaymentRepository
                ? {
                      payment: payment
                          ? {
                                paymentId: payment.id!,
                                estimateId: payment.estimateId,
                                estimateRevision: payment.estimateRevision,
                                amount: payment.amount,
                                currency: payment.currency,
                                status: payment.status,
                                razorpayOrderId: payment.razorpayOrderId,
                                ...(payment.razorpayPaymentId
                                    ? {
                                          razorpayPaymentId:
                                              payment.razorpayPaymentId,
                                      }
                                    : {}),
                                ...(payment.paidAt
                                    ? { paidAt: payment.paidAt }
                                    : {}),
                                ...(payment.failureReason
                                    ? { failureReason: payment.failureReason }
                                    : {}),
                            }
                          : null,
                  }
                : {}),
            ...(this._repairRepository
                ? { repair: repair ? repair.toObject() : null }
                : {}),
        };
    }
}

