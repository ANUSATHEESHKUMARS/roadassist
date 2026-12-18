import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { ReviewServiceType } from "../../../domain/User/Types/ReviewTypes.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { ServiceReviewEligibilityDto } from "../../dtos/review/ReviewDtos.js";
import type { IGetServiceReviewEligibilityUseCase } from "../../interfaces/review/ICustomerReviewUseCases.js";
import { MechanicReviewMapper } from "../../mappers/MechanicReviewMapper.js";
import type { ReviewEligibilityService } from "../../services/ReviewEligibilityService.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

export class GetServiceReviewEligibilityUseCase
    implements IGetServiceReviewEligibilityUseCase
{
    constructor(
        private readonly reviewEligibilityService: ReviewEligibilityService,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository
    ) {}

    async execute(
        customerId: string,
        serviceType: ReviewServiceType | string,
        serviceId: string
    ): Promise<ServiceReviewEligibilityDto> {
        const normalizedCustomerId = customerId.trim();
        if (!normalizedCustomerId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedServiceType =
            ReviewValidator.validateServiceType(serviceType);
        const validatedServiceId = ReviewValidator.validateObjectId(
            serviceId,
            "serviceId"
        );

        const inspection =
            await this.reviewEligibilityService.inspectServiceEligibilityForCustomer(
                normalizedCustomerId,
                validatedServiceType,
                validatedServiceId
            );

        let mechanicSummary:
            | ServiceReviewEligibilityDto["mechanic"]
            | undefined;
        if (inspection.mechanicId) {
            const [mechanicUser, mechanicApp] = await Promise.all([
                this.userRepository.findById(inspection.mechanicId),
                this.mechanicApplicationRepository.findByUserId(
                    inspection.mechanicId
                ),
            ]);

            if (mechanicUser) {
                mechanicSummary = {
                    mechanicId: inspection.mechanicId,
                    fullName: mechanicUser.fullName,
                    ...(mechanicApp?.workshopName !== undefined
                        ? { workshopName: mechanicApp.workshopName }
                        : {}),
                    ...(mechanicApp?.serviceModel !== undefined
                        ? { serviceModel: mechanicApp.serviceModel }
                        : {}),
                };
            }
        }

        const existingReviewDto = inspection.existingReview
            ? MechanicReviewMapper.toMechanicReviewDto(
                  inspection.existingReview,
                  normalizedCustomerId
              )
            : undefined;

        return {
            eligible: inspection.eligibleForNewReview,
            ...(inspection.reasonMessage !== undefined
                ? { reason: inspection.reasonMessage }
                : {}),
            ...(inspection.reasonCode !== undefined
                ? { reasonCode: inspection.reasonCode }
                : {}),
            hasReview: Boolean(existingReviewDto),
            ...(existingReviewDto !== undefined
                ? { existingReview: existingReviewDto }
                : {}),
            canEdit: inspection.canEditExistingReview,
            ...(inspection.editDeadline !== undefined
                ? { editExpiresAt: inspection.editDeadline }
                : {}),
            serviceType: inspection.serviceType,
            serviceId: inspection.serviceId,
            ...(inspection.completedAt !== undefined
                ? { completedAt: inspection.completedAt }
                : {}),
            ...(mechanicSummary !== undefined
                ? { mechanic: mechanicSummary }
                : {}),
        };
    }
}

