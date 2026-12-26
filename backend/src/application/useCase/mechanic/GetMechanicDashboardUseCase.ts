import type { IMechanicCategoryRepository } from "../../../domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { IMechanicScheduleRepository } from "../../../domain/repositories/IMechanicScheduleRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type {
    IMechanicDashboardRepository,
    MechanicRevenueBucketRecord,
} from "../../../domain/repositories/mechanic/IMechanicDashboardRepository.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import { buildUserWalletOwnerKey } from "../../../domain/User/entities/Wallet.js";
import type { BookingSlot } from "../../../domain/User/Types/BookingTypes.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import {
    buildIndiaMonthsWindow,
    buildIndiaRecentDaysWindow,
    getIndiaCurrentMonthWindow,
    getIndiaDayKey,
    type IndiaCalendarWindow,
} from "../../../shared/utils/timezone.js";
import type {
    MechanicDashboardResponseDto,
    MechanicRevenuePointDto,
    MechanicRevenueRange,
    MechanicUpcomingBookingDto,
} from "../../dtos/mechanic/MechanicDashboardDto.js";
import type { IGetMechanicDashboardUseCase } from "../../interfaces/mechanic/IGetMechanicDashboardUseCase.js";
import { BookingEnrichmentHelper } from "../../services/BookingEnrichmentHelper.js";

const UPCOMING_BOOKINGS_DISPLAY_LIMIT = 5;
const UPCOMING_BOOKINGS_FETCH_LIMIT = 15;

const SLOT_ORDER_PRIORITY: Record<BookingSlot, number> = {
    morning: 0,
    full_day: 1,
    afternoon: 2,
};

const DEFAULT_SLOT_DISPLAY_LABEL: Record<BookingSlot, string> = {
    morning: "Morning (09:00 - 13:00)",
    afternoon: "Afternoon (14:00 - 18:00)",
    full_day: "Full Day (09:00 - 18:00)",
};

function resolveCalendarWindow(
    range: MechanicRevenueRange,
    now: Date
): {
    granularity: "day" | "month";
    window: IndiaCalendarWindow;
} {
    if (range === "7d") {
        return {
            granularity: "day",
            window: buildIndiaRecentDaysWindow(7, now),
        };
    }
    if (range === "30d") {
        return {
            granularity: "day",
            window: buildIndiaRecentDaysWindow(30, now),
        };
    }
    return {
        granularity: "month",
        window: buildIndiaMonthsWindow(6, now),
    };
}

function sortUpcomingBookingsByDateAndSlot(a: Booking, b: Booking): number {
    const dateDiff = a.scheduledDate.getTime() - b.scheduledDate.getTime();
    if (dateDiff !== 0) {
        return dateDiff;
    }

    const slotDiff =
        SLOT_ORDER_PRIORITY[a.slot] - SLOT_ORDER_PRIORITY[b.slot];
    if (slotDiff !== 0) {
        return slotDiff;
    }

    const aCreated = a.createdAt?.getTime() ?? 0;
    const bCreated = b.createdAt?.getTime() ?? 0;
    return aCreated - bCreated;
}

export class GetMechanicDashboardUseCase implements IGetMechanicDashboardUseCase {
    constructor(
        private readonly mechanicDashboardRepository: IMechanicDashboardRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly userRepository: IUserRepository,
        private readonly vehicleRepository: IVehicleRepository,
        private readonly walletRepository: IWalletRepository,
        private readonly mechanicScheduleRepository: IMechanicScheduleRepository,
        private readonly mechanicCategoryRepository: IMechanicCategoryRepository
    ) {}

