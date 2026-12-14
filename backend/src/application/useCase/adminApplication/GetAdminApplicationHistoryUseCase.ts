import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import type { AdminApplicationHistoryResponseDTO } from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import type { IGetAdminApplicationHistoryUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { AdminApplicationMapper } from "../../mappers/AdminApplicationMapper.ts";
import { assertAccountStatusActive } from "../../services/AdminApplicantEligibilityPolicy.ts";
import {
    validateApplicationObjectId,
    validateHistoryPaginationQuery,
} from "../../validators/AdminApplicationValidator.ts";

export class GetAdminApplicationHistoryUseCase
    implements IGetAdminApplicationHistoryUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<AdminApplicationHistoryResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertAccountStatusActive(await this.userRepository.findById(userId));

        const { page, limit } = validateHistoryPaginationQuery(
            rawPage,
            rawLimit
        );

        const { applications, total } =
            await this.applicationRepository.findHistoryByUserId(
                userId,
                page,
                limit
            );

        const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

        const now = this.clock();

        return {
            applications: applications.map((app) =>
                AdminApplicationMapper.toResponseDto(app, undefined, now)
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

