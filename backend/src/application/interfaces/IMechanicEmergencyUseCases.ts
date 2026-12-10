import { EmergencyRequest } from "../../domain/User/entities/EmergencyRequest.js";
import type { MechanicAvailabilityStateDto } from "../dtos/mechanic/MechanicAvailabilityDto.js";

export interface IUpdateMechanicAvailabilityUseCase {
    execute(
        mechanicId: string,
        isAvailable: boolean,
        latitude?: number,
        longitude?: number
    ): Promise<MechanicAvailabilityStateDto>;
}

export interface IGetMechanicAvailabilityUseCase {
    execute(mechanicId: string): Promise<MechanicAvailabilityStateDto>;
}

export interface IGetNearbyEmergencyRequestsUseCase {
    execute(mechanicId: string): Promise<EmergencyRequest[]>;
}

export interface IAcceptEmergencyRequestUseCase {
    execute(requestId: string, mechanicId: string): Promise<EmergencyRequest>;
}

export interface IRejectEmergencyRequestUseCase {
    execute(requestId: string, mechanicId: string): Promise<EmergencyRequest>;
}

export interface IGetEmergencyRequestStatusUseCase {
    execute(requestId: string, userId: string): Promise<{
        request: EmergencyRequest;
        mechanicDetails: {
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;
    }>;
}

export interface IGetUserEmergencyRequestsUseCase {
    execute(userId: string): Promise<EmergencyRequest[]>;
}

export interface IGetAssignedEmergencyRequestDetailsUseCase {
    execute(requestId: string, mechanicId: string): Promise<{
        request: EmergencyRequest;
        customerDetails: {
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;
    }>;
}

export interface IGetMechanicAcceptedRequestsUseCase {
    execute(mechanicId: string): Promise<EmergencyRequest[]>;
}
