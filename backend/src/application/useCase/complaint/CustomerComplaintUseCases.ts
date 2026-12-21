import type {
    ComplaintServiceType,
    ComplaintStatus,
} from "../../../domain/complaint/ComplaintTypes.js";
import { Complaint } from "../../../domain/complaint/Complaint.js";
import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type {
    ComplaintListPagination,
    IComplaintRepository,
} from "../../../domain/repositories/IComplaintRepository.js";
import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import { COMPLAINT_EVIDENCE_MAX_FILES } from "../../constants/complaintConfig.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    CreateComplaintDto,
    CustomerComplaintDetailDto,
    CustomerComplaintSummaryDto,
    UploadedComplaintEvidenceItemDto,
} from "../../dtos/complaint/ComplaintDtos.js";
import type { IComplaintNotificationService } from "../../interfaces/complaint/IComplaintNotificationService.js";
import type {
    ICreateComplaintUseCase,
    IGetCustomerComplaintDetailsUseCase,
    IGetCustomerComplaintsUseCase,
    IUploadComplaintEvidenceUseCase,
} from "../../interfaces/complaint/IComplaintUseCases.js";
import {
    toCustomerDetailDto,
    toCustomerSummaryDto,
} from "../../services/ComplaintViewBuilder.js";
import { ComplaintValidator } from "../../validators/ComplaintValidator.js";

const ELIGIBLE_EMERGENCY_STATUSES = new Set([
    "assigned",
    "on_the_way",
    "arrived",
    "completed",
    "cancelled",
]);

const ELIGIBLE_BOOKING_STATUSES = new Set([
    "confirmed",
    "in_progress",
    "completed",
    "cancelled",
]);

export class UploadComplaintEvidenceUseCase
    implements IUploadComplaintEvidenceUseCase
{
    constructor(private readonly fileStorageService: IFileStorageService) {}

    async execute(
        actorId: string,
        actorRole: "customer" | "mechanic",
        files: Express.Multer.File[]
    ): Promise<UploadedComplaintEvidenceItemDto[]> {
        if (!actorId || !actorId.trim()) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!Array.isArray(files) || files.length === 0) {
            throw new BadRequest(
                "At least one evidence file is required",
                "INVALID_EVIDENCE_UPLOAD"
            );
        }
        if (files.length > COMPLAINT_EVIDENCE_MAX_FILES) {
            throw new BadRequest(
                `At most ${COMPLAINT_EVIDENCE_MAX_FILES} evidence files are allowed`,
                "TOO_MANY_EVIDENCE_FILES"
            );
        }

        const verifiedMimeTypes = files.map((file) =>
            ComplaintValidator.validateUploadedFile(file)
        );

        const folder = `complaints/${actorId.trim()}/${actorRole}`;
        const uploaded: UploadedComplaintEvidenceItemDto[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i]!;
                const mimeType = verifiedMimeTypes[i]!;
                const storageKey = this.fileStorageService.uploadPrivateAttachment
                    ? (
                          await this.fileStorageService.uploadPrivateAttachment(
                              file.buffer,
                              folder,
                              mimeType,
                              file.originalname || "evidence"
                          )
                      ).storageKey
                    : await this.fileStorageService.upload(
                          file.buffer,
                          folder,
                          mimeType
                      );
                uploaded.push({
                    storageKey,
                    originalName: (file.originalname || "evidence").slice(0, 120),
                    mimeType,
                    sizeBytes: file.size,
                    uploadedByRole: actorRole,
                    uploadedAt: new Date(),
                });
            }
            return uploaded;
        } catch (error) {
            // Safe rollback of orphaned uploads if a subsequent file fails
            await Promise.allSettled(
                uploaded.map((entry) =>
                    this.fileStorageService.delete(entry.storageKey)
                )
            );
            throw error;
        }
    }
}

