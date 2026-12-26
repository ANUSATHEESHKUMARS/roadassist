import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type {
    IEditServiceReviewUseCase,
    IGetPublicMechanicReviewsUseCase,
    IGetServiceReviewEligibilityUseCase,
    ISubmitServiceReviewUseCase,
} from "../../../application/interfaces/review/ICustomerReviewUseCases.ts";
import { ReviewValidator } from "../../../application/validators/ReviewValidator.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";
import type { CommonResponse } from "../../../shared/types/CommonResponse.ts";

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

function firstQueryParam(value: unknown): unknown {
    return Array.isArray(value) ? value[0] : value;
}

export class CustomerReviewController {
    constructor(
        private readonly submitServiceReviewUseCase: ISubmitServiceReviewUseCase,
        private readonly getServiceReviewEligibilityUseCase: IGetServiceReviewEligibilityUseCase,
        private readonly editServiceReviewUseCase: IEditServiceReviewUseCase,
        private readonly getPublicMechanicReviewsUseCase: IGetPublicMechanicReviewsUseCase
    ) {}

    private requireUserId(req: Request): string {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }
        return userId;
    }

    getServiceEligibility = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const customerId = this.requireUserId(req);
        const serviceType = ReviewValidator.validateServiceType(
            req.params.serviceType
        );
        const serviceId = ReviewValidator.validateObjectId(
            req.params.serviceId,
            "serviceId"
        );

        const data = await this.getServiceReviewEligibilityUseCase.execute(
            customerId,
            serviceType,
            serviceId
        );

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Service review eligibility retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    submitReview = async (req: Request, res: Response): Promise<void> => {
        const customerId = this.requireUserId(req);

        if (
            typeof req.body !== "object" ||
            req.body === null ||
            Array.isArray(req.body)
        ) {
            throw new BadRequest(
                "Review request body must be a JSON object",
                "INVALID_REVIEW_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const dto = ReviewValidator.validateSubmitReviewBody({
            serviceType: body.serviceType,
            serviceId: body.serviceId,
            rating: body.rating,
            comment: body.comment,
            feedbackTags: body.feedbackTags,
        });

        const data = await this.submitServiceReviewUseCase.execute(
            customerId,
            dto
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Service review submitted successfully",
            data,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    editReview = async (req: Request, res: Response): Promise<void> => {
        const customerId = this.requireUserId(req);
        const reviewId = ReviewValidator.validateObjectId(
            req.params.reviewId,
            "reviewId"
        );

        if (
            typeof req.body !== "object" ||
            req.body === null ||
            Array.isArray(req.body)
        ) {
            throw new BadRequest(
                "Edit review body must be a JSON object",
                "INVALID_REVIEW_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const candidatePayload: Record<string, unknown> = {};
        if (Object.prototype.hasOwnProperty.call(body, "rating")) {
            candidatePayload.rating = body.rating;
        }
        if (Object.prototype.hasOwnProperty.call(body, "comment")) {
            candidatePayload.comment = body.comment;
        }
        if (Object.prototype.hasOwnProperty.call(body, "feedbackTags")) {
            candidatePayload.feedbackTags = body.feedbackTags;
        }

        const dto = ReviewValidator.validateEditReviewBody(candidatePayload);

        const data = await this.editServiceReviewUseCase.execute(
            customerId,
            reviewId,
            dto
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review updated successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getPublishedMechanicReviews = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        this.requireUserId(req);

        const mechanicId = ReviewValidator.validateObjectId(
            req.params.mechanicId,
            "mechanicId"
        );
        const { page, limit } = ReviewValidator.validatePagination(
            firstQueryParam(req.query.page),
            firstQueryParam(req.query.limit)
        );
        const rating = ReviewValidator.validateOptionalRatingFilter(
            firstQueryParam(req.query.rating)
        );
        const serviceType = ReviewValidator.validateOptionalServiceTypeFilter(
            firstQueryParam(req.query.serviceType)
        );
        const sortBy = ReviewValidator.validatePublicReviewSort(
            firstQueryParam(req.query.sortBy)
        );

        const data = await this.getPublicMechanicReviewsUseCase.execute({
            mechanicId,
            page,
            limit,
            rating,
            serviceType,
            sortBy,
        });

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic reviews retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

