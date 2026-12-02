import type { Request, Response } from "express";
import type {
    AdminEmergencyLiveLocationDto,
    AdminEmergencyServiceReportDto,
    AdminJobDetailsDto,
    AdminJobOverviewStatsDto,
    AdminJobQueryDto,
    PaginatedAdminJobsDto,
} from "../../../application/dtos/admin/AdminJobDtos.js";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    IGetAdminEmergencyLiveLocationUseCase,
    IGetAdminEmergencyServiceReportUseCase,
    IGetAdminJobDetailsUseCase,
    IGetAdminJobOverviewStatsUseCase,
    IGetAdminJobsUseCase,
} from "../../../application/interfaces/admin/IAdminJobMonitoringUseCases.js";
import { AdminJobQueryValidator } from "../../../application/validators/AdminJobQueryValidator.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

function extractQueryRecord(query: Request["query"]): AdminJobQueryDto {
    const raw: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(query)) {
        raw[key] = Array.isArray(value) ? value[0] : value;
    }
    return AdminJobQueryValidator.parseRawQuery(raw);
}

export class AdminJobController {
    constructor(
        private readonly getAdminJobOverviewStatsUseCase: IGetAdminJobOverviewStatsUseCase,
        private readonly getAdminJobsUseCase: IGetAdminJobsUseCase,
        private readonly getAdminJobDetailsUseCase: IGetAdminJobDetailsUseCase,
        private readonly getAdminEmergencyServiceReportUseCase: IGetAdminEmergencyServiceReportUseCase,
        private readonly getAdminEmergencyLiveLocationUseCase: IGetAdminEmergencyLiveLocationUseCase
    ) {}

    private requireUserId(req: Request): string {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }
        return userId;
    }

    getStats = async (req: Request, res: Response): Promise<void> => {
        const adminUserId = this.requireUserId(req);
        const data = await this.getAdminJobOverviewStatsUseCase.execute(
            adminUserId
        );
        const response: CommonResponse<AdminJobOverviewStatsDto> = {
            success: true,
            message: "Admin job statistics retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    listJobs = async (req: Request, res: Response): Promise<void> => {
        const adminUserId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data = await this.getAdminJobsUseCase.execute(adminUserId, query);
        const response: CommonResponse<PaginatedAdminJobsDto> = {
            success: true,
            message: "Admin job list retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getJobDetails = async (req: Request, res: Response): Promise<void> => {
        const adminUserId = this.requireUserId(req);
        const jobType = req.params.jobType as "emergency" | "scheduled";
        const jobId = String(req.params.jobId ?? "");
        const data = await this.getAdminJobDetailsUseCase.execute(
            adminUserId,
            jobType,
            jobId
        );
        const response: CommonResponse<AdminJobDetailsDto> = {
            success: true,
            message: "Admin job details retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getEmergencyServiceReport = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminUserId = this.requireUserId(req);
        const requestId = String(req.params.requestId ?? "");
        const data = await this.getAdminEmergencyServiceReportUseCase.execute(
            adminUserId,
            requestId
        );
        const response: CommonResponse<AdminEmergencyServiceReportDto> = {
            success: true,
            message: "Emergency service report retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getEmergencyLiveLocation = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminUserId = this.requireUserId(req);
        const requestId = String(req.params.requestId ?? "");
        const data = await this.getAdminEmergencyLiveLocationUseCase.execute(
            adminUserId,
            requestId
        );
        const response: CommonResponse<AdminEmergencyLiveLocationDto> = {
            success: true,
            message: "Emergency live location retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