export class CreateComplaintUseCase implements ICreateComplaintUseCase {
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly fileStorageService?: IFileStorageService,
        private readonly notificationService?: IComplaintNotificationService
    ) {}

    async execute(
        customerId: string,
        dto: CreateComplaintDto
    ): Promise<CustomerComplaintDetailDto> {
        if (!customerId || !customerId.trim()) {
            throw new UnauthorizedError("Customer authentication required");
        }

        const serviceType = ComplaintValidator.validateServiceType(dto.serviceType);
        const serviceId = ComplaintValidator.validateObjectId(
            dto.serviceId,
            "service ID"
        );
        const category = ComplaintValidator.validateCategory(dto.category);
        const description = ComplaintValidator.validateDescription(
            dto.description
        );
        const evidenceAttachments = ComplaintValidator.validateEvidenceAttachments(
            dto.evidenceAttachments,
            customerId,
            "customer"
        );

        const customer = await this.userRepository.findById(customerId);
        if (!customer || customer.status !== "active") {
            throw new ForbiddenError(
                "Active customer account required to submit a complaint",
                "CUSTOMER_INACTIVE"
            );
        }

        let mechanicId: string;

        if (serviceType === "emergency") {
            const request =
                await this.emergencyRequestRepository.findById(serviceId);
            if (!request) {
                throw new NotfoundError(
                    "Emergency request not found",
                    "SERVICE_NOT_FOUND"
                );
            }
            if (request.userId !== customerId) {
                throw new ForbiddenError(
                    "You can only report a problem for your own emergency request",
                    "SERVICE_FORBIDDEN"
                );
            }
            if (!request.assignedMechanicId) {
                throw new ConflictError(
                    "A complaint cannot be filed because no mechanic was assigned to this emergency request",
                    "NO_MECHANIC_ASSIGNED"
                );
            }
            if (!ELIGIBLE_EMERGENCY_STATUSES.has(request.status)) {
                throw new ConflictError(
                    `Complaints cannot be filed in emergency status: ${request.status}`,
                    "SERVICE_NOT_ELIGIBLE_FOR_COMPLAINT"
                );
            }
            mechanicId = request.assignedMechanicId;
        } else {
            const booking = await this.bookingRepository.findById(serviceId);
            if (!booking) {
                throw new NotfoundError(
                    "Scheduled booking not found",
                    "SERVICE_NOT_FOUND"
                );
            }
            if (booking.userId !== customerId) {
                throw new ForbiddenError(
                    "You can only report a problem for your own scheduled booking",
                    "SERVICE_FORBIDDEN"
                );
            }
            if (booking.bookingType !== "scheduled") {
                throw new BadRequest(
                    "Service type does not match booking record",
                    "SERVICE_TYPE_MISMATCH"
                );
            }
            if (!booking.mechanicId) {
                throw new ConflictError(
                    "A complaint cannot be filed because no mechanic is associated with this booking",
                    "NO_MECHANIC_ASSIGNED"
                );
            }
            if (!ELIGIBLE_BOOKING_STATUSES.has(booking.status)) {
                throw new ConflictError(
                    `Complaints cannot be filed while booking is in status: ${booking.status}`,
                    "SERVICE_NOT_ELIGIBLE_FOR_COMPLAINT"
                );
            }
            mechanicId = booking.mechanicId;
        }

        if (mechanicId === customerId) {
            throw new BadRequest(
                "You cannot submit a complaint against yourself",
                "SELF_COMPLAINT_NOT_ALLOWED"
            );
        }

        const mechanic = await this.userRepository.findById(mechanicId);
        if (!mechanic) {
            throw new NotfoundError(
                "Associated mechanic account could not be found",
                "MECHANIC_NOT_FOUND"
            );
        }

        const [existingOpen, existingSubstantiated] = await Promise.all([
            this.complaintRepository.findOpenByServiceAndMechanic(
                serviceType,
                serviceId,
                mechanicId
            ),
            this.complaintRepository.findSubstantiatedByServiceAndMechanic(
                serviceType,
                serviceId,
                mechanicId
            ),
        ]);

        if (existingOpen) {
            throw new ConflictError(
                "An open complaint already exists for this service",
                "DUPLICATE_OPEN_COMPLAINT"
            );
        }

        if (existingSubstantiated) {
            throw new ConflictError(
                "A verified complaint has already been resolved for this service incident",
                "DUPLICATE_SUBSTANTIATED_INCIDENT"
            );
        }

        const now = new Date();
        const complaint = Complaint.create({
            customerId,
            mechanicId,
            originalServiceId: serviceId,
            serviceType,
            category,
            description,
            evidenceAttachments,
            status: "pending",
            investigationHistory: [
                {
                    action: "submitted",
                    actorId: customerId,
                    actorRole: "user",
                    timestamp: now,
                },
            ],
        });

        const created = await this.complaintRepository.create(complaint);

        if (this.notificationService) {
            await this.notificationService
                .notifyComplaintSubmitted(created)
                .catch(() => undefined);
        }

        return toCustomerDetailDto(
            created,
            mechanic.fullName,
            this.fileStorageService
        );
    }
}

export class GetCustomerComplaintsUseCase
    implements IGetCustomerComplaintsUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        customerId: string,
        query: {
            status?: ComplaintStatus;
            serviceType?: ComplaintServiceType;
            page?: number;
            limit?: number;
        }
    ): Promise<{
        items: CustomerComplaintSummaryDto[];
        pagination: ComplaintListPagination;
    }> {
        if (!customerId || !customerId.trim()) {
            throw new UnauthorizedError("Customer authentication required");
        }

        const { page, limit } = ComplaintValidator.validatePagination(
            query.page,
            query.limit
        );
        const status =
            query.status !== undefined
                ? ComplaintValidator.validateStatus(query.status)
                : undefined;
        const serviceType =
            query.serviceType !== undefined
                ? ComplaintValidator.validateServiceType(query.serviceType)
                : undefined;

        const { items, pagination } =
            await this.complaintRepository.findByCustomer({
                customerId,
                ...(status !== undefined ? { status } : {}),
                ...(serviceType !== undefined ? { serviceType } : {}),
                page,
                limit,
            });

        const mechanicIds = Array.from(
            new Set(items.map((item) => item.mechanicId))
        );
        const mechanics = await this.userRepository.findByIds(mechanicIds);
        const mechanicNameMap = new Map(
            mechanics
                .filter((u) => u.userId)
                .map((u) => [u.userId!, u.fullName])
        );

        return {
            items: items.map((item) =>
                toCustomerSummaryDto(
                    item,
                    mechanicNameMap.get(item.mechanicId) ?? "Mechanic"
                )
            ),
            pagination,
        };
    }
}

export class GetCustomerComplaintDetailsUseCase
    implements IGetCustomerComplaintDetailsUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly fileStorageService?: IFileStorageService
    ) {}

    async execute(
        customerId: string,
        complaintId: string
    ): Promise<CustomerComplaintDetailDto> {
        if (!customerId || !customerId.trim()) {
            throw new UnauthorizedError("Customer authentication required");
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

        if (complaint.customerId !== customerId) {
            throw new ForbiddenError(
                "You are not authorized to access this complaint",
                "COMPLAINT_FORBIDDEN"
            );
        }

        const mechanic = await this.userRepository.findById(
            complaint.mechanicId
        );

        return toCustomerDetailDto(
            complaint,
            mechanic?.fullName ?? "Mechanic",
            this.fileStorageService
        );
    }
}
