import { AdminApplication } from "../../../domain/adminApplication/AdminApplication.ts";
import type { IAdminApplicationRepository } from "../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { NotfoundError } from "../../../shared/errors/NotFoundError.ts";
import {
    type AdminIdentityScanConfig,
    resolveAdminApplicationTermsVersion,
} from "../../constants/adminApplicationConfig.ts";
import type { AdminApplicationResponseDTO } from "../../dtos/adminApplication/AdminApplicationDtos.ts";
import { HttpStatusCode } from "../../enum/httpCodes.ts";
import type { ISubmitAdminApplicationUseCase } from "../../interfaces/adminApplication/IAdminApplicationUseCases.ts";
import { AdminApplicationMapper } from "../../mappers/AdminApplicationMapper.ts";
import {
    assertAccountStatusActive,
    assertApplicantOnboardingEligibility,
    assertIdentityVerificationSubmissionAllowed,
    assertNoActiveOrCooldownBlocks,
} from "../../services/AdminApplicantEligibilityPolicy.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
    validateSubmitAdminApplicationInput,
} from "../../validators/AdminApplicationValidator.ts";

export class SubmitAdminApplicationUseCase
    implements ISubmitAdminApplicationUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly transactionManager: ITransactionManager,
        private readonly identityScanConfig: AdminIdentityScanConfig,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawUserId: string,
        rawInput: unknown
    ): Promise<AdminApplicationResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const dto = validateSubmitAdminApplicationInput(rawInput);
        const now = this.clock();

        const account = assertAccountStatusActive(
            await this.userRepository.findById(userId)
        );
        const verifiedProfile = assertApplicantOnboardingEligibility(account);
        assertIdentityVerificationSubmissionAllowed(
            userId,
            this.identityScanConfig
        );

        await assertNoActiveOrCooldownBlocks(
            userId,
            this.applicationRepository,
            now
        );

        const document = await this.documentRepository.findOwnedDocument(
            dto.identityDocumentId,
            userId
        );
        if (!document || !document.id) {
            throw new NotfoundError(
                "Identity document not found",
                "IDENTITY_DOCUMENT_NOT_FOUND"
            );
        }

        try {
            document.assertUsableForSubmissionBy(userId);
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        if (
            dto.identityDocumentType !== undefined &&
            dto.identityDocumentType !== document.documentType
        ) {
            throw new BadRequest(
                "Selected identity document type does not match the uploaded document",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const activeTermsVersion = resolveAdminApplicationTermsVersion();
        if (dto.termsVersion !== activeTermsVersion) {
            throw new AppError(
                "Accepted terms version is stale or does not match the current active terms",
                HttpStatusCode.CONFILCT,
                "ADMIN_TERMS_VERSION_MISMATCH"
            );
        }

        let applicationEntity: AdminApplication;
        try {
            applicationEntity = AdminApplication.createNew({
                userId,
                applicantFullName: verifiedProfile.fullName,
                applicantEmail: verifiedProfile.email,
                applicantPhoneNumber: verifiedProfile.phoneNumber,
                address: dto.address,
                occupation: dto.occupation,
                ...(dto.managementExperience !== undefined
                    ? { managementExperience: dto.managementExperience }
                    : {}),
                motivation: dto.motivation,
                identityDocumentId: document.id,
                identityDocumentType: document.documentType,
                termsAccepted: true,
                termsAcceptedAt: now,
                termsVersion: activeTermsVersion,
            });
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        const persistedApplication =
            await this.transactionManager.execute(async (transaction) => {
                const created = await this.applicationRepository.create(
                    applicationEntity,
                    transaction
                );
                if (!created.id) {
                    throw new Error("Created Admin application missing ID");
                }

                const attachedDocument =
                    await this.documentRepository.attachToApplication(
                        document.id as string,
                        userId,
                        created.id,
                        transaction
                    );

                if (!attachedDocument) {
                    throw new AppError(
                        "Identity document is already attached or no longer usable",
                        HttpStatusCode.CONFILCT,
                        "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
                    );
                }

                return created;
            });

        return AdminApplicationMapper.toResponseDto(
            persistedApplication,
            "attached"
        );
    }
}

