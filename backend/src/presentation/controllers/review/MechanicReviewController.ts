import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    IGetMechanicOwnReviewsUseCase,
    IGetMechanicRatingDashboardUseCase,
} from "../../../application/interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { ReviewValidator } from "../../../application/validators/ReviewValidator.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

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

export class MechanicReviewController {
    constructor(
        private readonly getMechanicRatingDashboardUseCase: IGetMechanicRatingDashboardUseCase,
        private readonly getMechanicOwnReviewsUseCase: IGetMechanicOwnReviewsUseCase
    ) {}

    private requireMechanicId(req: Request): string {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }
        return userId;
    }

    getDashboard = async (req: Request, res: Response): Promise<void> => {
        const mechanicId = this.requireMechanicId(req);
        const data =
            await this.getMechanicRatingDashboardUseCase.execute(mechanicId);

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic rating dashboard retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getOwnReviews = async (req: Request, res: Response): Promise<void> => {
        const mechanicId = this.requireMechanicId(req);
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
        const writtenOnly = ReviewValidator.validateOptionalBooleanFlag(
            firstQueryParam(req.query.writtenOnly),
            "writtenOnly"
        );
        const sortBy = ReviewValidator.validatePublicReviewSort(
            firstQueryParam(req.query.sortBy)
        );

        const data = await this.getMechanicOwnReviewsUseCase.execute(
            mechanicId,
            {
                page,
                limit,
                rating,
                serviceType,
                writtenOnly,
                sortBy,
            }
        );

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic reviews retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

