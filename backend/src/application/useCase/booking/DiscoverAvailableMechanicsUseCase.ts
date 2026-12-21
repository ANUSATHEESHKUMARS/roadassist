import { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import { IMechanicCategoryRepository } from "../../../domain/repositories/admin/IMechanicCategoryRepository.js";
import { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import { IMechanicRatingSummaryRepository } from "../../../domain/repositories/IMechanicRatingSummaryRepository.js";
import { IMechanicReviewRepository } from "../../../domain/repositories/IMechanicReviewRepository.js";
import { IMechanicScheduleRepository } from "../../../domain/repositories/IMechanicScheduleRepository.js";
import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { DiscoverySortOption } from "../../../domain/User/Types/ReviewTypes.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { isShiftWindowPassedForDate } from "../../../shared/utils/timezone.js";
import {
    getBookingAmountInr,
    getBookingCurrency,
} from "../../constants/bookingConfig.js";
import {
    REVIEW_DEFAULT_PAGE_LIMIT,
    REVIEW_PREVIEW_MAX_LENGTH,
} from "../../constants/reviewConfig.js";
import {
    DiscoveredMechanicItem,
    DiscoveredMechanicRatingSummaryDto,
    DiscoverMechanicsDto,
    DiscoverMechanicsPaginationDto,
    DiscoverMechanicsResponseDto,
} from "../../dtos/booking/ScheduledBookingDtos.js";
import { IDiscoverAvailableMechanicsUseCase } from "../../interfaces/booking/IScheduledBookingUseCases.js";
import {
    formatReviewerDisplayName,
    truncateReviewPreviewComment,
} from "../../mappers/MechanicReviewMapper.js";
import { MechanicAvailabilityResolver } from "../../services/MechanicAvailabilityResolver.js";
import { MechanicLocationResolver } from "../../services/MechanicLocationResolver.js";
import { MechanicOperationalEligibilityService } from "../../services/MechanicOperationalEligibilityService.js";
import { MechanicServiceCompatibility } from "../../services/MechanicServiceCompatibility.js";
import {
    RatingSummaryService,
    type DiscoverySortableCandidate,
} from "../../services/RatingSummaryService.js";
import { BookingValidator } from "../../validators/BookingValidator.js";
import { ReviewValidator } from "../../validators/ReviewValidator.js";

type BaseDiscoveredCandidate = Omit<
    DiscoveredMechanicItem,
    "ratingSummary" | "recentReview"
>;

interface SortableEligibleMechanic extends DiscoverySortableCandidate {
    baseItem: BaseDiscoveredCandidate;
    ratingSummary: DiscoveredMechanicRatingSummaryDto;
}

export class DiscoverAvailableMechanicsUseCase
    implements IDiscoverAvailableMechanicsUseCase
{
    constructor(
        private readonly _userRepository: IUserRepository,
        private readonly _vehicleRepository: IVehicleRepository,
        private readonly _mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly _mechanicScheduleRepository: IMechanicScheduleRepository,
        private readonly _bookingRepository: IBookingRepository,
        private readonly _mechanicCategoryRepository?: IMechanicCategoryRepository,
        private readonly _mechanicRatingSummaryRepository?: IMechanicRatingSummaryRepository,
        private readonly _mechanicReviewRepository?: IMechanicReviewRepository,
        private readonly _ratingSummaryService?: RatingSummaryService
    ) {}

    async execute(
        userId: string,
        dto: DiscoverMechanicsDto
    ): Promise<DiscoverMechanicsResponseDto> {
        const scheduledDate = BookingValidator.parseAndValidateDate(dto.scheduledDate);
        const slot = BookingValidator.validateSlot(dto.slot);
        const serviceType = BookingValidator.validateNonEmptyString(
            dto.serviceType,
            "Service type"
        );
        const vehicleId = BookingValidator.validateNonEmptyString(
            dto.vehicleId,
            "Vehicle ID"
        );
        const { latitude, longitude } = BookingValidator.validateCoordinates(
            dto.latitude,
            dto.longitude
        );

        const hasEnhancedQueryParams =
            dto.sortBy !== undefined ||
            dto.page !== undefined ||
            dto.limit !== undefined;

        const effectiveSort: DiscoverySortOption = hasEnhancedQueryParams
            ? ReviewValidator.validateDiscoverySortOption(
                  dto.sortBy,
                  "recommended"
              )
            : "nearest";

        const { page, limit } = hasEnhancedQueryParams
            ? ReviewValidator.validateDiscoveryPagination(dto.page, dto.limit)
            : { page: 1, limit: REVIEW_DEFAULT_PAGE_LIMIT };

        const emptyPagination: DiscoverMechanicsPaginationDto = {
            page,
            limit,
            total: 0,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
        };

        const vehicle = await this._vehicleRepository.findById(vehicleId);
        if (!vehicle) {
            throw new NotfoundError("Vehicle not found", "VEHICLE_NOT_FOUND");
        }
        if (vehicle.userId !== userId) {
            throw new ForbiddenError(
                "You are not authorized to discover mechanics for this vehicle",
                "VEHICLE_FORBIDDEN"
            );
        }

        await this._bookingRepository.expireStaleReservations(new Date());

        const diagnosticsEnabled =
            process.env.NODE_ENV === "development" ||
            process.env.DEBUG_BOOKING_DISCOVERY === "true";

        // Filter 3: Approved mechanic applications + active categories for specialization matching
        const [approvedApps, categories] = await Promise.all([
            this._mechanicApplicationRepository.findByStatus("approved"),
            this._mechanicCategoryRepository
                ? this._mechanicCategoryRepository.findAll(false)
                : Promise.resolve([]),
        ]);

        // Pre-filter by vehicle type, service offered/specializations, and valid coordinates/radius
        const candidateApps = approvedApps.filter((app) => {
            const vehicleOk = MechanicServiceCompatibility.supportsVehicleType(
                app,
                vehicle.vehicleType
            );
            const serviceOk = MechanicServiceCompatibility.offersService(
                app,
                serviceType,
                categories
            );
            const locationConfigOk =
                MechanicLocationResolver.hasValidDiscoveryLocation(app);

            if (
                diagnosticsEnabled &&
                (!vehicleOk || !serviceOk || !locationConfigOk)
            ) {
                console.debug("[DiscoverMechanics][PreFilter]", {
                    mechanicId: app.userId,
                    applicationApproved: app.status === "approved",
                    vehicleCompatibility: vehicleOk ? "PASS" : "FAIL",
                    serviceCompatibility: serviceOk ? "PASS" : "FAIL",
                    locationConfigured: locationConfigOk ? "PASS" : "FAIL",
                    serviceRadiusKm: app.serviceRadiusKm ?? null,
                    eligible: false,
                });
            }

            return vehicleOk && serviceOk && locationConfigOk;
        });

        const candidateMechanicIds = candidateApps.map((app) => app.userId);

        if (candidateMechanicIds.length === 0) {
            return {
                scheduledDate: scheduledDate.toISOString(),
                slot,
                bookingAmount: getBookingAmountInr(),
                currency: getBookingCurrency(),
                mechanics: [],
                pagination: emptyPagination,
            };
        }

        const [users, schedules, conflictingMechanicIds] = await Promise.all([
            this._userRepository.findByIds(candidateMechanicIds),
            this._mechanicScheduleRepository.findActiveByMechanicIds(
                candidateMechanicIds
            ),
            this._bookingRepository.findConflictingMechanicIds(
                candidateMechanicIds,
                scheduledDate,
                slot
            ),
        ]);

        const userMap = new Map(users.map((u) => [u.userId!, u]));
        const scheduleMap = new Map(schedules.map((s) => [s.mechanicId, s]));

        const eligibleBaseItems: BaseDiscoveredCandidate[] = [];
        const now = new Date();

        for (const app of candidateApps) {
            const mechanicUser = userMap.get(app.userId);
            const accountActive = Boolean(
                mechanicUser && mechanicUser.status === "active"
            );
            const hasMechanicRole = Boolean(
                mechanicUser && mechanicUser.roles.includes("mechanic")
            );
            const operationalEligible =
                MechanicOperationalEligibilityService.isEligible(app, now);
            const schedule = scheduleMap.get(app.userId);
            const scheduleActive = Boolean(schedule && schedule.isActive);

            const resolvedAvailability = schedule
                ? MechanicAvailabilityResolver.resolveForDate(
                      schedule,
                      scheduledDate
                  )
                : null;
            const slotAvailable = resolvedAvailability
                ? MechanicAvailabilityResolver.isSlotAvailable(
                      resolvedAvailability,
                      slot
                  )
                : false;
            const shiftPassed = resolvedAvailability
                ? isShiftWindowPassedForDate(
                      scheduledDate,
                      slot,
                      {
                          morningStartTime:
                              resolvedAvailability.morningStartTime,
                          morningEndTime: resolvedAvailability.morningEndTime,
                          afternoonStartTime:
                              resolvedAvailability.afternoonStartTime,
                          afternoonEndTime:
                              resolvedAvailability.afternoonEndTime,
                      },
                      now
                  )
                : false;
            const resolvedLocation =
                MechanicLocationResolver.resolveForCustomer(
                    app,
                    latitude,
                    longitude,
                    dto.serviceMode
                );
            const hasConflict = conflictingMechanicIds.has(app.userId);

            const isEligible =
                accountActive &&
                hasMechanicRole &&
                operationalEligible &&
                scheduleActive &&
                slotAvailable &&
                !shiftPassed &&
                resolvedLocation !== null &&
                !hasConflict;

            if (diagnosticsEnabled) {
                console.debug("[DiscoverMechanics][Candidate]", {
                    mechanicId: app.userId,
                    applicationApproved: "PASS",
                    accountActive: accountActive ? "PASS" : "FAIL",
                    mechanicRole: hasMechanicRole ? "PASS" : "FAIL",
                    vehicleCompatibility: "PASS",
                    serviceCompatibility: "PASS",
                    scheduleActive: scheduleActive ? "PASS" : "FAIL",
                    availabilitySource:
                        resolvedAvailability?.source ?? "missing",
                    slotAvailable: slotAvailable ? "PASS" : "FAIL",
                    shiftWindowActive: !shiftPassed ? "PASS" : "FAIL",
                    effectiveTimings: resolvedAvailability
                        ? {
                              morning: `${resolvedAvailability.morningStartTime}-${resolvedAvailability.morningEndTime}`,
                              afternoon: `${resolvedAvailability.afternoonStartTime}-${resolvedAvailability.afternoonEndTime}`,
                          }
                        : null,
                    calculatedDistanceKm: resolvedLocation?.distanceKm ?? null,
                    configuredServiceRadiusKm: app.serviceRadiusKm ?? null,
                    locationDistance: resolvedLocation ? "PASS" : "FAIL",
                    bookingConflict: !hasConflict ? "PASS" : "FAIL",
                    eligible: isEligible,
                });
            }

            if (!isEligible || !mechanicUser || !resolvedAvailability || !resolvedLocation) {
                continue;
            }

            eligibleBaseItems.push({
                mechanicId: app.userId,
                fullName: mechanicUser.fullName,
                ...(app.serviceModel !== undefined
                    ? { serviceModel: app.serviceModel }
                    : {}),
                ...(app.serviceAddress !== undefined
                    ? { serviceAddress: app.serviceAddress }
                    : {}),
                ...(app.workshopName !== undefined
                    ? { workshopName: app.workshopName }
                    : {}),
                ...(app.workshopAddress !== undefined
                    ? { workshopAddress: app.workshopAddress }
                    : {}),
                ...(app.experienceYears !== undefined
                    ? { experienceYears: app.experienceYears }
                    : {}),
                distanceKm: resolvedLocation.distanceKm,
                serviceRadiusKm: resolvedLocation.serviceRadiusKm,
                morningStartTime: resolvedAvailability.morningStartTime,
                morningEndTime: resolvedAvailability.morningEndTime,
                afternoonStartTime: resolvedAvailability.afternoonStartTime,
                afternoonEndTime: resolvedAvailability.afternoonEndTime,
            });
        }

        if (eligibleBaseItems.length === 0) {
            return {
                scheduledDate: scheduledDate.toISOString(),
                slot,
                bookingAmount: getBookingAmountInr(),
                currency: getBookingCurrency(),
                mechanics: [],
                pagination: emptyPagination,
            };
        }

        // Batch rating summaries strictly for eligible candidates (no N+1 queries)
        const eligibleMechanicIds = Array.from(
            new Set(eligibleBaseItems.map((item) => item.mechanicId))
        );
        const summaryMap = this._mechanicRatingSummaryRepository
            ? await this._mechanicRatingSummaryRepository.findByMechanicIds(
                  eligibleMechanicIds
              )
            : new Map();

        const sortableEntries: SortableEligibleMechanic[] =
            eligibleBaseItems.map((baseItem) => {
                const summary = summaryMap.get(baseItem.mechanicId);
                if (summary && summary.hasRatings) {
                    return {
                        mechanicId: baseItem.mechanicId,
                        distanceKm: baseItem.distanceKm,
                        experienceYears: baseItem.experienceYears,
                        ratingSum: summary.ratingSum,
                        totalRatings: summary.totalRatings,
                        averageRating: summary.averageRating,
                        baseItem,
                        ratingSummary: {
                            averageRating: Number(
                                summary.averageRating.toFixed(2)
                            ),
                            totalRatings: summary.totalRatings,
                            hasRatings: true,
                        },
                    };
                }

                return {
                    mechanicId: baseItem.mechanicId,
                    distanceKm: baseItem.distanceKm,
                    experienceYears: baseItem.experienceYears,
                    ratingSum: 0,
                    totalRatings: 0,
                    averageRating: 0,
                    baseItem,
                    ratingSummary: {
                        averageRating: null,
                        totalRatings: 0,
                        hasRatings: false,
                    },
                };
            });

        // Global sorting BEFORE pagination using Phase 1 Bayesian & deterministic comparators
        const sortedEntries = this._ratingSummaryService
            ? this._ratingSummaryService.sortDiscoveryCandidates(
                  sortableEntries,
                  effectiveSort
              )
            : RatingSummaryService.sortDiscoveryCandidates(
                  sortableEntries,
                  effectiveSort
              );

        const total = sortedEntries.length;
        const pagedEntries = hasEnhancedQueryParams
            ? sortedEntries.slice((page - 1) * limit, page * limit)
            : sortedEntries;

        const pagination: DiscoverMechanicsPaginationDto =
            hasEnhancedQueryParams
                ? {
                      page,
                      limit,
                      total,
                      totalPages: Math.max(1, Math.ceil(total / limit)),
                      hasNextPage: page * limit < total,
                      hasPrevPage: page > 1,
                  }
                : {
                      page: 1,
                      limit: total,
                      total,
                      totalPages: 1,
                      hasNextPage: false,
                      hasPrevPage: false,
                  };

        // Batch recent written review previews ONLY for mechanics included on the selected page
        const pagedMechanicIds = pagedEntries.map(
            (entry) => entry.baseItem.mechanicId
        );
        const previewMap =
            pagedMechanicIds.length > 0 && this._mechanicReviewRepository
                ? await this._mechanicReviewRepository.findLatestPublishedWrittenPreviewsByMechanicIds(
                      pagedMechanicIds
                  )
                : new Map();

        const reviewerIds = Array.from(
            new Set(
                Array.from(previewMap.values()).map(
                    (preview) => preview.customerId
                )
            )
        );
        const reviewerUsers =
            reviewerIds.length > 0
                ? await this._userRepository.findByIds(reviewerIds)
                : [];
        const reviewerNameMap = new Map(
            reviewerUsers
                .filter((u): u is typeof u & { userId: string } =>
                    Boolean(u.userId)
                )
                .map((u) => [u.userId, u.fullName])
        );

        const mechanics: DiscoveredMechanicItem[] = pagedEntries.map(
            (entry) => {
                const preview = previewMap.get(entry.baseItem.mechanicId);
                const trimmedPreviewComment = preview?.comment?.trim();

                const recentReview =
                    preview && trimmedPreviewComment
                        ? {
                              id: preview.id,
                              reviewerDisplayName: formatReviewerDisplayName(
                                  reviewerNameMap.get(preview.customerId)
                              ),
                              rating: preview.rating,
                              comment: truncateReviewPreviewComment(
                                  trimmedPreviewComment,
                                  REVIEW_PREVIEW_MAX_LENGTH
                              ),
                              createdAt: preview.createdAt,
                          }
                        : null;

                return {
                    ...entry.baseItem,
                    ratingSummary: entry.ratingSummary,
                    recentReview,
                };
            }
        );

        return {
            scheduledDate: scheduledDate.toISOString(),
            slot,
            bookingAmount: getBookingAmountInr(),
            currency: getBookingCurrency(),
            mechanics,
            pagination,
        };
    }
}

