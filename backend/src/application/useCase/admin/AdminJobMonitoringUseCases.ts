import type {
    AdminJobAttentionThresholds,
    IAdminJobMonitoringRepository,
} from "../../../domain/repositories/admin/IAdminJobMonitoringRepository.js";
import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicLocationStore } from "../../interfaces/mechanic/IMechanicLocationStore.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { User } from "../../../domain/User/entities/User.js";
import type { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import {
    getEmergencyUnassignedAttentionMinutes,
    getScheduledDelayedAttentionHours,
    MECHANIC_LIVE_LOCATION_TTL_SECONDS,
} from "../../constants/emergencyConfig.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    AdminEmergencyLiveLocationDto,
    AdminEmergencyServiceReportDto,
    AdminJobDetailsDto,
    AdminJobOverviewStatsDto,
    AdminJobQueryDto,
    PaginatedAdminJobsDto,
} from "../../dtos/admin/AdminJobDtos.js";
import type {
    IGetAdminEmergencyLiveLocationUseCase,
    IGetAdminEmergencyServiceReportUseCase,
    IGetAdminJobDetailsUseCase,
    IGetAdminJobOverviewStatsUseCase,
    IGetAdminJobsUseCase,
} from "../../interfaces/admin/IAdminJobMonitoringUseCases.js";
import { AdminJobMapper, formatEmergencyReference } from "../../mappers/AdminJobMapper.js";
import { buildEmergencyServiceReport } from "../../services/EmergencyServiceReportBuilder.js";
import { AdminJobQueryValidator } from "../../validators/AdminJobQueryValidator.js";

async function assertAuthorizedAdmin(
    userRepository: IUserRepository,
    adminUserId: string
): Promise<void> {
    const trimmed = typeof adminUserId === "string" ? adminUserId.trim() : "";
    if (!trimmed) {
        throw new UnauthorizedError("Authentication required");
    }

    const user = await userRepository.findById(trimmed);
    if (!user) {
        throw new UnauthorizedError("Admin account not found");
    }
    if (user.status !== "active") {
        throw new ForbiddenError("Account is inactive or blocked");
    }
    if (!user.roles.includes("admin") || user.activeRole !== "admin") {
        throw new ForbiddenError(
            "Active 'admin' role is required to access job monitoring"
        );
    }
}

function buildAttentionThresholds(
    now: Date = new Date()
): {
    thresholds: AdminJobAttentionThresholds;
    emergencyUnassignedMinutes: number;
    scheduledDelayedHours: number;
} {
    const emergencyUnassignedMinutes = getEmergencyUnassignedAttentionMinutes();
    const scheduledDelayedHours = getScheduledDelayedAttentionHours();

    return {
        thresholds: {
            now,
            emergencyUnassignedBefore: new Date(
                now.getTime() - emergencyUnassignedMinutes * 60 * 1000
            ),
            scheduledDelayedBefore: new Date(
                now.getTime() - scheduledDelayedHours * 60 * 60 * 1000
            ),
        },
        emergencyUnassignedMinutes,
        scheduledDelayedHours,
    };
}

