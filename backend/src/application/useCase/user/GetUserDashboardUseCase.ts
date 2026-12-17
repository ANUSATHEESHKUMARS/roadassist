import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    ActiveEmergencyDTO,
    DashboardActivityDTO,
    DashboardBookingDTO,
    DashboardMechanicSummaryDTO,
    DashboardVehicleDTO,
    DashboardVehicleSummaryDTO,
    EmergencyWorkflowStage,
    MonthlyExpenseDTO,
    UpcomingBookingDTO,
    UserDashboardResponseDTO,
} from "../../dtos/user/UserDashboardDto.js";
import type { IGetUserDashboardUseCase } from "../../interfaces/user/IGetUserDashboardUseCase.js";
import type { IUserBookingDashboardRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { IUserEmergencyDashboardRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyCustomerPaymentReadRepository,
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyRepairRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IUserPaymentDashboardRepository } from "../../../domain/repositories/IPaymentRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IUserVehicleDashboardRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import type { EmergencyRequest } from "../../../domain/User/entities/EmergencyRequest.js";
import type { Payment } from "../../../domain/User/entities/Payment.js";
import type { EmergencyPayment } from "../../../domain/User/entities/EmergencyWorkflow.js";
import type { BookingStatus } from "../../../domain/User/Types/BookingTypes.js";
import type { Vehicle } from "../../../domain/vehilce/Vehilce.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import {
    compareIndiaDateWithToday,
    getIndiaDateParts,
    getIndiaDayKey,
    getIndiaTodayDateKey,
    INDIA_TIME_ZONE,
    parseIndiaDateKeyToDate,
} from "../../../shared/utils/timezone.js";

const ACTIVE_SCHEDULED_BOOKING_STATUSES: BookingStatus[] = [
    "confirmed",
    "in_progress",
];
const ACTIVE_BOOKING_PREVIEW_LIMIT = 5;
const UPCOMING_BOOKING_LIMIT = 3;
const VEHICLE_PREVIEW_LIMIT = 4;
const RECENT_ACTIVITY_LIMIT = 5;
const MONTHLY_EXPENSE_WINDOW_MONTHS = 6;

const MONTH_SHORT_NAMES = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
] as const;

interface MonthSlot {
    monthKey: string;
    label: string;
}

function buildSixMonthWindow(now: Date): {
    startDate: Date;
    endExclusiveDate: Date;
    slots: MonthSlot[];
} {
    const todayParts = getIndiaDateParts(now);
    const slots: MonthSlot[] = [];

    for (let offset = MONTHLY_EXPENSE_WINDOW_MONTHS - 1; offset >= 0; offset -= 1) {
        const totalMonths = todayParts.year * 12 + (todayParts.month - 1) - offset;
        const year = Math.floor(totalMonths / 12);
        const monthIndex = totalMonths % 12;
        const monthNumber = monthIndex + 1;
        const monthKey = `${year}-${String(monthNumber).padStart(2, "0")}`;
        const shortName = MONTH_SHORT_NAMES[monthIndex] ?? "Jan";

        slots.push({
            monthKey,
            label: `${shortName} ${year}`,
        });
    }

    const firstSlot = slots[0]!;
    const startDate = parseIndiaDateKeyToDate(`${firstSlot.monthKey}-01`);

    const nextTotalMonths = todayParts.year * 12 + todayParts.month;
    const nextYear = Math.floor(nextTotalMonths / 12);
    const nextMonthNumber = (nextTotalMonths % 12) + 1;
    const endExclusiveDate = parseIndiaDateKeyToDate(
        `${nextYear}-${String(nextMonthNumber).padStart(2, "0")}-01`
    );

    return { startDate, endExclusiveDate, slots };
}

function toVehicleSummary(vehicle: Vehicle | undefined): DashboardVehicleSummaryDTO | null {
    if (!vehicle?.id) {
        return null;
    }

    return {
        vehicleId: vehicle.id,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
        vehicleType: vehicle.vehicleType,
        fuelType: vehicle.fuelType,
    };
}

function toMechanicSummary(
    mechanicId: string,
    mechanicMap: Map<string, string>
): DashboardMechanicSummaryDTO | null {
    const fullName = mechanicMap.get(mechanicId);
    if (!fullName) {
        return null;
    }

    return {
        mechanicId,
        fullName,
    };
}

