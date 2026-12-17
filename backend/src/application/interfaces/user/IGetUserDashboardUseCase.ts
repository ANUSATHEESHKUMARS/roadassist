import type { UserDashboardResponseDTO } from "../../dtos/user/UserDashboardDto.js";

export interface IGetUserDashboardUseCase {
    execute(userId: string): Promise<UserDashboardResponseDTO>;
}

