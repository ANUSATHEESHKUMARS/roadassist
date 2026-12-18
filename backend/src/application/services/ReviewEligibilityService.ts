import type { IBookingRepository } from "../../domain/repositories/IBookingRepository.js";
import type { IEmergencyRequestRepository } from "../../domain/repositories/IEmergencyRequestRepository.js";
import type { IEmergencyRepairRepository } from "../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicReviewRepository } from "../../domain/repositories/IMechanicReviewRepository.js";
import type { MechanicReview } from "../../domain/User/entities/MechanicReview.js";
import type { ReviewServiceType } from "../../domain/User/Types/ReviewTypes.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../shared/errors/NotFoundError.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import { ReviewValidator } from "../validators/ReviewValidator.js";

export interface VerifiedReviewableService {
    serviceType: ReviewServiceType;
    serviceId: string;
    customerId: string;
    mechanicId: string;
    completedAt: Date;
}

export interface ServiceReviewEligibilityInspection {
    eligibleForNewReview: boolean;
    reasonCode?: string | undefined;
    reasonMessage?: string | undefined;
    canEditExistingReview: boolean;
    editReasonCode?: string | undefined;
    editReasonMessage?: string | undefined;
    editDeadline?: Date | undefined;
    service: VerifiedReviewableService;
    existingReview: MechanicReview | null;
}

export interface CustomerServiceEligibilityState {
    serviceType: ReviewServiceType;
    serviceId: string;
    customerId: string;
    mechanicId?: string | undefined;
    completedAt?: Date | undefined;
    eligibleForNewReview: boolean;
    reasonCode?: string | undefined;
    reasonMessage?: string | undefined;
    canEditExistingReview: boolean;
    editDeadline?: Date | undefined;
    existingReview: MechanicReview | null;
}

export class ReviewEligibilityService {
    constructor(
        private readonly bookingRepository: IBookingRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyRepairRepository: IEmergencyRepairRepository,
        private readonly mechanicReviewRepository: IMechanicReviewRepository
    ) {}

    /**
     * Verifies authoritative ownership, mechanic identity derivation, and terminal
     * completion state without conflating duplicate-review existence checks.
     */
    async verifyServiceOwnershipAndCompletion(
        customerId: string,
        serviceType: ReviewServiceType,
        serviceId: string,
        transaction?: ITransactionContext
    ): Promise<VerifiedReviewableService> {
        const normalizedCustomerId = customerId.trim();
        if (!normalizedCustomerId) {
            throw new ForbiddenError(
                "Authenticated customer ID is required",
                "CUSTOMER_AUTH_REQUIRED"
            );
        }

        const validatedServiceType =
            ReviewValidator.validateServiceType(serviceType);
        const validatedServiceId = ReviewValidator.validateObjectId(
            serviceId,
            "serviceId"
        );

        if (validatedServiceType === "scheduled") {
            return this.verifyScheduledBooking(
                normalizedCustomerId,
                validatedServiceId,
                transaction
            );
        }

        return this.verifyEmergencyService(
            normalizedCustomerId,
            validatedServiceId,
            transaction
        );
    }

    /**
     * Inspects whether a customer can create or edit a review for a completed
     * service while still allowing owners to retrieve an already-submitted review.
     */
    async inspectServiceReviewStatus(
        customerId: string,
        serviceType: ReviewServiceType,
        serviceId: string,
        now: Date = new Date()
    ): Promise<ServiceReviewEligibilityInspection> {
        const service = await this.verifyServiceOwnershipAndCompletion(
            customerId,
            serviceType,
            serviceId
        );

        const existingReview =
            await this.mechanicReviewRepository.findByServiceReference(
                service.serviceType,
                service.serviceId
            );

        if (!existingReview) {
            return {
                eligibleForNewReview: true,
                canEditExistingReview: false,
                service,
                existingReview: null,
            };
        }

        const editCheck = existingReview.canCustomerEdit(
            service.customerId,
            now
        );

        return {
            eligibleForNewReview: false,
            reasonCode: "DUPLICATE_SERVICE_REVIEW",
            reasonMessage: "A review has already been submitted for this service",
            canEditExistingReview: editCheck.allowed,
            ...(editCheck.reasonCode !== undefined
                ? { editReasonCode: editCheck.reasonCode }
                : {}),
            ...(editCheck.reasonMessage !== undefined
                ? { editReasonMessage: editCheck.reasonMessage }
                : {}),
            ...(editCheck.editDeadline !== undefined
                ? { editDeadline: editCheck.editDeadline }
                : {}),
            service,
            existingReview,
        };
    }

    /**
     * Validates ownership, completion, self-review protection, and uniqueness
     * prior to creating a new service review.
     */
    async assertEligibleForNewReview(
        customerId: string,
        serviceType: ReviewServiceType,
        serviceId: string,
        transaction?: ITransactionContext
    ): Promise<VerifiedReviewableService> {
        const service = await this.verifyServiceOwnershipAndCompletion(
            customerId,
            serviceType,
            serviceId,
            transaction
        );

        const existingReview =
            await this.mechanicReviewRepository.findByServiceReference(
                service.serviceType,
                service.serviceId,
                transaction
            );

        if (existingReview) {
            throw new ResourceConflictError(
                "A review has already been submitted for this service",
                "DUPLICATE_SERVICE_REVIEW"
            );
        }

        return service;
    }