export class GetUserDashboardUseCase implements IGetUserDashboardUseCase {
    constructor(
        private readonly _vehicleRepository: IUserVehicleDashboardRepository,
        private readonly _bookingRepository: IUserBookingDashboardRepository,
        private readonly _emergencyRequestRepository: IUserEmergencyDashboardRepository,
        private readonly _paymentRepository: IUserPaymentDashboardRepository,
        private readonly _emergencyPaymentRepository: IEmergencyCustomerPaymentReadRepository,
        private readonly _userRepository: IUserRepository,
        private readonly _fileStorageService: IFileStorageService,
        private readonly _inspectionRepository?: IEmergencyInspectionRepository,
        private readonly _estimateRepository?: IEmergencyEstimateRepository,
        private readonly _repairRepository?: IEmergencyRepairRepository,
        private readonly _nowProvider: () => Date = () => new Date()
    ) {}

    async execute(userId: string): Promise<UserDashboardResponseDTO> {
        const trimmedUserId = userId.trim();
        if (!trimmedUserId) {
            throw new BadRequest("Authenticated user ID is required");
        }

        const now = this._nowProvider();
        const todayStartIst = parseIndiaDateKeyToDate(getIndiaTodayDateKey(now));
        const monthWindow = buildSixMonthWindow(now);

        const [
            totalVehicles,
            vehiclePreviews,
            activeScheduledBookings,
            completedScheduledServices,
            activeBookingDocs,
            upcomingBookingDocs,
            recentBookings,
            activeEmergencyDoc,
            completedEmergencyServices,
            recentEmergencies,
            scheduledExpenses,
            emergencyExpenses,
            recentScheduledPayments,
            recentEmergencyPayments,
        ] = await Promise.all([
            this._vehicleRepository.countByUserId(trimmedUserId),
            this._vehicleRepository.findPreviewByUserId(
                trimmedUserId,
                VEHICLE_PREVIEW_LIMIT
            ),
            this._bookingRepository.countScheduledByUserId(
                trimmedUserId,
                ACTIVE_SCHEDULED_BOOKING_STATUSES
            ),
            this._bookingRepository.countScheduledByUserId(trimmedUserId, [
                "completed",
            ]),
            this._bookingRepository.findActiveScheduledByUserId(
                trimmedUserId,
                ACTIVE_BOOKING_PREVIEW_LIMIT
            ),
            this._bookingRepository.findUpcomingScheduledByUserId(
                trimmedUserId,
                todayStartIst,
                UPCOMING_BOOKING_LIMIT
            ),
            this._bookingRepository.findRecentScheduledActivityByUserId(
                trimmedUserId,
                RECENT_ACTIVITY_LIMIT
            ),
            this._emergencyRequestRepository.findActiveByUserId(trimmedUserId),
            this._emergencyRequestRepository.countByUserIdAndStatuses(
                trimmedUserId,
                ["completed"]
            ),
            this._emergencyRequestRepository.findRecentActivityByUserId(
                trimmedUserId,
                RECENT_ACTIVITY_LIMIT
            ),
            this._paymentRepository.getCustomerExpenseSummary(
                trimmedUserId,
                monthWindow.startDate,
                monthWindow.endExclusiveDate,
                INDIA_TIME_ZONE
            ),
            this._emergencyPaymentRepository.getCustomerExpenseSummary(
                trimmedUserId,
                monthWindow.startDate,
                monthWindow.endExclusiveDate,
                INDIA_TIME_ZONE
            ),
            this._paymentRepository.findRecentCustomerActivity(
                trimmedUserId,
                RECENT_ACTIVITY_LIMIT
            ),
            this._emergencyPaymentRepository.findRecentCustomerActivity(
                trimmedUserId,
                RECENT_ACTIVITY_LIMIT
            ),
        ]);

        const referencedVehicleIds = new Set<string>();
        const referencedMechanicIds = new Set<string>();

        for (const booking of [...activeBookingDocs, ...upcomingBookingDocs, ...recentBookings]) {
            referencedVehicleIds.add(booking.vehicleId);
            referencedMechanicIds.add(booking.mechanicId);
        }

        if (activeEmergencyDoc) {
            referencedVehicleIds.add(activeEmergencyDoc.vehicleId);
            if (activeEmergencyDoc.assignedMechanicId) {
                referencedMechanicIds.add(activeEmergencyDoc.assignedMechanicId);
            }
        }

        for (const emergency of recentEmergencies) {
            referencedVehicleIds.add(emergency.vehicleId);
        }

        const missingPreviewVehicleIds = Array.from(referencedVehicleIds).filter(
            (id) => !vehiclePreviews.some((vehicle) => vehicle.id === id)
        );

        const [extraVehicles, mechanics, resolvedVehicles, activeEmergency] =
            await Promise.all([
                missingPreviewVehicleIds.length > 0
                    ? this._vehicleRepository.findByIds(missingPreviewVehicleIds)
                    : Promise.resolve([]),
                referencedMechanicIds.size > 0
                    ? this._userRepository.findByIds(Array.from(referencedMechanicIds))
                    : Promise.resolve([]),
                this.mapVehiclePreviews(vehiclePreviews),
                activeEmergencyDoc
                    ? this.buildActiveEmergency(
                          trimmedUserId,
                          activeEmergencyDoc,
                          vehiclePreviews
                      )
                    : Promise.resolve(null),
            ]);

        const vehicleMap = new Map<string, Vehicle>();
        for (const vehicle of [...vehiclePreviews, ...extraVehicles]) {
            if (vehicle.id && vehicle.userId === trimmedUserId) {
                vehicleMap.set(vehicle.id, vehicle);
            }
        }

        const mechanicNameMap = new Map<string, string>();
        for (const mechanic of mechanics) {
            if (mechanic.userId) {
                mechanicNameMap.set(mechanic.userId, mechanic.fullName);
            }
        }

        if (activeEmergency && activeEmergencyDoc) {
            const hydratedVehicle = toVehicleSummary(
                vehicleMap.get(activeEmergencyDoc.vehicleId)
            );
            const hydratedMechanic = activeEmergencyDoc.assignedMechanicId
                ? toMechanicSummary(
                      activeEmergencyDoc.assignedMechanicId,
                      mechanicNameMap
                  )
                : null;
            activeEmergency.vehicle = hydratedVehicle;
            activeEmergency.mechanic = hydratedMechanic;
        }

        const activeBookings: DashboardBookingDTO[] = activeBookingDocs
            .filter((booking): booking is Booking & { id: string } => Boolean(booking.id))
            .map((booking) => ({
                bookingId: booking.id,
                serviceType: booking.serviceType,
                vehicle: toVehicleSummary(vehicleMap.get(booking.vehicleId)),
                mechanic: toMechanicSummary(booking.mechanicId, mechanicNameMap),
                scheduledDate: booking.scheduledDate.toISOString(),
                scheduledDateDayKey: getIndiaDayKey(booking.scheduledDate),
                slot: booking.slot,
                status: booking.status,
                isOverdue:
                    booking.status === "confirmed" &&
                    compareIndiaDateWithToday(booking.scheduledDate, now) < 0,
                detailsPath: `/user/bookings/${booking.id}`,
            }));

        const upcomingBookings: UpcomingBookingDTO[] = upcomingBookingDocs
            .filter((booking): booking is Booking & { id: string } => Boolean(booking.id))
            .map((booking) => ({
                bookingId: booking.id,
                serviceType: booking.serviceType,
                vehicle: toVehicleSummary(vehicleMap.get(booking.vehicleId)),
                mechanic: toMechanicSummary(booking.mechanicId, mechanicNameMap),
                scheduledDate: booking.scheduledDate.toISOString(),
                scheduledDateDayKey: getIndiaDayKey(booking.scheduledDate),
                slot: booking.slot,
                status: booking.status,
                detailsPath: `/user/bookings/${booking.id}`,
            }));

        const monthlyExpenses = this.mergeMonthlyExpenses(
            monthWindow.slots,
            scheduledExpenses.monthlyTotals,
            emergencyExpenses.monthlyTotals
        );

        const recentActivity = this.buildRecentActivity({
            recentBookings,
            lookupBookings: [
                ...activeBookingDocs,
                ...upcomingBookingDocs,
                ...recentBookings,
            ],
            recentEmergencies,
            lookupEmergencies: activeEmergencyDoc
                ? [activeEmergencyDoc, ...recentEmergencies]
                : recentEmergencies,
            recentScheduledPayments,
            recentEmergencyPayments,
            vehicleMap,
        });

        const settledExpensesPaise =
            scheduledExpenses.settledTotalPaise + emergencyExpenses.settledTotalPaise;

        return {
            summary: {
                totalVehicles,
                activeScheduledBookings,
                completedScheduledServices,
                completedEmergencyServices,
                totalCompletedServices:
                    completedScheduledServices + completedEmergencyServices,
                settledExpensesPaise,
                currency: "INR",
            },
            activeEmergency,
            activeBookings,
            upcomingBookings,
            vehicles: resolvedVehicles,
            recentActivity,
            monthlyExpenses,
            paymentNotices: {
                pendingRefundCount: scheduledExpenses.pendingRefundCount,
                pendingRefundPaise: scheduledExpenses.pendingRefundPaise,
                reconciliationCount: emergencyExpenses.reconciliationCount,
            },
        };
    }

