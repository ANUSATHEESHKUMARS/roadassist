import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type {
    IApproveAdminApplicationUseCase,
    IGetSuperAdminApplicationDetailsUseCase,
    IGetSuperAdminApplicationDocumentAccessUseCase,
    IGetSuperAdminApplicationHistoryUseCase,
    IGetSuperAdminApplicationsUseCase,
    IGetSuperAdminApplicationStatsUseCase,
    IRejectAdminApplicationUseCase,
    IRescanAdminApplicationDocumentUseCase,
    IVerifyAdminApplicationIdentityUseCase,
} from "../../../application/interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";

function extractSingleRouteParam(
    value: unknown,
    fieldLabel: string,
    errorCode: string
): string {
    if (typeof value !== "string" || value.trim() === "") {
        throw new BadRequest(`Invalid ${fieldLabel}`, errorCode);
    }

    return value.trim();
}

function applyNoStoreCacheHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Content-Type-Options", "nosniff");
}

export class SuperAdminApplicationController {
    constructor(
        private readonly getApplicationsUseCase: IGetSuperAdminApplicationsUseCase,
        private readonly getApplicationStatsUseCase: IGetSuperAdminApplicationStatsUseCase,
        private readonly getApplicationDetailsUseCase: IGetSuperAdminApplicationDetailsUseCase,
        private readonly getApplicationHistoryUseCase: IGetSuperAdminApplicationHistoryUseCase,
        private readonly getDocumentAccessUseCase: IGetSuperAdminApplicationDocumentAccessUseCase,
        private readonly approveApplicationUseCase: IApproveAdminApplicationUseCase,
        private readonly rejectApplicationUseCase: IRejectAdminApplicationUseCase,
        private readonly verifyIdentityUseCase?: IVerifyAdminApplicationIdentityUseCase,
        private readonly rescanDocumentUseCase?: IRescanAdminApplicationDocumentUseCase
    ) {}

    getApplications = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const result = await this.getApplicationsUseCase.execute(
            req.user.userId,
            req.query
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin applications fetched successfully",
            data: result,
        });
    };

    getStats = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const stats = await this.getApplicationStatsUseCase.execute(
            req.user.userId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application statistics fetched successfully",
            data: stats,
        });
    };

    getApplicationDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const details = await this.getApplicationDetailsUseCase.execute(
            req.user.userId,
            applicationId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application details fetched successfully",
            data: details,
        });
    };

    getApplicationHistory = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const history = await this.getApplicationHistoryUseCase.execute(
            req.user.userId,
            applicationId,
            req.query?.page,
            req.query?.limit
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Applicant history fetched successfully",
            data: history,
        });
    };

    getDocumentAccess = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const access = await this.getDocumentAccessUseCase.execute(
            req.user.userId,
            applicationId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Identity document access resolved",
            data: access,
        });
    };

    approveApplication = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const result = await this.approveApplicationUseCase.execute(
            req.user.userId,
            applicationId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application approved successfully",
            data: result,
        });
    };

    rejectApplication = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const result = await this.rejectApplicationUseCase.execute(
            req.user.userId,
            applicationId,
            req.body
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application rejected successfully",
            data: result,
        });
    };

    verifyIdentityDocument = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.verifyIdentityUseCase) {
            throw new Error("Identity verification use case is not configured");
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const result = await this.verifyIdentityUseCase.execute(
            req.user.userId,
            applicationId,
            req.body
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Identity verification recorded successfully",
            data: result,
        });
    };

    rescanIdentityDocument = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.rescanDocumentUseCase) {
            throw new Error("Document rescan use case is not configured");
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const result = await this.rescanDocumentUseCase.execute(
            req.user.userId,
            applicationId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: result.message,
            data: result,
        });
    };
}