    /**
     * Evaluates customer review eligibility for GET /eligibility:
     * - Rejects missing resources (404) and non-owners (403).
     * - Returns a structured ineligible status for owned incomplete/self services.
     * - Returns the customer's existing review & edit deadline without throwing on duplicate.
     */
    async inspectServiceEligibilityForCustomer(
        customerId: string,
        serviceType: ReviewServiceType,
        serviceId: string,
        now: Date = new Date()
    ): Promise<CustomerServiceEligibilityState> {
        const normalizedCustomerId = customerId.trim();
        if (!normalizedCustomerId) {
            throw new ForbiddenError(
                "Authenticated customer ID is required",
                "CUSTOMER_AUTH_REQUIRED"
            );
        }

        const validatedServiceType =
            ReviewValidator.validateServiceType(serviceType);
        const validatedServiceId = ReviewValidator.validateObjectId(
            serviceId,
            "serviceId"
        );

        let mechanicId: string | undefined;
        let completedAt: Date | undefined;
        let ineligibilityReason: { code: string; message: string } | undefined;

        if (validatedServiceType === "scheduled") {
            const booking =
                await this.bookingRepository.findById(validatedServiceId);
            if (!booking) {
                throw new NotfoundError(
                    "Scheduled booking not found",
                    "BOOKING_NOT_FOUND"
                );
            }
            if (booking.bookingType !== "scheduled") {
                throw new BadRequest(
                    "Only scheduled bookings can be reviewed as scheduled services",
                    "INVALID_REVIEW_SERVICE_TYPE"
                );
            }
            if (booking.userId !== normalizedCustomerId) {
                throw new ForbiddenError(
                    "You can only check review eligibility for your own services",
                    "SERVICE_OWNERSHIP_FORBIDDEN"
                );
            }

            mechanicId =
                typeof booking.mechanicId === "string" &&
                booking.mechanicId.trim().length > 0
                    ? booking.mechanicId.trim()
                    : undefined;
            completedAt = booking.completedAt;

            if (!mechanicId) {
                ineligibilityReason = {
                    code: "MISSING_ASSIGNED_MECHANIC",
                    message: "Assigned mechanic is missing for this booking",
                };
            } else if (normalizedCustomerId === mechanicId) {
                ineligibilityReason = {
                    code: "MECHANIC_SELF_REVIEW_FORBIDDEN",
                    message: "Mechanics cannot review their own services",
                };
            } else if (booking.status !== "completed" || !booking.completedAt) {
                ineligibilityReason = {
                    code: "SERVICE_NOT_COMPLETED",
                    message: "Only completed scheduled bookings can be reviewed",
                };
            }
        } else {
            const request =
                await this.emergencyRequestRepository.findById(
                    validatedServiceId
                );
            if (!request) {
                throw new NotfoundError(
                    "Emergency request not found",
                    "EMERGENCY_REQUEST_NOT_FOUND"
                );
            }
            if (request.userId !== normalizedCustomerId) {
                throw new ForbiddenError(
                    "You can only check review eligibility for your own services",
                    "SERVICE_OWNERSHIP_FORBIDDEN"
                );
            }

            mechanicId =
                typeof request.assignedMechanicId === "string" &&
                request.assignedMechanicId.trim().length > 0
                    ? request.assignedMechanicId.trim()
                    : undefined;
            completedAt = request.completedAt;

            if (!mechanicId) {
                ineligibilityReason = {
                    code: "MISSING_ASSIGNED_MECHANIC",
                    message:
                        "No assigned mechanic is associated with this emergency request",
                };
            } else if (normalizedCustomerId === mechanicId) {
                ineligibilityReason = {
                    code: "MECHANIC_SELF_REVIEW_FORBIDDEN",
                    message: "Mechanics cannot review their own services",
                };
            } else if (request.status !== "completed" || !request.completedAt) {
                ineligibilityReason = {
                    code: "SERVICE_NOT_COMPLETED",
                    message: "Only completed emergency services can be reviewed",
                };
            } else {
                const repair =
                    await this.emergencyRepairRepository.findByEmergencyRequestId(
                        validatedServiceId
                    );
                if (!repair || repair.status !== "completed") {
                    ineligibilityReason = {
                        code: "EMERGENCY_REPAIR_NOT_COMPLETED",
                        message:
                            "Emergency repair must be completed before reviewing this service",
                    };
                }
            }
        }

        if (ineligibilityReason) {
            return {
                serviceType: validatedServiceType,
                serviceId: validatedServiceId,
                customerId: normalizedCustomerId,
                ...(mechanicId !== undefined ? { mechanicId } : {}),
                ...(completedAt !== undefined ? { completedAt } : {}),
                eligibleForNewReview: false,
                reasonCode: ineligibilityReason.code,
                reasonMessage: ineligibilityReason.message,
                canEditExistingReview: false,
                existingReview: null,
            };
        }

        const existingReview =
            await this.mechanicReviewRepository.findByServiceReference(
                validatedServiceType,
                validatedServiceId
            );

        if (!existingReview) {
            return {
                serviceType: validatedServiceType,
                serviceId: validatedServiceId,
                customerId: normalizedCustomerId,
                ...(mechanicId !== undefined ? { mechanicId } : {}),
                ...(completedAt !== undefined ? { completedAt } : {}),
                eligibleForNewReview: true,
                canEditExistingReview: false,
                existingReview: null,
            };
        }

        const editCheck = existingReview.canCustomerEdit(
            normalizedCustomerId,
            now
        );

        return {
            serviceType: validatedServiceType,
            serviceId: validatedServiceId,
            customerId: normalizedCustomerId,
            ...(mechanicId !== undefined ? { mechanicId } : {}),
            ...(completedAt !== undefined ? { completedAt } : {}),
            eligibleForNewReview: false,
            reasonCode: "DUPLICATE_SERVICE_REVIEW",
            reasonMessage:
                "A review has already been submitted for this service",
            canEditExistingReview: editCheck.allowed,
            ...(editCheck.editDeadline !== undefined
                ? { editDeadline: editCheck.editDeadline }
                : {}),
            existingReview,
        };
    }

