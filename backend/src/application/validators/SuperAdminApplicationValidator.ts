import { normalizeRequiredBoundedText } from "../../domain/adminApplication/AdminApplication.ts";
import {
    ADMIN_REJECTION_REASON_MAX_LENGTH,
    ADMIN_REJECTION_REASON_MIN_LENGTH,
    isAdminApplicationStatus,
} from "../../domain/adminApplication/AdminApplicationStatus.ts";
import type {
    AdminApplicationReviewFilterStatus,
    AdminApplicationSortOrder,
} from "../../domain/repositories/IAdminApplicationRepository.ts";
import type { User } from "../../domain/User/entities/User.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.ts";
import type {
    RejectAdminApplicationInputDTO,
    SuperAdminApplicationListQueryDTO,
    SuperAdminApplicationSortField,
} from "../dtos/adminApplication/SuperAdminApplicationDtos.ts";
import { assertAccountStatusActive } from "../services/AdminApplicantEligibilityPolicy.ts";
import { translateAdminApplicationDomainError } from "./AdminApplicationValidator.ts";

export const SUPERADMIN_APPLICATIONS_DEFAULT_PAGE = 1;
export const SUPERADMIN_APPLICATIONS_DEFAULT_LIMIT = 10;
export const SUPERADMIN_APPLICATIONS_MAX_LIMIT = 100;
export const SUPERADMIN_APPLICATIONS_MAX_SEARCH_LENGTH = 100;

const ALLOWED_SORT_FIELDS: ReadonlySet<SuperAdminApplicationSortField> = new Set([
    "createdAt",
    "reviewedAt",
    "status",
    "fullName",
]);

function extractSingleQueryScalar(value: unknown): unknown {
    return Array.isArray(value) ? value[0] : value;
}

function parsePositiveIntInRange(
    rawValue: unknown,
    fallback: number,
    min: number,
    max: number,
    fieldName: string
): number {
    const scalar = extractSingleQueryScalar(rawValue);
    if (scalar === undefined || scalar === null || scalar === "") {
        return fallback;
    }

    const parsed = Number(String(scalar).trim());
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
        throw new BadRequest(
            `${fieldName} must be an integer between ${min} and ${max}`,
            "INVALID_PAGINATION"
        );
    }

    return parsed;
}

export function assertSuperAdminReviewerAccount(user: User | null): User {
    const activeUser = assertAccountStatusActive(user);

    if (
        !activeUser.roles.includes("superadmin") ||
        activeUser.activeRole !== "superadmin"
    ) {
        throw new ForbiddenError(
            "Only an active Super Admin may review Admin applications",
            "SUPERADMIN_ROLE_REQUIRED"
        );
    }

    return activeUser;
}

export function validateSuperAdminApplicationListQuery(
    rawQuery: unknown
): SuperAdminApplicationListQueryDTO {
    const query =
        typeof rawQuery === "object" && rawQuery !== null && !Array.isArray(rawQuery)
            ? (rawQuery as Record<string, unknown>)
            : {};

    const page = parsePositiveIntInRange(
        query.page,
        SUPERADMIN_APPLICATIONS_DEFAULT_PAGE,
        1,
        10_000,
        "page"
    );

    const limit = parsePositiveIntInRange(
        query.limit,
        SUPERADMIN_APPLICATIONS_DEFAULT_LIMIT,
        1,
        SUPERADMIN_APPLICATIONS_MAX_LIMIT,
        "limit"
    );

    const rawStatus = extractSingleQueryScalar(query.status);
    let status: AdminApplicationReviewFilterStatus = "all";
    if (rawStatus !== undefined && rawStatus !== null && String(rawStatus).trim() !== "") {
        const normalizedStatus = String(rawStatus).trim().toLowerCase();
        if (normalizedStatus === "all") {
            status = "all";
        } else if (isAdminApplicationStatus(normalizedStatus)) {
            status = normalizedStatus;
        } else {
            throw new BadRequest(
                "Invalid application status filter",
                "INVALID_APPLICATION_STATUS_FILTER"
            );
        }
    }

    const rawSearch = extractSingleQueryScalar(query.search);
    let search: string | undefined;
    if (rawSearch !== undefined && rawSearch !== null) {
        if (typeof rawSearch !== "string") {
            throw new BadRequest(
                "search must be a string",
                "INVALID_SEARCH_QUERY"
            );
        }
        const trimmedSearch = rawSearch.trim();
        if (trimmedSearch.length > SUPERADMIN_APPLICATIONS_MAX_SEARCH_LENGTH) {
            throw new BadRequest(
                `search must not exceed ${SUPERADMIN_APPLICATIONS_MAX_SEARCH_LENGTH} characters`,
                "INVALID_SEARCH_QUERY"
            );
        }
        if (trimmedSearch.length > 0) {
            search = trimmedSearch;
        }
    }

    const rawSortBy = extractSingleQueryScalar(query.sortBy);
    let sortBy: SuperAdminApplicationSortField = "createdAt";
    if (rawSortBy !== undefined && rawSortBy !== null && String(rawSortBy).trim() !== "") {
        const candidate = String(rawSortBy).trim() as SuperAdminApplicationSortField;
        if (!ALLOWED_SORT_FIELDS.has(candidate)) {
            throw new BadRequest(
                "Unsupported sortBy field. Allowed fields: createdAt, reviewedAt, status, fullName",
                "INVALID_SORT_FIELD"
            );
        }
        sortBy = candidate;
    }

    const rawSortOrder = extractSingleQueryScalar(query.sortOrder);
    let sortOrder: AdminApplicationSortOrder = "desc";
    if (
        rawSortOrder !== undefined &&
        rawSortOrder !== null &&
        String(rawSortOrder).trim() !== ""
    ) {
        const candidate = String(rawSortOrder).trim().toLowerCase();
        if (candidate !== "asc" && candidate !== "desc") {
            throw new BadRequest(
                "sortOrder must be 'asc' or 'desc'",
                "INVALID_SORT_ORDER"
            );
        }
        sortOrder = candidate;
    }

    return {
        page,
        limit,
        ...(search !== undefined ? { search } : {}),
        status,
        sortBy,
        sortOrder,
    };
}

export function validateSuperAdminHistoryPaginationQuery(
    rawPage: unknown,
    rawLimit: unknown
): { page: number; limit: number } {
    const page = parsePositiveIntInRange(
        rawPage,
        SUPERADMIN_APPLICATIONS_DEFAULT_PAGE,
        1,
        10_000,
        "page"
    );
    const limit = parsePositiveIntInRange(
        rawLimit,
        SUPERADMIN_APPLICATIONS_DEFAULT_LIMIT,
        1,
        SUPERADMIN_APPLICATIONS_MAX_LIMIT,
        "limit"
    );

    return { page, limit };
}

export function validateRejectAdminApplicationInput(
    rawBody: unknown
): RejectAdminApplicationInputDTO {
    if (
        typeof rawBody !== "object" ||
        rawBody === null ||
        Array.isArray(rawBody)
    ) {
        throw new BadRequest(
            "Rejection request payload must be a JSON object",
            "INVALID_REJECTION_REASON"
        );
    }

    const body = rawBody as Record<string, unknown>;
    try {
        const reason = normalizeRequiredBoundedText(
            body.reason,
            "Rejection reason",
            ADMIN_REJECTION_REASON_MIN_LENGTH,
            ADMIN_REJECTION_REASON_MAX_LENGTH,
            "INVALID_REJECTION_REASON"
        );
        return { reason };
    } catch (error: unknown) {
        translateAdminApplicationDomainError(error);
    }
}