    private async mapVehiclePreviews(
        vehicles: Vehicle[]
    ): Promise<DashboardVehicleDTO[]> {
        return Promise.all(
            vehicles
                .filter((vehicle): vehicle is Vehicle & { id: string } =>
                    Boolean(vehicle.id)
                )
                .map(async (vehicle) => {
                    const vehicleImageUrl = await this.resolvePublicVehicleImageUrl(
                        vehicle.vehicleImage
                    );

                    return {
                        vehicleId: vehicle.id,
                        brand: vehicle.brand,
                        model: vehicle.model,
                        year: vehicle.year,
                        vehicleType: vehicle.vehicleType,
                        fuelType: vehicle.fuelType,
                        ...(vehicleImageUrl ? { vehicleImageUrl } : {}),
                    };
                })
        );
    }

    private async resolvePublicVehicleImageUrl(
        rawValue?: string
    ): Promise<string | undefined> {
        const trimmed = rawValue?.trim();
        if (!trimmed) {
            return undefined;
        }

        if (/^https?:\/\//i.test(trimmed)) {
            return trimmed;
        }

        try {
            const signedUrl = await this._fileStorageService.getUrl(trimmed);
            return /^https?:\/\//i.test(signedUrl) ? signedUrl : undefined;
        } catch {
            return undefined;
        }
    }

