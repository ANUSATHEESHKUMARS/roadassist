import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { SuperAdminApplicationHistoryResponseDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IGetSuperAdminApplicationHistoryUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { SuperAdminApplicationMapper } from "../../../mappers/SuperAdminApplicationMapper.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import {
    assertSuperAdminReviewerAccount,
    validateSuperAdminHistoryPaginationQuery,
} from "../../../validators/SuperAdminApplicationValidator.ts";

export class GetSuperAdminApplicationHistoryUseCase
    implements IGetSuperAdminApplicationHistoryUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<SuperAdminApplicationHistoryResponseDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );

        const applicationId = validateApplicationObjectId(
            rawApplicationId,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const { page, limit } = validateSuperAdminHistoryPaginationQuery(
            rawPage,
            rawLimit
        );

        const application =
            await this.applicationRepository.findById(applicationId);
        if (!application || !application.id) {
            throw new NotfoundError(
                "Admin application not found",
                "ADMIN_APPLICATION_NOT_FOUND"
            );
        }

        const { applications, total } =
            await this.applicationRepository.findHistoryByUserId(
                application.userId,
                page,
                limit
            );

        const now = this.clock();
        const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

        return {
            applicationId: application.id,
            applicantId: application.userId,
            applications: applications.map((item) =>
                SuperAdminApplicationMapper.toSummaryDto(item, now)
            ),
            pagination: {
                page,
                limit,
                total,
                totalPages,
            },
        };
    }
}

