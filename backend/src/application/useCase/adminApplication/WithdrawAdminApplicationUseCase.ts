import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { NotfoundError } from "../../../shared/errors/NotFoundError.ts";
import type { WithdrawAdminApplicationResponseDTO } from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import { HttpStatusCode } from "../../enum/httpCodes.ts";
import type { IWithdrawAdminApplicationUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { AdminApplicationMapper } from "../../mappers/AdminApplicationMapper.ts";
import { assertAccountStatusActive } from "../../services/AdminApplicantEligibilityPolicy.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

export class WithdrawAdminApplicationUseCase
    implements IWithdrawAdminApplicationUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string,
        rawApplicationId: string
    ): Promise<WithdrawAdminApplicationResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const applicationId = validateApplicationObjectId(
            rawApplicationId,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        assertAccountStatusActive(await this.userRepository.findById(userId));

        const withdrawnAt = this.clock();
        const withdrawn =
            await this.applicationRepository.withdrawPendingByOwner(
                applicationId,
                userId,
                withdrawnAt
            );

        if (!withdrawn) {
            const existingOwned =
                await this.applicationRepository.findByIdAndUserId(
                    applicationId,
                    userId
                );

            if (!existingOwned) {
                throw new NotfoundError(
                    "Admin application not found",
                    "ADMIN_APPLICATION_NOT_FOUND"
                );
            }

            throw new AppError(
                `Cannot withdraw application in '${existingOwned.status}' status. Only pending applications can be withdrawn`,
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        return {
            application: AdminApplicationMapper.toResponseDto(withdrawn),
        };
    }
}

