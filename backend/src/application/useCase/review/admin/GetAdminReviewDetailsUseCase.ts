import type { IMechanicApplicationRepository } from "../../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicReviewReportRepository } from "../../../../domain/repositories/IMechanicReviewReportRepository.js";
import type { IMechanicReviewRepository } from "../../../../domain/repositories/IMechanicReviewRepository.js";
import type { IUserRepository } from "../../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.js";
import type { AdminReviewDetailsDto } from "../../../dtos/review/ReviewDtos.js";
import type { IGetAdminReviewDetailsUseCase } from "../../../interfaces/review/IMechanicAndAdminReviewUseCases.js";
import { ReviewValidator } from "../../../validators/ReviewValidator.js";

const DETAILS_BOUNDED_REPORT_LIMIT = 20;
const DETAILS_BOUNDED_HISTORY_LIMIT = 20;

export class GetAdminReviewDetailsUseCase
    implements IGetAdminReviewDetailsUseCase
{
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicReviewReportRepository: IMechanicReviewReportRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository
    ) {}

    async execute(
        adminId: string,
        reviewId: string
    ): Promise<AdminReviewDetailsDto> {
        if (!adminId.trim()) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const validatedReviewId = ReviewValidator.validateObjectId(
            reviewId,
            "reviewId"
        );

        const review =
            await this.mechanicReviewRepository.findById(validatedReviewId);
        if (!review) {
            throw new NotfoundError("Review not found", "REVIEW_NOT_FOUND");
        }

        const [mechanicApp, boundedReports, openCountMap] = await Promise.all([
            this.mechanicApplicationRepository.findByUserId(review.mechanicId),
            this.mechanicReviewReportRepository.findForAdmin({
                page: 1,
                limit: DETAILS_BOUNDED_REPORT_LIMIT,
                reviewId: validatedReviewId,
            }),
            this.mechanicReviewReportRepository.countOpenReportsByReviewIds([
                validatedReviewId,
            ]),
        ]);

        const moderatorIds = review.moderationHistory.map((h) => h.moderatedBy);
        const reporterIds = boundedReports.reports.map((r) => r.reporterId);
        const allUserIds = Array.from(
            new Set([
                review.customerId,
                review.mechanicId,
                ...moderatorIds,
                ...reporterIds,
            ])
        );

        const users =
            allUserIds.length > 0
                ? await this.userRepository.findByIds(allUserIds)
                : [];
        const userMap = new Map(
            users
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u])
        );

        const customerUser = userMap.get(review.customerId);
        const mechanicUser = userMap.get(review.mechanicId);

        const boundedHistory = [...review.moderationHistory]
            .reverse()
            .slice(0, DETAILS_BOUNDED_HISTORY_LIMIT);

        return {
            id: review.id ?? validatedReviewId,
            customer: {
                userId: review.customerId,
                fullName: customerUser?.fullName ?? "Unknown Customer",
            },
            mechanic: {
                userId: review.mechanicId,
                fullName: mechanicUser?.fullName ?? "Unknown Mechanic",
                ...(mechanicApp?.workshopName !== undefined
                    ? { workshopName: mechanicApp.workshopName }
                    : {}),
                ...(mechanicApp?.serviceModel !== undefined
                    ? { serviceModel: mechanicApp.serviceModel }
                    : {}),
            },
            serviceType: review.serviceType,
            serviceId: review.serviceId,
            rating: review.rating,
            ...(review.comment !== undefined ? { comment: review.comment } : {}),
            feedbackTags: review.feedbackTags,
            status: review.status,
            isEdited: review.editedAt !== undefined,
            ...(review.editedAt !== undefined
                ? { editedAt: review.editedAt }
                : {}),
            createdAt: review.createdAt ?? new Date(),
            updatedAt: review.updatedAt ?? new Date(),
            reportsSummary: {
                totalShown: boundedReports.total,
                openCount: openCountMap.get(validatedReviewId) ?? 0,
                items: boundedReports.reports.map((report) => ({
                    reportId: report.id ?? "",
                    reporterId: report.reporterId,
                    reporterName:
                        userMap.get(report.reporterId)?.fullName ??
                        "Unknown User",
                    reporterRole: report.reporterRole,
                    reason: report.reason,
                    ...(report.details !== undefined
                        ? { details: report.details }
                        : {}),
                    status: report.status,
                    submittedAt: report.createdAt ?? new Date(),
                    ...(report.resolvedBy !== undefined
                        ? { resolvedBy: report.resolvedBy }
                        : {}),
                    ...(report.resolvedAt !== undefined
                        ? { resolvedAt: report.resolvedAt }
                        : {}),
                    ...(report.resolutionNote !== undefined
                        ? { resolutionNote: report.resolutionNote }
                        : {}),
                })),
            },
            moderationHistory: boundedHistory.map((entry) => ({
                action: entry.action,
                previousStatus: entry.previousStatus,
                newStatus: entry.newStatus,
                moderatedBy: entry.moderatedBy,
                moderatedByName: userMap.get(entry.moderatedBy)?.fullName,
                reason: entry.reason,
                moderatedAt: entry.moderatedAt,
                ...(entry.associatedReportId !== undefined
                    ? { associatedReportId: entry.associatedReportId }
                    : {}),
            })),
        };
    }
}

