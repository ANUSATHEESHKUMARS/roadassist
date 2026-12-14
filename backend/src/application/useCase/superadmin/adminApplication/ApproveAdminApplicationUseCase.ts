import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { IIdentityDocumentVerificationService } from "../../../contracts/IIdentityDocumentVerificationService.ts";
import type { SuperAdminApplicationReviewResultDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import { HttpStatusCode } from "../../../enum/httpCodes.ts";
import type { IApproveAdminApplicationUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { SuperAdminApplicationMapper } from "../../../mappers/SuperAdminApplicationMapper.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
} from "../../../validators/AdminApplicationValidator.ts";
import { assertSuperAdminReviewerAccount } from "../../../validators/SuperAdminApplicationValidator.ts";

export class ApproveAdminApplicationUseCase
    implements IApproveAdminApplicationUseCase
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
    ): Promise<SuperAdminApplicationReviewResultDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const reviewer = assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );
        const reviewerId = reviewer.userId as string;

        const applicationId = validateApplicationObjectId(
            rawApplicationId,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const existing =
            await this.applicationRepository.findById(applicationId);
        if (!existing || !existing.id) {
            throw new NotfoundError(
                "Admin application not found",
                "ADMIN_APPLICATION_NOT_FOUND"
            );
        }

        const now = this.clock();
        const effectiveStatus = existing.getEffectiveStatus(now);
        if (effectiveStatus !== "pending") {
            throw new AppError(
                `Cannot approve application in '${effectiveStatus}' status. Only pending applications can be approved`,
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        const document = await this.documentRepository.findById(
            existing.identityDocumentId
        );

        await this.identityDocumentVerificationService.assertSafeForApplicationApproval(
            document,
            existing
        );

        let approvedEntity;
        try {
            approvedEntity = existing.approve(reviewerId, now);
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        const approvalExpiresAt = approvedEntity.approvalExpiresAt;
        if (!approvalExpiresAt) {
            throw new Error("Approved application missing approvalExpiresAt");
        }

        const persisted = await this.applicationRepository.approvePending({
            applicationId,
            reviewerId,
            reviewedAt: now,
            approvalExpiresAt,
        });

        if (!persisted) {
            throw new AppError(
                "Application status changed concurrently and could not be approved. Please refresh and try again",
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_REVIEW_CONFLICT"
            );
        }

        return {
            application: SuperAdminApplicationMapper.toDetailRecordDto(
                persisted,
                now
            ),
        };
    }
}

