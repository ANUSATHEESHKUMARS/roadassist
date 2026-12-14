import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import type { AdminApplicationResponseDTO } from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import type { IGetMyAdminApplicationUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { AdminApplicationMapper } from "../../mappers/AdminApplicationMapper.ts";
import { assertAccountStatusActive } from "../../services/AdminApplicantEligibilityPolicy.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

export class GetMyAdminApplicationUseCase
    implements IGetMyAdminApplicationUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string
    ): Promise<AdminApplicationResponseDTO | null> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertAccountStatusActive(await this.userRepository.findById(userId));

        const latest = await this.applicationRepository.findLatestByUserId(userId);
        if (!latest) {
            return null;
        }

        const ownedDoc = await this.documentRepository.findOwnedDocument(
            latest.identityDocumentId,
            userId
        );

        return AdminApplicationMapper.toResponseDto(
            latest,
            ownedDoc?.uploadStatus,
            this.clock()
        );
    }
}