    async execute(
        mechanicId: string,
        range: MechanicRevenueRange = "6m"
    ): Promise<MechanicDashboardResponseDto> {
        const trimmedId = typeof mechanicId === "string" ? mechanicId.trim() : "";
        if (!trimmedId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const actor = await this.userRepository.findById(trimmedId);
        if (!actor) {
            throw new UnauthorizedError("User account not found");
        }
        if (actor.status !== "active") {
            throw new ForbiddenError("Account is inactive or blocked");
        }
        if (
            !actor.roles.includes("mechanic") ||
            actor.activeRole !== "mechanic"
        ) {
            throw new ForbiddenError(
                "Active 'mechanic' role is required to access mechanic dashboard"
            );
        }

        const now = new Date();
        const { granularity, window } = resolveCalendarWindow(range, now);
        const currentMonthWindow = getIndiaCurrentMonthWindow(now);
        const ownerKey = buildUserWalletOwnerKey(trimmedId);

        const [
            bookingCounts,
            slotDistribution,
            upcomingResult,
            completedEmergencyServices,
            wallet,
            schedule,
            categories,
        ] = await Promise.all([
            this.bookingRepository.getMechanicBookingCounts(trimmedId, now),
            this.mechanicDashboardRepository.getUpcomingSlotDistribution(
                trimmedId,
                now
            ),
            this.bookingRepository.findMechanicBookings({
                mechanicId: trimmedId,
                page: 1,
                limit: UPCOMING_BOOKINGS_FETCH_LIMIT,
                filter: "upcoming",
                sort: "upcoming",
                now,
            }),
            this.mechanicDashboardRepository.getCompletedEmergencyCount(
                trimmedId
            ),
            this.walletRepository.findByOwner("mechanic", ownerKey),
            this.mechanicScheduleRepository.findByMechanicId(trimmedId),
            this.mechanicCategoryRepository.findAll(true),
        ]);

        const selectedBookings = [...upcomingResult.bookings]
            .sort(sortUpcomingBookingsByDateAndSlot)
            .slice(0, UPCOMING_BOOKINGS_DISPLAY_LIMIT);

        const bookingIds = selectedBookings
            .map((booking) => booking.id)
            .filter((id): id is string => Boolean(id));
        const customerIds = Array.from(
            new Set(selectedBookings.map((booking) => booking.userId).filter(Boolean))
        );
        const vehicleIds = Array.from(
            new Set(
                selectedBookings.map((booking) => booking.vehicleId).filter(Boolean)
            )
        );

        const [customers, vehicles, mechanicSharesMap, revenueSummary] =
            await Promise.all([
                customerIds.length > 0
                    ? this.userRepository.findByIds(customerIds)
                    : Promise.resolve([]),
                vehicleIds.length > 0
                    ? this.vehicleRepository.findByIds(vehicleIds)
                    : Promise.resolve([]),
                bookingIds.length > 0
                    ? this.mechanicDashboardRepository.getBookingMechanicSharesPaise(
                          bookingIds
                      )
                    : Promise.resolve(new Map<string, number>()),
                wallet?.id
                    ? this.mechanicDashboardRepository.getReleasedRevenueSummary({
                          walletId: wallet.id,
                          startDate: window.startDate,
                          endExclusiveDate: window.endExclusiveDate,
                          granularity,
                          currentMonthStartDate: currentMonthWindow.startDate,
                          currentMonthEndExclusiveDate:
                              currentMonthWindow.endExclusiveDate,
                      })
                    : Promise.resolve({
                          totalReleasedEarningsPaise: 0,
                          currentMonthEarningsPaise: 0,
                          buckets: [] as MechanicRevenueBucketRecord[],
                      }),
            ]);

        const customerMap = new Map(
            customers
                .filter((u) => Boolean(u.userId))
                .map((u) => [u.userId!, u.fullName])
        );

        const vehicleMap = new Map(
            vehicles
                .filter((v) => Boolean(v.id))
                .map((v) => {
                    const namePart = `${v.brand} ${v.model}`.trim();
                    const label = v.registrationNumber
                        ? `${namePart} (${v.registrationNumber})`
                        : namePart;
                    return [v.id!, label] as const;
                })
        );

        const upcomingBookings: MechanicUpcomingBookingDto[] =
            selectedBookings.map((booking) => {
                const bookingId = booking.id!;
                const serviceCategory =
                    BookingEnrichmentHelper.resolveServiceCategory(
                        booking.serviceType,
                        categories
                    );
                const serviceName = serviceCategory
                    ? serviceCategory.subcategoryName
                        ? `${serviceCategory.categoryName} — ${serviceCategory.subcategoryName}`
                        : serviceCategory.categoryName
                    : booking.serviceType;

                const scheduleTimings =
                    BookingEnrichmentHelper.resolveScheduleTimings(
                        schedule,
                        booking.scheduledDate,
                        booking.slot
                    );
                const slotTimingLabel = scheduleTimings
                    ? `${scheduleTimings.activeSlotStartTime} - ${scheduleTimings.activeSlotEndTime}`
                    : DEFAULT_SLOT_DISPLAY_LABEL[booking.slot];

                const mechanicEarningPaise =
                    mechanicSharesMap.get(bookingId) ?? null;

                return {
                    bookingId,
                    bookingReference:
                        BookingEnrichmentHelper.formatBookingReference(
                            bookingId
                        ),
                    customerName:
                        customerMap.get(booking.userId) ?? "Customer",
                    vehicleLabel:
                        vehicleMap.get(booking.vehicleId) ?? "Vehicle details",
                    serviceName,
                    scheduledDate: booking.scheduledDate.toISOString(),
                    scheduledDateDayKey: getIndiaDayKey(booking.scheduledDate),
                    slot: booking.slot,
                    slotTimingLabel,
                    status: booking.status,
                    mechanicEarningPaise,
                };
            });

        const revenueByBucket = new Map(
            revenueSummary.buckets.map((bucket) => [bucket.bucketKey, bucket])
        );

        let totalScheduledPaise = 0;
        let totalEmergencyPaise = 0;

        const points: MechanicRevenuePointDto[] = window.buckets.map(
            (slot) => {
                const record = revenueByBucket.get(slot.bucketKey);
                const scheduledEarningsPaise =
                    record?.scheduledEarningsPaise ?? 0;
                const emergencyEarningsPaise =
                    record?.emergencyEarningsPaise ?? 0;
                const totalEarningsPaise =
                    scheduledEarningsPaise + emergencyEarningsPaise;

                totalScheduledPaise += scheduledEarningsPaise;
                totalEmergencyPaise += emergencyEarningsPaise;

                return {
                    bucketKey: slot.bucketKey,
                    label: slot.label,
                    scheduledEarningsPaise,
                    emergencyEarningsPaise,
                    totalEarningsPaise,
                };
            }
        );

        const totalCompletedServices =
            bookingCounts.completed + completedEmergencyServices;

        return {
            summary: {
                todaysScheduledBookings: bookingCounts.today,
                upcomingScheduledBookings: bookingCounts.upcoming,
                inProgressScheduledBookings: bookingCounts.inProgress,
                completedScheduledBookings: bookingCounts.completed,
                completedEmergencyServices,
                totalCompletedServices,
                cancelledScheduledBookings: bookingCounts.cancelled,
            },
            slotDistribution,
            upcomingBookings,
            walletOverview: {
                walletExists: Boolean(wallet),
                currency: "INR",
                availableBalancePaise: wallet?.availableBalancePaise ?? 0,
                pendingBalancePaise: wallet?.pendingBalancePaise ?? 0,
                reservedBalancePaise: wallet?.reservedBalancePaise ?? 0,
                totalWithdrawnPaise: wallet?.totalWithdrawnPaise ?? 0,
                totalReleasedEarningsPaise:
                    revenueSummary.totalReleasedEarningsPaise,
                currentMonthEarningsPaise:
                    revenueSummary.currentMonthEarningsPaise,
            },
            revenueAnalytics: {
                range,
                totalScheduledPaise,
                totalEmergencyPaise,
                totalEarningsPaise: totalScheduledPaise + totalEmergencyPaise,
                points,
            },
            generatedAt: now.toISOString(),
        };
    }
}
