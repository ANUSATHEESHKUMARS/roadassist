import type { ReviewServiceType } from "../../../domain/User/Types/ReviewTypes.js";
import type {
    EditServiceReviewDto,
    PublishedMechanicReviewsQueryDto,
    PublishedMechanicReviewsResponseDto,
    ReviewMutationResponseDto,
    ServiceReviewEligibilityDto,
    SubmitServiceReviewDto,
} from "../../dtos/review/ReviewDtos.js";

export interface ISubmitServiceReviewUseCase {
    execute(
        customerId: string,
        dto: SubmitServiceReviewDto
    ): Promise<ReviewMutationResponseDto>;
}

export interface IGetServiceReviewEligibilityUseCase {
    execute(
        customerId: string,
        serviceType: ReviewServiceType | string,
        serviceId: string
    ): Promise<ServiceReviewEligibilityDto>;
}

export interface IEditServiceReviewUseCase {
    execute(
        customerId: string,
        reviewId: string,
        dto: EditServiceReviewDto
    ): Promise<ReviewMutationResponseDto>;
}

export interface IGetPublicMechanicReviewsUseCase {
    execute(
        query: PublishedMechanicReviewsQueryDto
    ): Promise<PublishedMechanicReviewsResponseDto>;
}

