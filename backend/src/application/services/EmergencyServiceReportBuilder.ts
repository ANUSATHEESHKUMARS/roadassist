import type { IEmergencyRequestRepository } from "../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
} from "../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../../domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../../domain/repositories/IVehicleRepository.js";
import type { EmergencyRequest } from "../../domain/User/entities/EmergencyRequest.js";
import {
    EmergencyRepair,
    EmergencyServiceReport,
} from "../../domain/User/entities/EmergencyWorkflow.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import type { IFileStorageService } from "../contracts/IFileStorageService.js";

export interface EmergencyServiceReportBuilderDeps {
    emergencyRequestRepository: IEmergencyRequestRepository;
    userRepository: IUserRepository;
    vehicleRepository: IVehicleRepository;
    mechanicApplicationRepository: IMechanicApplicationRepository;
    inspectionRepository: IEmergencyInspectionRepository;
    estimateRepository: IEmergencyEstimateRepository;
    emergencyPaymentRepository: IEmergencyPaymentRepository;
    fileStorageService?: IFileStorageService | undefined;
}

/**
 * Assembles a plain, serializable EmergencyServiceReport domain entity from persisted workflow records.
 */
export async function buildEmergencyServiceReport(
    deps: EmergencyServiceReportBuilderDeps,
    input: {
        request: EmergencyRequest;
        repair: EmergencyRepair;
        completedAt?: Date;
        transaction?: ITransactionContext;
    }
): Promise<EmergencyServiceReport> {
    const { request, repair, transaction } = input;
    const requestId = request.id!;
    const mechanicId = request.assignedMechanicId!;

    const [
        customer,
        mechanic,
        vehicle,
        mechanicApp,
        inspection,
        estimates,
        payment,
    ] = await Promise.all([
        deps.userRepository.findById(request.userId),
        deps.userRepository.findById(mechanicId),
        deps.vehicleRepository.findById(request.vehicleId),
        deps.mechanicApplicationRepository.findByUserId(mechanicId),
        deps.inspectionRepository.findByEmergencyRequestId(requestId),
        deps.estimateRepository.findAllByEmergencyRequestId(requestId),
        deps.emergencyPaymentRepository.findLatestByEmergencyRequestId(
            requestId,
            transaction
        ),
    ]);

    if (
        !customer ||
        !mechanic ||
        !vehicle ||
        !inspection ||
        inspection.status !== "completed" ||
        estimates.length === 0 ||
        !payment ||
        payment.status !== "paid" ||
        repair.status !== "completed"
    ) {
        throw new ConflictError(
            "Incomplete emergency workflow records for service report",
            "INCOMPLETE_SERVICE_REPORT"
        );
    }

    const paidEstimate =
        estimates.find((e) => e.id === payment.estimateId) ?? estimates[0]!;

    let vehicleImage = vehicle.vehicleImage;
    if (
        vehicleImage &&
        deps.fileStorageService &&
        !/^https?:\/\//i.test(vehicleImage)
    ) {
        try {
            vehicleImage = await deps.fileStorageService.getUrl(vehicleImage);
        } catch {
            // Keep stored key if signing fails
        }
    }

    const completedAt =
        input.completedAt ?? repair.completedAt ?? request.completedAt ?? new Date();

    return new EmergencyServiceReport({
        reportReference: `EM-${requestId.slice(-6).toUpperCase()}`,
        emergencyRequestId: requestId,
        serviceDate: request.createdAt ?? completedAt,
        completedAt,
        issueCategory: request.emergencyIssueCategory,
        issueTitle: request.issueTitle,
        ...(request.issueDescription !== undefined
            ? { issueDescription: request.issueDescription }
            : {}),
        ...(request.location.address !== undefined
            ? { serviceAddress: request.location.address }
            : {}),
        latitude: request.location.latitude,
        longitude: request.location.longitude,
        customer: {
            userId: customer.userId!,
            fullName: customer.fullName,
            email: customer.email,
            phoneNumber: customer.phoneNumber,
        },
        mechanic: {
            mechanicId: mechanic.userId!,
            fullName: mechanic.fullName,
            email: mechanic.email,
            phoneNumber: mechanic.phoneNumber,
            ...(mechanicApp?.workshopName
                ? { workshopName: mechanicApp.workshopName }
                : {}),
        },
        vehicle: {
            vehicleId: vehicle.id!,
            brand: vehicle.brand,
            model: vehicle.model,
            registrationNumber: vehicle.registrationNumber,
            vehicleType: vehicle.vehicleType,
            year: vehicle.year,
            fuelType: vehicle.fuelType,
            color: vehicle.color,
            ...(vehicleImage ? { vehicleImage } : {}),
        },
        inspection: inspection.toObject(),
        approvedEstimate: paidEstimate.toObject(),
        estimateHistoryCount: estimates.length,
        payment: {
            paymentId: payment.id!,
            status: payment.status,
            amount: payment.amount,
            currency: payment.currency,
            razorpayOrderId: payment.razorpayOrderId,
            ...(payment.razorpayPaymentId
                ? { razorpayPaymentId: payment.razorpayPaymentId }
                : {}),
            ...(payment.paidAt ? { paidAt: payment.paidAt } : {}),
        },
        repair: repair.toObject(),
    });
}

