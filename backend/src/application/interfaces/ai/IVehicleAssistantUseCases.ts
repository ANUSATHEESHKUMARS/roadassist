import type { VehicleAssistantResponseDTO } from "../../dtos/ai/VehicleAssistantDto.ts";

export interface IAnalyzeVehicleProblemUseCase {
    execute(
        userId: string,
        rawInput: unknown
    ): Promise<VehicleAssistantResponseDTO>;
}

