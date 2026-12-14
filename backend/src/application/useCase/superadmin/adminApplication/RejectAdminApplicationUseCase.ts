import type { IAdminApplicationRepository } from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.ts";
import type { SuperAdminApplicationReviewResultDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import { HttpStatusCode } from "../../../enum/httpCodes.ts";
import type { IRejectAdminApplicationUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { SuperAdminApplicationMapper } from "../../../mappers/SuperAdminApplicationMapper.ts";
import {
    translateAdminApplicationDomainError,
    validateApplicationObjectId,
} from "../../../validators/AdminApplicationValidator.ts";
import {
    assertSuperAdminReviewerAccount,
    validateRejectAdminApplicationInput,
} from "../../../validators/SuperAdminApplicationValidator.ts";

export class RejectAdminApplicationUseCase
    implements IRejectAdminApplicationUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string,
        rawApplicationId: string,
        rawBody: unknown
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

        const dto = validateRejectAdminApplicationInput(rawBody);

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
                `Cannot reject application in '${effectiveStatus}' status. Only pending applications can be rejected`,
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        let rejectedEntity;
        try {
            rejectedEntity = existing.reject(reviewerId, dto.reason, now);
        } catch (error: unknown) {
            translateAdminApplicationDomainError(error);
        }

        const persisted = await this.applicationRepository.rejectPending({
            applicationId,
            reviewerId,
            rejectionReason: rejectedEntity.rejectionReason as string,
            reviewedAt: now,
        });

        if (!persisted) {
            throw new AppError(
                "Application status changed concurrently and could not be rejected. Please refresh and try again",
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