    private async buildActiveEmergency(
        userId: string,
        request: EmergencyRequest,
        previewVehicles: Vehicle[]
    ): Promise<ActiveEmergencyDTO | null> {
        if (
            !request.id ||
            request.userId !== userId ||
            request.status === "completed" ||
            request.status === "cancelled"
        ) {
            return null;
        }

        const workflowStage = await this.resolveEmergencyWorkflowStage(request);
        const matchedVehicle = previewVehicles.find(
            (vehicle) => vehicle.id === request.vehicleId && vehicle.userId === userId
        );

        return {
            requestId: request.id,
            issueTitle: request.issueTitle,
            issueCategory: request.emergencyIssueCategory,
            status: request.status,
            workflowStage,
            requestedAt: (request.createdAt ?? new Date(0)).toISOString(),
            vehicle: toVehicleSummary(matchedVehicle),
            mechanic: null,
            trackingPath: `/user/emergency-requests/${request.id}`,
        };
    }

    private async resolveEmergencyWorkflowStage(
        request: EmergencyRequest
    ): Promise<EmergencyWorkflowStage> {
        const baseStage: EmergencyWorkflowStage =
            request.status === "completed"
                ? "repair_completed"
                : request.status === "cancelled"
                  ? "pending"
                  : request.status;

        if (request.status !== "arrived" || !request.id) {
            return baseStage;
        }

        try {
            const [inspection, estimate, payment, repair] = await Promise.all([
                this._inspectionRepository
                    ? this._inspectionRepository.findByEmergencyRequestId(request.id)
                    : Promise.resolve(null),
                this._estimateRepository
                    ? this._estimateRepository.findLatestByEmergencyRequestId(
                          request.id
                      )
                    : Promise.resolve(null),
                this._emergencyPaymentRepository.findLatestByEmergencyRequestId(
                    request.id
                ),
                this._repairRepository
                    ? this._repairRepository.findByEmergencyRequestId(request.id)
                    : Promise.resolve(null),
            ]);

            if (repair?.status === "completed") return "repair_completed";
            if (repair?.status === "in_progress") return "repair_in_progress";
            if (payment?.status === "paid") return "payment_paid";
            if (payment?.status === "processing") return "payment_processing";
            if (payment?.status === "pending") return "payment_pending";
            if (estimate?.status === "approved") return "estimate_approved";
            if (estimate?.status === "rejected") return "estimate_rejected";
            if (estimate?.status === "revised") return "estimate_revised";
            if (estimate?.status === "submitted") return "estimate_submitted";
            if (inspection?.status === "completed") return "inspection_completed";
            if (inspection?.status === "in_progress") return "inspection_in_progress";
            if (inspection?.status === "pending") return "inspection_pending";
        } catch {
            return baseStage;
        }

        return baseStage;
    }

