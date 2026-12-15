import type {
    VehicleAnalysisInput,
    VehicleAnalysisResult,
} from "../dtos/ai/VehicleAssistantDto.ts";

export interface IVehicleAssistantService {
    analyzeVehicleProblem(
        input: VehicleAnalysisInput
    ): Promise<VehicleAnalysisResult>;
}
