import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type {
    IDismissReviewReportUseCase,
    IGetAdminReviewDetailsUseCase,
    IGetAdminReviewReportsUseCase,
    IGetAdminReviewStatisticsUseCase,
    IGetAdminReviewsUseCase,
    IGetReviewModerationHistoryUseCase,
    IHideMechanicReviewUseCase,
    IResolveReviewReportUseCase,
    IRestoreMechanicReviewUseCase,
} from "../../../application/interfaces/review/IMechanicAndAdminReviewUseCases.ts";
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

export class AdminReviewController {
    constructor(
        private readonly getAdminReviewStatisticsUseCase: IGetAdminReviewStatisticsUseCase,
        private readonly getAdminReviewsUseCase: IGetAdminReviewsUseCase,
        private readonly getAdminReviewDetailsUseCase: IGetAdminReviewDetailsUseCase,
        private readonly getAdminReviewReportsUseCase: IGetAdminReviewReportsUseCase,
        private readonly dismissReviewReportUseCase: IDismissReviewReportUseCase,
        private readonly resolveReviewReportUseCase: IResolveReviewReportUseCase,
        private readonly hideMechanicReviewUseCase: IHideMechanicReviewUseCase,
        private readonly restoreMechanicReviewUseCase: IRestoreMechanicReviewUseCase,
        private readonly getReviewModerationHistoryUseCase: IGetReviewModerationHistoryUseCase
    ) {}

    private requireAdminId(req: Request): string {
        const adminId = req.user?.userId;
        if (!adminId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }
        return adminId;
    }

