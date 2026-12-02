import type {
    AdminEmergencyLiveLocationDto,
    AdminEmergencyServiceReportDto,
    AdminJobDetailsDto,
    AdminJobOverviewStatsDto,
    AdminJobQueryDto,
    PaginatedAdminJobsDto,
} from "../../dtos/admin/AdminJobDtos.js";

export interface IGetAdminJobOverviewStatsUseCase {
    execute(adminUserId: string): Promise<AdminJobOverviewStatsDto>;
}

export interface IGetAdminJobsUseCase {
    execute(
        adminUserId: string,
        query?: AdminJobQueryDto
    ): Promise<PaginatedAdminJobsDto>;
}

export interface IGetAdminJobDetailsUseCase {
    execute(
        adminUserId: string,
        jobType: "emergency" | "scheduled",
        jobId: string
    ): Promise<AdminJobDetailsDto>;
}

export interface IGetAdminEmergencyServiceReportUseCase {
    execute(
        adminUserId: string,
        requestId: string
    ): Promise<AdminEmergencyServiceReportDto>;
}

export interface IGetAdminEmergencyLiveLocationUseCase {
    execute(
        adminUserId: string,
        requestId: string
    ): Promise<AdminEmergencyLiveLocationDto>;
}