export class GetAdminJobOverviewStatsUseCase
    implements IGetAdminJobOverviewStatsUseCase
{
    constructor(
        private readonly adminJobMonitoringRepository: IAdminJobMonitoringRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(adminUserId: string): Promise<AdminJobOverviewStatsDto> {
        await assertAuthorizedAdmin(this.userRepository, adminUserId);

        const {
            thresholds,
            emergencyUnassignedMinutes,
            scheduledDelayedHours,
        } = buildAttentionThresholds();

        const stats = await this.adminJobMonitoringRepository.getOverviewStats(
            thresholds
        );

        return {
            ...stats,
            thresholds: {
                emergencyUnassignedMinutes,
                scheduledDelayedHours,
            },
        };
    }
}

export class GetAdminJobsUseCase implements IGetAdminJobsUseCase {
    constructor(
        private readonly adminJobMonitoringRepository: IAdminJobMonitoringRepository,
        private readonly userRepository: IUserRepository,
        private readonly vehicleRepository: IVehicleRepository
    ) {}

    async execute(
        adminUserId: string,
        query: AdminJobQueryDto = {}
    ): Promise<PaginatedAdminJobsDto> {
        await assertAuthorizedAdmin(this.userRepository, adminUserId);

        const normalized = AdminJobQueryValidator.validateAndNormalize(query);
        const { thresholds } = buildAttentionThresholds();

        const { items, total } = await this.adminJobMonitoringRepository.findJobs({
            jobType: normalized.jobType,
            ...(normalized.emergencyStatuses !== undefined
                ? { emergencyStatuses: normalized.emergencyStatuses }
                : {}),
            ...(normalized.scheduledStatuses !== undefined
                ? { scheduledStatuses: normalized.scheduledStatuses }
                : {}),
            ...(normalized.paymentStatus !== undefined
                ? { paymentStatus: normalized.paymentStatus }
                : {}),
            ...(normalized.search !== undefined ? { search: normalized.search } : {}),
            ...(normalized.fromDate !== undefined
                ? { fromDate: normalized.fromDate }
                : {}),
            ...(normalized.toDate !== undefined ? { toDate: normalized.toDate } : {}),
            page: normalized.page,
            limit: normalized.limit,
            sort: normalized.sort,
        });

        const userIds = new Set<string>();
        const vehicleIds = new Set<string>();

        for (const row of items) {
            if (row.jobType === "emergency") {
                userIds.add(row.request.userId);
                vehicleIds.add(row.request.vehicleId);
                if (row.request.assignedMechanicId) {
                    userIds.add(row.request.assignedMechanicId);
                }
            } else {
                userIds.add(row.booking.userId);
                userIds.add(row.booking.mechanicId);
                vehicleIds.add(row.booking.vehicleId);
            }
        }

        const [usersList, vehiclesList] = await Promise.all([
            userIds.size > 0
                ? this.userRepository.findByIds(Array.from(userIds))
                : Promise.resolve([]),
            vehicleIds.size > 0
                ? this.vehicleRepository.findByIds(Array.from(vehicleIds))
                : Promise.resolve([]),
        ]);

        const usersMap = new Map<string, User>();
        for (const u of usersList) {
            if (u.userId) usersMap.set(u.userId, u);
        }

        const vehiclesMap = new Map<string, Vehicle>();
        for (const v of vehiclesList) {
            if (v.id) vehiclesMap.set(v.id, v);
        }

        const mappedItems = items.map((row) =>
            row.jobType === "emergency"
                ? AdminJobMapper.toEmergencySummaryDto(
                      row,
                      { users: usersMap, vehicles: vehiclesMap },
                      thresholds
                  )
                : AdminJobMapper.toScheduledSummaryDto(
                      row,
                      { users: usersMap, vehicles: vehiclesMap },
                      thresholds
                  )
        );

        return {
            items: mappedItems,
            total,
            page: normalized.page,
            limit: normalized.limit,
            totalPages: Math.max(1, Math.ceil(total / normalized.limit)),
        };
    }
}

export class GetAdminJobDetailsUseCase implements IGetAdminJobDetailsUseCase {
    constructor(
        private readonly adminJobMonitoringRepository: IAdminJobMonitoringRepository,
        private readonly userRepository: IUserRepository,
        private readonly vehicleRepository: IVehicleRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly fileStorageService?: IFileStorageService
    ) {}

    async execute(
        adminUserId: string,
        rawJobType: "emergency" | "scheduled",
        rawJobId: string
    ): Promise<AdminJobDetailsDto> {
        await assertAuthorizedAdmin(this.userRepository, adminUserId);

        const jobType = AdminJobQueryValidator.validateJobTypeParam(rawJobType);
        const jobId = AdminJobQueryValidator.validateObjectId(rawJobId, "job");
        const { thresholds } = buildAttentionThresholds();

        if (jobType === "emergency") {
            const record =
                await this.adminJobMonitoringRepository.findEmergencyJobById(
                    jobId
                );
            if (!record) {
                throw new NotfoundError("Emergency job not found");
            }

            const participantIds = [record.request.userId];
            if (record.request.assignedMechanicId) {
                participantIds.push(record.request.assignedMechanicId);
            }

            const [usersList, vehiclesList, mechanicApplications] =
                await Promise.all([
                    this.userRepository.findByIds(participantIds),
                    this.vehicleRepository.findByIds([record.request.vehicleId]),
                    record.request.assignedMechanicId
                        ? this.mechanicApplicationRepository.findByUserIds([
                              record.request.assignedMechanicId,
                          ])
                        : Promise.resolve([]),
                ]);

            const usersMap = new Map<string, User>();
            for (const user of usersList) {
                if (user.userId) usersMap.set(user.userId, user);
            }

            const rawImages = record.request.issueImages ?? [];
            const issueImages = await Promise.all(
                rawImages.map(async (img) => {
                    if (!this.fileStorageService || /^https?:\/\//i.test(img)) {
                        return img;
                    }
                    try {
                        return await this.fileStorageService.getUrl(img);
                    } catch {
                        return img;
                    }
                })
            );

            return AdminJobMapper.toEmergencyDetailsDto(
                record,
                {
                    customer: usersMap.get(record.request.userId) ?? null,
                    mechanic: record.request.assignedMechanicId
                        ? usersMap.get(record.request.assignedMechanicId) ?? null
                        : null,
                    mechanicApplication: mechanicApplications[0] ?? null,
                    vehicle: vehiclesList[0] ?? null,
                    issueImages,
                },
                thresholds
            );
        }

        const record =
            await this.adminJobMonitoringRepository.findScheduledBookingById(
                jobId
            );
        if (!record) {
            throw new NotfoundError("Scheduled booking not found");
        }

        const [usersList, vehiclesList, mechanicApplications] = await Promise.all([
            this.userRepository.findByIds([
                record.booking.userId,
                record.booking.mechanicId,
            ]),
            this.vehicleRepository.findByIds([record.booking.vehicleId]),
            this.mechanicApplicationRepository.findByUserIds([
                record.booking.mechanicId,
            ]),
        ]);

        const usersMap = new Map<string, User>();
        for (const user of usersList) {
            if (user.userId) usersMap.set(user.userId, user);
        }

        return AdminJobMapper.toScheduledDetailsDto(
            record,
            {
                customer: usersMap.get(record.booking.userId) ?? null,
                mechanic: usersMap.get(record.booking.mechanicId) ?? null,
                mechanicApplication: mechanicApplications[0] ?? null,
                vehicle: vehiclesList[0] ?? null,
            },
            thresholds
        );
    }
}

export class GetAdminEmergencyServiceReportUseCase
    implements IGetAdminEmergencyServiceReportUseCase
{
    constructor(
        private readonly adminJobMonitoringRepository: IAdminJobMonitoringRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly userRepository: IUserRepository,
        private readonly vehicleRepository: IVehicleRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly inspectionRepository: IEmergencyInspectionRepository,
        private readonly estimateRepository: IEmergencyEstimateRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly fileStorageService?: IFileStorageService
    ) {}

    async execute(
        adminUserId: string,
        rawRequestId: string
    ): Promise<AdminEmergencyServiceReportDto> {
        await assertAuthorizedAdmin(this.userRepository, adminUserId);
        const requestId = AdminJobQueryValidator.validateObjectId(
            rawRequestId,
            "emergency request"
        );

        const record =
            await this.adminJobMonitoringRepository.findEmergencyJobById(
                requestId
            );
        if (!record) {
            throw new NotfoundError("Emergency request not found");
        }

        if (record.serviceReport) {
            const obj = record.serviceReport.toObject();
            return {
                ...obj,
                ...(record.serviceReport.id
                    ? { serviceReportId: record.serviceReport.id }
                    : {}),
            };
        }

        if (
            record.request.status !== "completed" ||
            !record.request.assignedMechanicId
        ) {
            throw new ConflictError(
                "Service report is generated after repair completion",
                "SERVICE_REPORT_UNAVAILABLE"
            );
        }

        if (!record.repair || record.repair.status !== "completed") {
            throw new ConflictError(
                "Incomplete emergency workflow records for service report",
                "INCOMPLETE_SERVICE_REPORT"
            );
        }

        const built = await buildEmergencyServiceReport(
            {
                emergencyRequestRepository: this.emergencyRequestRepository,
                userRepository: this.userRepository,
                vehicleRepository: this.vehicleRepository,
                mechanicApplicationRepository: this.mechanicApplicationRepository,
                inspectionRepository: this.inspectionRepository,
                estimateRepository: this.estimateRepository,
                emergencyPaymentRepository: this.emergencyPaymentRepository,
                fileStorageService: this.fileStorageService,
            },
            {
                request: record.request,
                repair: record.repair,
                ...(record.request.completedAt !== undefined
                    ? { completedAt: record.request.completedAt }
                    : {}),
            }
        );

        return built.toObject();
    }
}

export class GetAdminEmergencyLiveLocationUseCase
    implements IGetAdminEmergencyLiveLocationUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicLocationStore: IMechanicLocationStore
    ) {}

    async execute(
        adminUserId: string,
        rawRequestId: string
    ): Promise<AdminEmergencyLiveLocationDto> {
        await assertAuthorizedAdmin(this.userRepository, adminUserId);
        const requestId = AdminJobQueryValidator.validateObjectId(
            rawRequestId,
            "emergency request"
        );

        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }

        const mechanicUser = request.assignedMechanicId
            ? await this.userRepository.findById(request.assignedMechanicId)
            : null;
        const mechanicSummary = AdminJobMapper.toParticipantSummary(mechanicUser);

        if (request.status !== "on_the_way" || !request.assignedMechanicId) {
            return {
                requestId,
                jobReference: formatEmergencyReference(requestId),
                requestStatus: request.status,
                trackingEligible: false,
                locationAvailable: false,
                unavailableReason:
                    request.status === "arrived" || request.status === "completed"
                        ? "Live tracking ended once the mechanic arrived"
                        : "Live tracking is only available while the mechanic is on the way",
                ttlSeconds: MECHANIC_LIVE_LOCATION_TTL_SECONDS,
                customerLocation: request.location,
                mechanicSummary,
                mechanicLocation: null,
            };
        }

        const mechanicLocation = await this.mechanicLocationStore.get(requestId);

        return {
            requestId,
            jobReference: formatEmergencyReference(requestId),
            requestStatus: request.status,
            trackingEligible: true,
            locationAvailable: Boolean(mechanicLocation),
            ...(!mechanicLocation
                ? {
                      unavailableReason:
                          "Live location expired or the mechanic has not streamed a recent GPS ping",
                  }
                : {}),
            ttlSeconds: MECHANIC_LIVE_LOCATION_TTL_SECONDS,
            customerLocation: request.location,
            mechanicSummary,
            mechanicLocation: mechanicLocation ?? null,
        };
    }
}
