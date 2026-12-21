import type { ComplaintStatus } from "../../../domain/complaint/ComplaintTypes.js";
import type {
    ComplaintListPagination,
    IComplaintRepository,
} from "../../../domain/repositories/IComplaintRepository.js";
import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    MechanicComplaintDetailDto,
    MechanicComplaintSummaryDto,
    MechanicDisciplinaryStatusDto,
    SubmitMechanicResponseDto,
} from "../../dtos/complaint/ComplaintDtos.js";
import type { IComplaintNotificationService } from "../../interfaces/complaint/IComplaintNotificationService.js";
import type {
    IGetMechanicComplaintDetailsUseCase,
    IGetMechanicComplaintsUseCase,
    IGetMechanicDisciplinaryStatusUseCase,
    ISubmitMechanicResponseUseCase,
} from "../../interfaces/complaint/IComplaintUseCases.js";
import {
    buildViolationRecordDto,
    toMechanicDetailDto,
    toMechanicSummaryDto,
} from "../../services/ComplaintViewBuilder.js";
import { MechanicOperationalEligibilityService } from "../../services/MechanicOperationalEligibilityService.js";
import { ComplaintValidator } from "../../validators/ComplaintValidator.js";

export class GetMechanicComplaintsUseCase
    implements IGetMechanicComplaintsUseCase
{
    constructor(private readonly complaintRepository: IComplaintRepository) {}

    async execute(
        mechanicId: string,
        query: {
            status?: ComplaintStatus;
            page?: number;
            limit?: number;
        }
    ): Promise<{
        items: MechanicComplaintSummaryDto[];
        pagination: ComplaintListPagination;
    }> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new UnauthorizedError("Mechanic authentication required");
        }

        const { page, limit } = ComplaintValidator.validatePagination(
            query.page,
            query.limit
        );
        const status =
            query.status !== undefined
                ? ComplaintValidator.validateStatus(query.status)
                : undefined;

        const { items, pagination } =
            await this.complaintRepository.findByMechanic({
                mechanicId,
                ...(status !== undefined ? { status } : {}),
                page,
                limit,
            });

        return {
            items: items.map(toMechanicSummaryDto),
            pagination,
        };
    }
}

export class GetMechanicComplaintDetailsUseCase
    implements IGetMechanicComplaintDetailsUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly fileStorageService?: IFileStorageService
    ) {}

    async execute(
        mechanicId: string,
        complaintId: string
    ): Promise<MechanicComplaintDetailDto> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new UnauthorizedError("Mechanic authentication required");
        }

        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        const complaint = await this.complaintRepository.findById(validId);

        if (!complaint) {
            throw new NotfoundError(
                "Complaint not found",
                "COMPLAINT_NOT_FOUND"
            );
        }

        if (complaint.mechanicId !== mechanicId) {
            throw new ForbiddenError(
                "You are not authorized to view this complaint",
                "COMPLAINT_FORBIDDEN"
            );
        }

        return toMechanicDetailDto(complaint, this.fileStorageService);
    }
}

export class SubmitMechanicResponseUseCase
    implements ISubmitMechanicResponseUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly fileStorageService?: IFileStorageService,
        private readonly notificationService?: IComplaintNotificationService
    ) {}

    async execute(
        mechanicId: string,
        complaintId: string,
        dto: SubmitMechanicResponseDto
    ): Promise<MechanicComplaintDetailDto> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new UnauthorizedError("Mechanic authentication required");
        }

        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        const responseText = ComplaintValidator.validateMechanicResponse(
            dto.response
        );
        const evidenceAttachments =
            ComplaintValidator.validateEvidenceAttachments(
                dto.evidenceAttachments,
                mechanicId,
                "mechanic"
            );

        const existing = await this.complaintRepository.findById(validId);
        if (!existing) {
            throw new NotfoundError(
                "Complaint not found",
                "COMPLAINT_NOT_FOUND"
            );
        }
        if (existing.mechanicId !== mechanicId) {
            throw new ForbiddenError(
                "You are not authorized to respond to this complaint",
                "COMPLAINT_FORBIDDEN"
            );
        }
        if (existing.isResolved()) {
            throw new ConflictError(
                "Cannot submit a response after the complaint has been resolved",
                "COMPLAINT_ALREADY_RESOLVED"
            );
        }

        const now = new Date();
        const updated = await this.complaintRepository.submitMechanicResponse({
            complaintId: validId,
            mechanicId,
            responseText,
            evidenceAttachments,
            now,
            auditEntry: {
                action: "mechanic_responded",
                actorId: mechanicId,
                actorRole: "mechanic",
                timestamp: now,
            },
        });

        if (!updated) {
            throw new ConflictError(
                "Complaint state changed concurrently and could not accept a response",
                "COMPLAINT_STATE_CONFLICT"
            );
        }

        if (this.notificationService) {
            await this.notificationService
                .notifyMechanicResponseSubmitted(updated)
                .catch(() => undefined);
        }

        return toMechanicDetailDto(updated, this.fileStorageService);
    }
}

export class GetMechanicDisciplinaryStatusUseCase
    implements IGetMechanicDisciplinaryStatusUseCase
{
    constructor(
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly complaintRepository: IComplaintRepository
    ) {}

    async execute(mechanicId: string): Promise<MechanicDisciplinaryStatusDto> {
        if (!mechanicId || !mechanicId.trim()) {
            throw new UnauthorizedError("Mechanic authentication required");
        }

        const [application, violations] = await Promise.all([
            this.mechanicApplicationRepository.findByUserId(mechanicId),
            this.complaintRepository.findVerifiedViolationsByMechanic(
                mechanicId
            ),
        ]);

        if (!application) {
            throw new NotfoundError(
                "Mechanic application not found",
                "MECHANIC_APPLICATION_NOT_FOUND"
            );
        }

        const now = new Date();
        const state = MechanicOperationalEligibilityService.evaluate(
            application,
            now
        );
        const violationRecords = violations.map(buildViolationRecordDto);
        const latestViolation = violationRecords[0];

        return {
            effectiveOperationalStatus: state.effectiveStatus,
            storedOperationalStatus: state.storedStatus,
            violationCount: state.violationCount,
            suspensionExpired: state.suspensionExpired,
            ...(state.suspendedAt !== undefined
                ? { suspendedAt: state.suspendedAt }
                : {}),
            ...(state.suspendedUntil !== undefined
                ? { suspendedUntil: state.suspendedUntil }
                : {}),
            ...(state.remainingSuspensionMs !== undefined
                ? { remainingSuspensionMs: state.remainingSuspensionMs }
                : {}),
            ...(state.bannedAt !== undefined
                ? { bannedAt: state.bannedAt }
                : {}),
            ...(state.disciplinaryReason !== undefined
                ? { disciplinaryReason: state.disciplinaryReason }
                : {}),
            ...(application.disciplinaryUpdatedAt !== undefined
                ? { disciplinaryUpdatedAt: application.disciplinaryUpdatedAt }
                : {}),
            ...(latestViolation
                ? {
                      latestViolationRef: latestViolation.complaintRef,
                      latestAction: latestViolation.disciplinaryAction,
                  }
                : {}),
            violations: violationRecords,
        };
    }
}

