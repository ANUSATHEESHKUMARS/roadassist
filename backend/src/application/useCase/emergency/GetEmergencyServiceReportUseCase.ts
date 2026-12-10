import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
    IEmergencyRepairRepository,
    IEmergencyServiceReportRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type { EmergencyServiceReportDto } from "../../dtos/emergency/EmergencyWorkflowDtos.js";
import type { IGetEmergencyServiceReportUseCase } from "../../interfaces/emergency/IEmergencyWorkflowUseCases.js";
import { buildEmergencyServiceReport } from "../../services/EmergencyServiceReportBuilder.js";

export class GetEmergencyServiceReportUseCase
    implements IGetEmergencyServiceReportUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly userRepository: IUserRepository,
        private readonly vehicleRepository: IVehicleRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly inspectionRepository: IEmergencyInspectionRepository,
        private readonly estimateRepository: IEmergencyEstimateRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly repairRepository: IEmergencyRepairRepository,
        private readonly fileStorageService?: IFileStorageService,
        private readonly serviceReportRepository?: IEmergencyServiceReportRepository
    ) {}

    async execute(
        requestId: string,
        requesterId: string
    ): Promise<EmergencyServiceReportDto> {
        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }

        if (
            request.userId !== requesterId &&
            request.assignedMechanicId !== requesterId
        ) {
            throw new ForbiddenError(
                "You are not authorized to access this service report"
            );
        }

        if (request.status !== "completed" || !request.assignedMechanicId) {
            throw new ConflictError(
                "Service report is generated after repair completion",
                "SERVICE_REPORT_UNAVAILABLE"
            );
        }

        // Prefer the persisted service report stored in MongoDB
        if (this.serviceReportRepository) {
            const persisted =
                await this.serviceReportRepository.findByEmergencyRequestId(
                    requestId
                );
            if (persisted) {
                return persisted.toObject();
            }
        }

        // Backward-compatible backfill for requests completed before report persistence was introduced
        const repair =
            await this.repairRepository.findByEmergencyRequestId(requestId);
        if (!repair || repair.status !== "completed") {
            throw new ConflictError(
                "Incomplete emergency workflow records for service report",
                "INCOMPLETE_SERVICE_REPORT"
            );
        }

        const reportEntity = await buildEmergencyServiceReport(
            {
                emergencyRequestRepository: this.emergencyRequestRepository,
                userRepository: this.userRepository,
                vehicleRepository: this.vehicleRepository,
                mechanicApplicationRepository:
                    this.mechanicApplicationRepository,
                inspectionRepository: this.inspectionRepository,
                estimateRepository: this.estimateRepository,
                emergencyPaymentRepository: this.emergencyPaymentRepository,
                fileStorageService: this.fileStorageService,
            },
            {
                request,
                repair,
                ...(request.completedAt
                    ? { completedAt: request.completedAt }
                    : {}),
            }
        );

        if (this.serviceReportRepository) {
            try {
                const saved =
                    await this.serviceReportRepository.create(reportEntity);
                return saved.toObject();
            } catch {
                const existing =
                    await this.serviceReportRepository.findByEmergencyRequestId(
                        requestId
                    );
                if (existing) {
                    return existing.toObject();
                }
            }
        }

        return reportEntity.toObject();
    }
}
