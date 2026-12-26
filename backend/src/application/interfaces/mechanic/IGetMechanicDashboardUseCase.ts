import type {
    MechanicDashboardResponseDto,
    MechanicRevenueRange,
} from "../../dtos/mechanic/MechanicDashboardDto.js";

export interface IGetMechanicDashboardUseCase {
    execute(
        mechanicId: string,
        range?: MechanicRevenueRange
    ): Promise<MechanicDashboardResponseDto>;
}

