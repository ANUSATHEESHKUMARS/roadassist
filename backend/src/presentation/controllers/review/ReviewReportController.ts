import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type {
    IGetMyReviewReportsUseCase,
    ISubmitReviewReportUseCase,
} from "../../../application/interfaces/review/IMechanicAndAdminReviewUseCases.ts";
import { ReviewValidator } from "../../../application/validators/ReviewValidator.ts";
import { isReviewReportReporterRole } from "../../../domain/User/Types/ReviewTypes.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.ts";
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

export class ReviewReportController {
    constructor(
        private readonly submitReviewReportUseCase: ISubmitReviewReportUseCase,
        private readonly getMyReviewReportsUseCase: IGetMyReviewReportsUseCase
    ) {}

    submitReport = async (req: Request, res: Response): Promise<void> => {
        const reporterId = req.user?.userId;
        const activeRole = req.user?.activeRole;
        if (!reporterId || !activeRole) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!isReviewReportReporterRole(activeRole)) {
            throw new ForbiddenError(
                "You do not have permission to report reviews",
                "FORBIDDEN"
            );
        }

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
                "Review report payload must be a JSON object",
                "INVALID_REPORT_PAYLOAD"
            );
        }

        const body = req.body as Record<string, unknown>;
        const reason = ReviewValidator.validateReportReason(body.reason);
        const details = ReviewValidator.validateReportSubmissionDetails(
            reason,
            body.details
        );

        const data = await this.submitReviewReportUseCase.execute(
            reporterId,
            activeRole,
            {
                reviewId,
                reason,
                ...(details !== undefined ? { details } : {}),
            }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Review report submitted successfully",
            data,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    getMyReports = async (req: Request, res: Response): Promise<void> => {
        const reporterId = req.user?.userId;
        if (!reporterId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const { page, limit } = ReviewValidator.validatePagination(
            firstQueryParam(req.query.page),
            firstQueryParam(req.query.limit)
        );
        const status = ReviewValidator.validateOptionalReportStatusFilter(
            firstQueryParam(req.query.status)
        );

        const data = await this.getMyReviewReportsUseCase.execute(reporterId, {
            page,
            limit,
            status,
        });

        applyNoStoreHeaders(res);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Submitted review reports retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

