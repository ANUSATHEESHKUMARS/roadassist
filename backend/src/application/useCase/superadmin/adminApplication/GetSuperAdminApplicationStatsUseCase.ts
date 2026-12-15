import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import type { SuperAdminApplicationStatsDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IGetSuperAdminApplicationStatsUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class GetSuperAdminApplicationStatsUseCase
    implements IGetSuperAdminApplicationStatsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string
    ): Promise<SuperAdminApplicationStatsDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );

        return this.applicationRepository.getApplicationStats(this.clock());
    }
}