    private async verifyScheduledBooking(
        customerId: string,
        bookingId: string,
        transaction?: ITransactionContext
    ): Promise<VerifiedReviewableService> {
        const booking = await this.bookingRepository.findById(
            bookingId,
            transaction
        );

        if (!booking) {
            throw new NotfoundError(
                "Scheduled booking not found",
                "BOOKING_NOT_FOUND"
            );
        }

        if (booking.bookingType !== "scheduled") {
            throw new BadRequest(
                "Only scheduled bookings can be reviewed as scheduled services",
                "INVALID_REVIEW_SERVICE_TYPE"
            );
        }

        if (booking.userId !== customerId) {
            throw new ForbiddenError(
                "You can only review services that belong to your account",
                "SERVICE_OWNERSHIP_FORBIDDEN"
            );
        }

        const mechanicId =
            typeof booking.mechanicId === "string"
                ? booking.mechanicId.trim()
                : "";
        if (!mechanicId) {
            throw new BadRequest(
                "Assigned mechanic is missing for this booking",
                "MISSING_ASSIGNED_MECHANIC"
            );
        }

        if (customerId === mechanicId) {
            throw new ForbiddenError(
                "Mechanics cannot review their own services",
                "MECHANIC_SELF_REVIEW_FORBIDDEN"
            );
        }

        if (booking.status !== "completed" || !booking.completedAt) {
            throw new BadRequest(
                "Only completed scheduled bookings can be reviewed",
                "SERVICE_NOT_COMPLETED"
            );
        }

        return {
            serviceType: "scheduled",
            serviceId: booking.id ?? bookingId,
            customerId,
            mechanicId,
            completedAt: booking.completedAt,
        };
    }

    private async verifyEmergencyService(
        customerId: string,
        requestId: string,
        transaction?: ITransactionContext
    ): Promise<VerifiedReviewableService> {
        const request = await this.emergencyRequestRepository.findById(requestId);

        if (!request) {
            throw new NotfoundError(
                "Emergency request not found",
                "EMERGENCY_REQUEST_NOT_FOUND"
            );
        }

        if (request.userId !== customerId) {
            throw new ForbiddenError(
                "You can only review services that belong to your account",
                "SERVICE_OWNERSHIP_FORBIDDEN"
            );
        }

        const assignedMechanicId =
            typeof request.assignedMechanicId === "string"
                ? request.assignedMechanicId.trim()
                : "";
        if (!assignedMechanicId) {
            throw new BadRequest(
                "No assigned mechanic is associated with this emergency request",
                "MISSING_ASSIGNED_MECHANIC"
            );
        }

        if (customerId === assignedMechanicId) {
            throw new ForbiddenError(
                "Mechanics cannot review their own services",
                "MECHANIC_SELF_REVIEW_FORBIDDEN"
            );
        }

        if (request.status !== "completed" || !request.completedAt) {
            throw new BadRequest(
                "Only completed emergency services can be reviewed",
                "SERVICE_NOT_COMPLETED"
            );
        }

        const repair =
            await this.emergencyRepairRepository.findByEmergencyRequestId(
                requestId,
                transaction
            );

        if (!repair || repair.status !== "completed") {
            throw new BadRequest(
                "Emergency repair must be completed before reviewing this service",
                "EMERGENCY_REPAIR_NOT_COMPLETED"
            );
        }

        return {
            serviceType: "emergency",
            serviceId: request.id ?? requestId,
            customerId,
            mechanicId: assignedMechanicId,
            completedAt: request.completedAt,
        };
    }
}