    private mergeMonthlyExpenses(
        slots: MonthSlot[],
        scheduledBuckets: { monthKey: string; totalPaise: number }[],
        emergencyBuckets: { monthKey: string; totalPaise: number }[]
    ): MonthlyExpenseDTO[] {
        const scheduledMap = new Map<string, number>(
            scheduledBuckets.map((bucket) => [bucket.monthKey, bucket.totalPaise])
        );
        const emergencyMap = new Map<string, number>(
            emergencyBuckets.map((bucket) => [bucket.monthKey, bucket.totalPaise])
        );

        return slots.map((slot) => {
            const scheduledExpensesPaise = scheduledMap.get(slot.monthKey) ?? 0;
            const emergencyExpensesPaise = emergencyMap.get(slot.monthKey) ?? 0;

            return {
                monthKey: slot.monthKey,
                label: slot.label,
                scheduledExpensesPaise,
                emergencyExpensesPaise,
                settledExpensesPaise:
                    scheduledExpensesPaise + emergencyExpensesPaise,
            };
        });
    }

    private buildRecentActivity(input: {
        recentBookings: Booking[];
        lookupBookings: Booking[];
        recentEmergencies: EmergencyRequest[];
        lookupEmergencies: EmergencyRequest[];
        recentScheduledPayments: Payment[];
        recentEmergencyPayments: EmergencyPayment[];
        vehicleMap: Map<string, Vehicle>;
    }): DashboardActivityDTO[] {
        const bookingMap = new Map<string, Booking>();
        for (const booking of input.lookupBookings) {
            if (booking.id) {
                bookingMap.set(booking.id, booking);
            }
        }

        const emergencyMap = new Map<string, EmergencyRequest>();
        for (const emergency of input.lookupEmergencies) {
            if (emergency.id) {
                emergencyMap.set(emergency.id, emergency);
            }
        }

        const events: Array<{
            sortMs: number;
            dto: DashboardActivityDTO;
        }> = [];
        const seenIds = new Set<string>();

        const pushEvent = (sortDate: Date | undefined, dto: DashboardActivityDTO) => {
            if (!sortDate || Number.isNaN(sortDate.getTime()) || seenIds.has(dto.id)) {
                return;
            }
            seenIds.add(dto.id);
            events.push({
                sortMs: sortDate.getTime(),
                dto: {
                    ...dto,
                    occurredAt: sortDate.toISOString(),
                },
            });
        };

        for (const booking of input.recentBookings) {
            if (!booking.id) continue;
            const vehicle = input.vehicleMap.get(booking.vehicleId);
            const vehicleLabel = vehicle
                ? `${vehicle.brand} ${vehicle.model}`
                : "Registered Vehicle";

            pushEvent(booking.createdAt, {
                id: `booking_created:${booking.id}`,
                type: "scheduled_booking_created",
                title: "Scheduled booking created",
                subtitle: `${booking.serviceType} • ${vehicleLabel}`,
                occurredAt: "",
                navigationPath: `/user/bookings/${booking.id}`,
            });

            if (booking.status === "completed") {
                pushEvent(booking.completedAt, {
                    id: `booking_completed:${booking.id}`,
                    type: "scheduled_service_completed",
                    title: "Scheduled service completed",
                    subtitle: `${booking.serviceType} • ${vehicleLabel}`,
                    occurredAt: "",
                    navigationPath: `/user/bookings/${booking.id}`,
                });
            }
        }

        for (const emergency of input.recentEmergencies) {
            if (!emergency.id) continue;
            const vehicle = input.vehicleMap.get(emergency.vehicleId);
            const vehicleLabel = vehicle
                ? `${vehicle.brand} ${vehicle.model}`
                : "Registered Vehicle";

            pushEvent(emergency.createdAt, {
                id: `emergency_created:${emergency.id}`,
                type: "emergency_request_created",
                title: "Emergency request created",
                subtitle: `${emergency.issueTitle} • ${vehicleLabel}`,
                occurredAt: "",
                navigationPath: `/user/emergency-requests/${emergency.id}`,
            });

            if (emergency.status === "completed") {
                pushEvent(emergency.completedAt, {
                    id: `emergency_completed:${emergency.id}`,
                    type: "emergency_service_completed",
                    title: "Emergency service completed",
                    subtitle: `${emergency.issueTitle} • ${vehicleLabel}`,
                    occurredAt: "",
                    navigationPath: `/user/emergency-requests/${emergency.id}`,
                });
            }
        }

        for (const payment of input.recentScheduledPayments) {
            if (!payment.id) continue;
            const booking = bookingMap.get(payment.bookingId);
            const subtitle = booking
                ? `${booking.serviceType} (Scheduled)`
                : "Scheduled service payment";

            if (
                payment.paidAt &&
                ["paid", "refund_requested", "refund_pending", "refunded"].includes(
                    payment.status
                )
            ) {
                pushEvent(payment.paidAt, {
                    id: `scheduled_payment_paid:${payment.id}`,
                    type: "service_payment_succeeded",
                    title: "Service payment succeeded",
                    subtitle,
                    occurredAt: "",
                    amountPaise: payment.amountPaise,
                    currency: payment.currency,
                    navigationPath: `/user/bookings/${payment.bookingId}`,
                });
            }

            if (payment.status === "refunded" && payment.refundedAt) {
                pushEvent(payment.refundedAt, {
                    id: `scheduled_payment_refunded:${payment.id}`,
                    type: "refund_processed",
                    title: "Refund processed",
                    subtitle,
                    occurredAt: "",
                    amountPaise: payment.amountPaise,
                    currency: payment.currency,
                    navigationPath: `/user/bookings/${payment.bookingId}`,
                });
            }
        }

        for (const payment of input.recentEmergencyPayments) {
            if (!payment.id) continue;
            const emergency = emergencyMap.get(payment.emergencyRequestId);
            const subtitle = emergency
                ? `${emergency.issueTitle} (Emergency)`
                : "Emergency service payment";

            if (
                payment.paidAt &&
                ["paid", "refunded"].includes(payment.status)
            ) {
                pushEvent(payment.paidAt, {
                    id: `emergency_payment_paid:${payment.id}`,
                    type: "service_payment_succeeded",
                    title: "Service payment succeeded",
                    subtitle,
                    occurredAt: "",
                    amountPaise: payment.amountPaise,
                    currency: payment.currency,
                    navigationPath: `/user/emergency-requests/${payment.emergencyRequestId}`,
                });
            }

            if (payment.status === "refunded" && payment.refundedAt) {
                pushEvent(payment.refundedAt, {
                    id: `emergency_payment_refunded:${payment.id}`,
                    type: "refund_processed",
                    title: "Refund processed",
                    subtitle,
                    occurredAt: "",
                    amountPaise: payment.amountPaise,
                    currency: payment.currency,
                    navigationPath: `/user/emergency-requests/${payment.emergencyRequestId}`,
                });
            }
        }

        events.sort((a, b) => {
            if (b.sortMs !== a.sortMs) {
                return b.sortMs - a.sortMs;
            }
            return b.dto.id.localeCompare(a.dto.id);
        });

        return events.slice(0, RECENT_ACTIVITY_LIMIT).map((item) => item.dto);
    }
}
