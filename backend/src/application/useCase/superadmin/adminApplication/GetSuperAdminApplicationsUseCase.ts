import type {
    AdminApplicationReviewSortField,
    IAdminApplicationRepository,
} from "../../../../domain/repositories/IAdminApplicationRepository.ts";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.ts";
import type { SuperAdminApplicationListResponseDTO } from "../../../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import type { IGetSuperAdminApplicationsUseCase } from "../../../interfaces/adminApplication/ISuperAdminApplicationUseCases.ts";
import { SuperAdminApplicationMapper } from "../../../mappers/SuperAdminApplicationMapper.ts";
import { validateApplicationObjectId } from "../../../validators/AdminApplicationValidator.ts";
import {
    assertSuperAdminReviewerAccount,
    validateSuperAdminApplicationListQuery,
} from "../../../validators/SuperAdminApplicationValidator.ts";

export class GetSuperAdminApplicationsUseCase
    implements IGetSuperAdminApplicationsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly applicationRepository: IAdminApplicationRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async execute(
        rawActorUserId: string,
        rawQuery: unknown
    ): Promise<SuperAdminApplicationListResponseDTO> {
        const actorUserId = validateApplicationObjectId(
            rawActorUserId,
            "reviewer user ID",
            "AUTHENTICATION_REQUIRED"
        );
        assertSuperAdminReviewerAccount(
            await this.userRepository.findById(actorUserId)
        );

        const query = validateSuperAdminApplicationListQuery(rawQuery);
        const now = this.clock();

        const sortByRepo: AdminApplicationReviewSortField =
            query.sortBy === "fullName" ? "applicantFullName" : query.sortBy;

        const { applications, total } =
            await this.applicationRepository.listApplicationsForReview({
                page: query.page,
                limit: query.limit,
                ...(query.search !== undefined ? { search: query.search } : {}),
                status: query.status,
                sortBy: sortByRepo,
                sortOrder: query.sortOrder,
                now,
            });

        const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

        return {
            applications: applications.map((app) =>
                SuperAdminApplicationMapper.toSummaryDto(app, now)
            ),
            pagination: {
                page: query.page,
                limit: query.limit,
                total,
                totalPages,
            },
        };
    }
}

