import type { EmergencyRequestStatus } from "../../domain/User/entities/EmergencyRequest.js";
import type { BookingStatus } from "../../domain/User/Types/BookingTypes.js";
import type {
    AdminJobSortOption,
    AdminJobType,
} from "../../domain/repositories/admin/IAdminJobMonitoringRepository.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    getIndiaDateRangeForDayKeys,
    getIndiaDayRange,
    isValidDateKey,
    parseIndiaDateKeyToDate,
} from "../../shared/utils/timezone.js";
import type { AdminJobQueryDto } from "../dtos/admin/AdminJobDtos.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const MAX_SEARCH_LENGTH = 100;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const EMERGENCY_STATUS_SET: ReadonlySet<EmergencyRequestStatus> = new Set([
    "pending",
    "searching",
    "assigned",
    "on_the_way",
    "arrived",
    "cancelled",
    "completed",
]);

const BOOKING_STATUS_SET: ReadonlySet<BookingStatus> = new Set([
    "pending",
    "pending_payment",
    "accepted",
    "rejected",
    "confirmed",
    "in_progress",
    "completed",
    "cancelled",
    "expired",
]);

const ALLOWED_PAYMENT_STATUS_SET: ReadonlySet<string> = new Set([
    "unpaid",
    "created",
    "pending",
    "processing",
    "paid",
    "failed",
    "requires_reconciliation",
    "refund_requested",
    "refund_pending",
    "refunded",
]);

const ALLOWED_JOB_TYPES: ReadonlySet<AdminJobType> = new Set([
    "all",
    "emergency",
    "scheduled",
]);

const ALLOWED_SORTS: ReadonlySet<AdminJobSortOption> = new Set([
    "newest",
    "oldest",
    "scheduled",
]);

export interface NormalizedAdminJobQuery {
    jobType: AdminJobType;
    emergencyStatuses?: EmergencyRequestStatus[];
    scheduledStatuses?: BookingStatus[];
    paymentStatus?: string;
    search?: string;
    fromDate?: Date;
    toDate?: Date;
    page: number;
    limit: number;
    sort: AdminJobSortOption;
}

function parsePositiveInt(
    raw: unknown,
    fieldLabel: string,
    defaultValue: number,
    maxValue?: number
): number {
    if (raw === undefined || raw === null || raw === "") {
        return defaultValue;
    }
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new BadRequest(
            `${fieldLabel} must be a positive integer`,
            "INVALID_ADMIN_JOB_QUERY"
        );
    }
    if (maxValue !== undefined && parsed > maxValue) {
        return maxValue;
    }
    return parsed;
}

export class AdminJobQueryValidator {
    static parseRawQuery(raw: Record<string, unknown>): AdminJobQueryDto {
        const result: AdminJobQueryDto = {};

        if (raw.jobType !== undefined && raw.jobType !== "") {
            result.jobType = String(raw.jobType) as AdminJobType;
        }
        if (raw.status !== undefined && raw.status !== "") {
            result.status = String(raw.status);
        }
        if (raw.paymentStatus !== undefined && raw.paymentStatus !== "") {
            result.paymentStatus = String(raw.paymentStatus);
        }
        if (raw.search !== undefined && raw.search !== "") {
            result.search = String(raw.search);
        }
        if (raw.fromDate !== undefined && raw.fromDate !== "") {
            result.fromDate = String(raw.fromDate);
        }
        if (raw.toDate !== undefined && raw.toDate !== "") {
            result.toDate = String(raw.toDate);
        }
        if (raw.page !== undefined && raw.page !== "") {
            result.page = Number(raw.page);
        }
        if (raw.limit !== undefined && raw.limit !== "") {
            result.limit = Number(raw.limit);
        }
        if (raw.sort !== undefined && raw.sort !== "") {
            result.sort = String(raw.sort) as AdminJobSortOption;
        }

        return result;
    }

