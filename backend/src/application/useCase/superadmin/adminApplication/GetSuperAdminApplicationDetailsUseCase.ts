import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { IIdentityDocumentVerificationService } from "../../../contracts/IIdentityDocumentVerificationService.ts";
import type { SuperAdminApplicationDetailDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IGetSuperAdminApplicationDetailsUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { SuperAdminApplicationMapper } from "../../../mappers/SuperAdminApplicationMapper.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class GetSuperAdminApplicationDetailsUseCase
    implements IGetSuperAdminApplicationDetailsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly identityDocumentVerificationService: IIdentityDocumentVerificationService,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string
    ): Promise<SuperAdminApplicationDetailDTO> {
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

        const application =
            await this.applicationRepository.findById(applicationId);
        if (!application) {
            throw new NotfoundError(
                "Admin application not found",
                "ADMIN_APPLICATION_NOT_FOUND"
            );
        }

        const document = await this.documentRepository.findById(
            application.identityDocumentId
        );

        const evaluation =
            await this.identityDocumentVerificationService.evaluateReviewerDocumentAccess(
                document,
                application
            );

        return SuperAdminApplicationMapper.toDetailResponseDto(
            application,
            document,
            evaluation,
            this.clock()
        );
    }
}