    getStatistics = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
        const data = await this.getAdminReviewStatisticsUseCase.execute(adminId);

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin review statistics retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    listReviews = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);

        const rawMechanicId = firstQueryParam(req.query.mechanicId);
        const rawCustomerId = firstQueryParam(req.query.customerId);
        const rawServiceType = firstQueryParam(req.query.serviceType);
        const rawFromDate = firstQueryParam(req.query.fromDate);
        const rawToDate = firstQueryParam(req.query.toDate);

        const { page, limit } = ReviewValidator.validatePagination(
            firstQueryParam(req.query.page),
            firstQueryParam(req.query.limit)
        );
        const mechanicId =
            rawMechanicId !== undefined && rawMechanicId !== ""
                ? ReviewValidator.validateObjectId(rawMechanicId, "mechanicId")
                : undefined;
        const customerId =
            rawCustomerId !== undefined && rawCustomerId !== ""
                ? ReviewValidator.validateObjectId(rawCustomerId, "customerId")
                : undefined;
        const rating = ReviewValidator.validateOptionalRatingFilter(
            firstQueryParam(req.query.rating)
        );
        const serviceType =
            rawServiceType === "all"
                ? "all"
                : ReviewValidator.validateOptionalServiceTypeFilter(
                      rawServiceType
                  );
        const status = ReviewValidator.validateOptionalReviewStatusFilter(
            firstQueryParam(req.query.status)
        );
        const hasOpenReports = ReviewValidator.validateOptionalBooleanFlag(
            firstQueryParam(req.query.hasOpenReports),
            "hasOpenReports"
        );
        const search = ReviewValidator.validateOptionalSearchTerm(
            firstQueryParam(req.query.search)
        );
        const sortBy = ReviewValidator.validateAdminReviewSort(
            firstQueryParam(req.query.sortBy)
        );

        // Validate date keys up front while passing original YYYY-MM-DD strings
        ReviewValidator.validateOptionalIndiaDateRange(rawFromDate, rawToDate);

        const data = await this.getAdminReviewsUseCase.execute(adminId, {
            page,
            limit,
            mechanicId,
            customerId,
            rating,
            serviceType,
            status,
            hasOpenReports,
            fromDate:
                typeof rawFromDate === "string" && rawFromDate.trim() !== ""
                    ? rawFromDate.trim()
                    : undefined,
            toDate:
                typeof rawToDate === "string" && rawToDate.trim() !== ""
                    ? rawToDate.trim()
                    : undefined,
            search,
            sortBy,
        });

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin reviews retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getReviewDetails = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
        const reviewId = ReviewValidator.validateObjectId(
            req.params.reviewId,
            "reviewId"
        );

        const data = await this.getAdminReviewDetailsUseCase.execute(
            adminId,
            reviewId
        );

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin review details retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    listReports = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);

        const rawMechanicId = firstQueryParam(req.query.mechanicId);
        const rawReviewId = firstQueryParam(req.query.reviewId);
        const rawFromDate = firstQueryParam(req.query.fromDate);
        const rawToDate = firstQueryParam(req.query.toDate);

        const { page, limit } = ReviewValidator.validatePagination(
            firstQueryParam(req.query.page),
            firstQueryParam(req.query.limit)
        );
        const status = ReviewValidator.validateOptionalReportStatusFilter(
            firstQueryParam(req.query.status)
        );
        const reason = ReviewValidator.validateOptionalReportReasonFilter(
            firstQueryParam(req.query.reason)
        );
        const reporterRole = ReviewValidator.validateOptionalReporterRoleFilter(
            firstQueryParam(req.query.reporterRole)
        );
        const mechanicId =
            rawMechanicId !== undefined && rawMechanicId !== ""
                ? ReviewValidator.validateObjectId(rawMechanicId, "mechanicId")
                : undefined;
        const reviewId =
            rawReviewId !== undefined && rawReviewId !== ""
                ? ReviewValidator.validateObjectId(rawReviewId, "reviewId")
                : undefined;

        ReviewValidator.validateOptionalIndiaDateRange(rawFromDate, rawToDate);

        const data = await this.getAdminReviewReportsUseCase.execute(adminId, {
            page,
            limit,
            status,
            reason,
            reporterRole,
            mechanicId,
            reviewId,
            fromDate:
                typeof rawFromDate === "string" && rawFromDate.trim() !== ""
                    ? rawFromDate.trim()
                    : undefined,
            toDate:
                typeof rawToDate === "string" && rawToDate.trim() !== ""
                    ? rawToDate.trim()
                    : undefined,
        });

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin review reports retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    dismissReport = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
        const reportId = ReviewValidator.validateObjectId(
            req.params.reportId,
            "reportId"
        );

        if (
            typeof req.body !== "object" ||
            req.body === null ||
            Array.isArray(req.body)
        ) {
            throw new BadRequest(
                "Dismiss payload must be a JSON object",
                "INVALID_MODERATION_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const reason = ReviewValidator.validateRequiredModerationReason(
            body.reason
        );

        const data = await this.dismissReviewReportUseCase.execute(
            adminId,
            reportId,
            { reason }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review report dismissed successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    resolveReport = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
        const reportId = ReviewValidator.validateObjectId(
            req.params.reportId,
            "reportId"
        );

        if (
            typeof req.body !== "object" ||
            req.body === null ||
            Array.isArray(req.body)
        ) {
            throw new BadRequest(
                "Resolution payload must be a JSON object",
                "INVALID_MODERATION_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const reason = ReviewValidator.validateRequiredModerationReason(
            body.reason
        );

        const data = await this.resolveReviewReportUseCase.execute(
            adminId,
            reportId,
            { reason }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review report resolved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    hideReview = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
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
                "Moderation payload must be a JSON object",
                "INVALID_MODERATION_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const reason = ReviewValidator.validateRequiredModerationReason(
            body.reason
        );
        const associatedReportId =
            body.associatedReportId !== undefined &&
            body.associatedReportId !== null &&
            body.associatedReportId !== ""
                ? ReviewValidator.validateObjectId(
                      body.associatedReportId,
                      "associatedReportId"
                  )
                : undefined;

        const data = await this.hideMechanicReviewUseCase.execute(
            adminId,
            reviewId,
            {
                reason,
                ...(associatedReportId !== undefined
                    ? { associatedReportId }
                    : {}),
            }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review hidden successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    restoreReview = async (req: Request, res: Response): Promise<void> => {
        const adminId = this.requireAdminId(req);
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
                "Moderation payload must be a JSON object",
                "INVALID_MODERATION_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const reason = ReviewValidator.validateRequiredModerationReason(
            body.reason
        );

        const data = await this.restoreMechanicReviewUseCase.execute(
            adminId,
            reviewId,
            { reason }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review restored successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getModerationHistory = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = this.requireAdminId(req);
        const reviewId = ReviewValidator.validateObjectId(
            req.params.reviewId,
            "reviewId"
        );
        const { page, limit } = ReviewValidator.validatePagination(
            firstQueryParam(req.query.page),
            firstQueryParam(req.query.limit)
        );

        const data = await this.getReviewModerationHistoryUseCase.execute(
            adminId,
            reviewId,
            { page, limit }
        );

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review moderation history retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