    static validateAndNormalize(query: AdminJobQueryDto = {}): NormalizedAdminJobQuery {
        const jobTypeRaw = (query.jobType ?? "all").trim().toLowerCase() as AdminJobType;
        if (!ALLOWED_JOB_TYPES.has(jobTypeRaw)) {
            throw new BadRequest(
                "Invalid jobType. Allowed values: all, emergency, scheduled",
                "INVALID_JOB_TYPE"
            );
        }

        const sortRaw = (query.sort ?? "newest").trim().toLowerCase() as AdminJobSortOption;
        if (!ALLOWED_SORTS.has(sortRaw)) {
            throw new BadRequest(
                "Invalid sort. Allowed values: newest, oldest, scheduled",
                "INVALID_JOB_SORT"
            );
        }

        let emergencyStatuses: EmergencyRequestStatus[] | undefined;
        let scheduledStatuses: BookingStatus[] | undefined;

        if (query.status !== undefined && query.status.trim() !== "") {
            const rawTokens = query.status
                .split(",")
                .map((token) => token.trim().toLowerCase())
                .filter(Boolean);

            if (rawTokens.length > 0 && !(rawTokens.length === 1 && rawTokens[0] === "all")) {
                const emMatches: EmergencyRequestStatus[] = [];
                const bkMatches: BookingStatus[] = [];

                for (const token of rawTokens) {
                    const isEmergencyStatus = EMERGENCY_STATUS_SET.has(
                        token as EmergencyRequestStatus
                    );
                    const isBookingStatus = BOOKING_STATUS_SET.has(
                        token as BookingStatus
                    );

                    if (jobTypeRaw === "emergency") {
                        if (!isEmergencyStatus) {
                            throw new BadRequest(
                                `Invalid emergency status filter: ${token}`,
                                "INVALID_JOB_STATUS"
                            );
                        }
                        emMatches.push(token as EmergencyRequestStatus);
                    } else if (jobTypeRaw === "scheduled") {
                        if (!isBookingStatus) {
                            throw new BadRequest(
                                `Invalid scheduled booking status filter: ${token}`,
                                "INVALID_JOB_STATUS"
                            );
                        }
                        bkMatches.push(token as BookingStatus);
                    } else {
                        if (!isEmergencyStatus && !isBookingStatus) {
                            throw new BadRequest(
                                `Invalid status filter: ${token}`,
                                "INVALID_JOB_STATUS"
                            );
                        }
                        if (isEmergencyStatus) {
                            emMatches.push(token as EmergencyRequestStatus);
                        }
                        if (isBookingStatus) {
                            bkMatches.push(token as BookingStatus);
                        }
                    }
                }

                if (jobTypeRaw === "emergency") {
                    emergencyStatuses = Array.from(new Set(emMatches));
                } else if (jobTypeRaw === "scheduled") {
                    scheduledStatuses = Array.from(new Set(bkMatches));
                } else {
                    emergencyStatuses = Array.from(new Set(emMatches));
                    scheduledStatuses = Array.from(new Set(bkMatches));
                }
            }
        }

        let paymentStatus: string | undefined;
        if (query.paymentStatus !== undefined && query.paymentStatus.trim() !== "") {
            const normalizedPayment = query.paymentStatus.trim().toLowerCase();
            if (normalizedPayment !== "all") {
                if (!ALLOWED_PAYMENT_STATUS_SET.has(normalizedPayment)) {
                    throw new BadRequest(
                        `Invalid paymentStatus filter: ${query.paymentStatus}`,
                        "INVALID_PAYMENT_STATUS_FILTER"
                    );
                }
                paymentStatus = normalizedPayment;
            }
        }

        let search: string | undefined;
        if (query.search !== undefined) {
            const trimmed = query.search.trim();
            if (trimmed.length > MAX_SEARCH_LENGTH) {
                throw new BadRequest(
                    `Search query cannot exceed ${MAX_SEARCH_LENGTH} characters`,
                    "INVALID_JOB_SEARCH"
                );
            }
            if (trimmed.length > 0) {
                search = trimmed;
            }
        }

        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (query.fromDate && query.toDate) {
            if (!isValidDateKey(query.fromDate) || !isValidDateKey(query.toDate)) {
                throw new BadRequest(
                    "Invalid date filter. Use YYYY-MM-DD",
                    "INVALID_DATE_RANGE"
                );
            }
            const range = getIndiaDateRangeForDayKeys(query.fromDate, query.toDate);
            if (range.startOfRange.getTime() >= range.endOfRange.getTime()) {
                throw new BadRequest(
                    "fromDate cannot be after toDate",
                    "INVALID_DATE_RANGE"
                );
            }
            fromDate = range.startOfRange;
            toDate = range.endOfRange;
        } else if (query.fromDate) {
            if (!isValidDateKey(query.fromDate)) {
                throw new BadRequest(
                    "Invalid fromDate. Use YYYY-MM-DD",
                    "INVALID_DATE_RANGE"
                );
            }
            fromDate = parseIndiaDateKeyToDate(query.fromDate);
        } else if (query.toDate) {
            if (!isValidDateKey(query.toDate)) {
                throw new BadRequest(
                    "Invalid toDate. Use YYYY-MM-DD",
                    "INVALID_DATE_RANGE"
                );
            }
            toDate = getIndiaDayRange(parseIndiaDateKeyToDate(query.toDate)).endOfDay;
        }

        const page = parsePositiveInt(query.page, "page", DEFAULT_PAGE);
        const limit = parsePositiveInt(query.limit, "limit", DEFAULT_LIMIT, MAX_LIMIT);

        return {
            jobType: jobTypeRaw,
            ...(emergencyStatuses !== undefined ? { emergencyStatuses } : {}),
            ...(scheduledStatuses !== undefined ? { scheduledStatuses } : {}),
            ...(paymentStatus !== undefined ? { paymentStatus } : {}),
            ...(search !== undefined ? { search } : {}),
            ...(fromDate !== undefined ? { fromDate } : {}),
            ...(toDate !== undefined ? { toDate } : {}),
            page,
            limit,
            sort: sortRaw,
        };
    }

    static validateJobTypeParam(rawJobType: string): "emergency" | "scheduled" {
        const normalized = typeof rawJobType === "string" ? rawJobType.trim().toLowerCase() : "";
        if (normalized !== "emergency" && normalized !== "scheduled") {
            throw new BadRequest(
                "Invalid jobType path parameter. Expected 'emergency' or 'scheduled'",
                "INVALID_JOB_TYPE"
            );
        }
        return normalized;
    }

    static validateObjectId(rawId: string, label: string): string {
        const trimmed = typeof rawId === "string" ? rawId.trim() : "";
        if (!OBJECT_ID_REGEX.test(trimmed)) {
            throw new BadRequest(`Invalid ${label} ID`, "INVALID_JOB_ID");
        }
        return trimmed;
    }
}

