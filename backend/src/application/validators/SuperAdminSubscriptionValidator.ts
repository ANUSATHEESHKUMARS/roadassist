import {
    ADMIN_SUBSCRIPTION_PAYMENT_STATUSES,
    ADMIN_SUBSCRIPTION_PURCHASE_TYPES,
    type AdminSubscriptionPaymentStatus,
    type AdminSubscriptionPurchaseType,
} from "../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import { normalizeRequiredBoundedText } from "../../domain/adminApplication/AdminApplication.ts";
import { DomainError } from "../../domain/errors/DomainError.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    getIndiaDateRangeForDayKeys,
    isValidDateKey,
    parseIndiaDateKeyToDate,
} from "../../shared/utils/timezone.js";
import type {
    AdminSubscriptionFilterStatus,
    SuperAdminAdminActionInputDTO,
    SuperAdminAdminListQueryDTO,
    SuperAdminPaymentFilterPurchaseType,
    SuperAdminPaymentFilterStatus,
    SuperAdminSubscriptionPaymentListQueryDTO,
} from "../dtos/superadmin/SuperAdminSubscriptionDtos.ts";

export const SUPERADMIN_DEFAULT_PAGE = 1;
export const SUPERADMIN_DEFAULT_LIMIT = 10;
export const SUPERADMIN_MAX_LIMIT = 50;
export const SUPERADMIN_MAX_SEARCH_LENGTH = 100;
export const ADMIN_ACTION_REASON_MIN_LENGTH = 5;
export const ADMIN_ACTION_REASON_MAX_LENGTH = 500;

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const ALLOWED_ADMIN_FILTER_STATUSES: ReadonlySet<AdminSubscriptionFilterStatus> =
    new Set([
        "all",
        "active_paid",
        "expired_paid",
        "grandfathered",
        "suspended",
        "blocked",
        "missing_subscription",
    ]);

const ALLOWED_PAYMENT_STATUSES: ReadonlySet<AdminSubscriptionPaymentStatus> =
    new Set(ADMIN_SUBSCRIPTION_PAYMENT_STATUSES);

const ALLOWED_PURCHASE_TYPES: ReadonlySet<AdminSubscriptionPurchaseType> =
    new Set(ADMIN_SUBSCRIPTION_PURCHASE_TYPES);

function extractScalar(value: unknown): unknown {
    return Array.isArray(value) ? value[0] : value;
}

function parsePositiveIntInRange(
    rawValue: unknown,
    fallback: number,
    min: number,
    max: number,
    fieldName: string
): number {
    const scalar = extractScalar(rawValue);
    if (scalar === undefined || scalar === null || String(scalar).trim() === "") {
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

function parseOptionalSearch(rawValue: unknown): string | undefined {
    const scalar = extractScalar(rawValue);
    if (scalar === undefined || scalar === null) {
        return undefined;
    }
    if (typeof scalar !== "string") {
        throw new BadRequest("search must be a string", "INVALID_SEARCH_QUERY");
    }
    const trimmed = scalar.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.length > SUPERADMIN_MAX_SEARCH_LENGTH) {
        throw new BadRequest(
            `search must not exceed ${SUPERADMIN_MAX_SEARCH_LENGTH} characters`,
            "INVALID_SEARCH_QUERY"
        );
    }
    return trimmed;
}

function parseOptionalObjectId(
    rawValue: unknown,
    fieldName: string,
    errorCode: string
): string | undefined {
    const scalar = extractScalar(rawValue);
    if (scalar === undefined || scalar === null || String(scalar).trim() === "") {
        return undefined;
    }
    if (typeof scalar !== "string" || !OBJECT_ID_REGEX.test(scalar.trim())) {
        throw new BadRequest(`Invalid ${fieldName}`, errorCode);
    }
    return scalar.trim();
}

function parseBoundaryDate(raw: unknown, bound: "from" | "to"): Date | undefined {
    const scalar = extractScalar(raw);
    if (scalar === undefined || scalar === null || String(scalar).trim() === "") {
        return undefined;
    }
    if (typeof scalar !== "string") {
        throw new BadRequest(
            `Invalid ${bound === "from" ? "fromDate" : "toDate"} filter`,
            "INVALID_DATE_FILTER"
        );
    }
    const trimmed = scalar.trim();
    if (isValidDateKey(trimmed)) {
        return bound === "from"
            ? parseIndiaDateKeyToDate(trimmed)
            : getIndiaDateRangeForDayKeys(trimmed, trimmed).endOfRange;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
        throw new BadRequest(
            `Invalid ${bound === "from" ? "fromDate" : "toDate"} filter`,
            "INVALID_DATE_FILTER"
        );
    }
    return parsed;
}

export function validateSuperAdminTargetId(
    rawId: unknown,
    fieldLabel: string,
    errorCode: string
): string {
    if (typeof rawId !== "string" || !OBJECT_ID_REGEX.test(rawId.trim())) {
        throw new BadRequest(`Invalid ${fieldLabel}`, errorCode);
    }
    return rawId.trim();
}

export function validateSuperAdminAdminListQuery(
    rawQuery: unknown
): SuperAdminAdminListQueryDTO {
    const query =
        typeof rawQuery === "object" && rawQuery !== null && !Array.isArray(rawQuery)
            ? (rawQuery as Record<string, unknown>)
            : {};

    const page = parsePositiveIntInRange(
        query.page,
        SUPERADMIN_DEFAULT_PAGE,
        1,
        10_000,
        "page"
    );
    const limit = parsePositiveIntInRange(
        query.limit,
        SUPERADMIN_DEFAULT_LIMIT,
        1,
        SUPERADMIN_MAX_LIMIT,
        "limit"
    );
    const search = parseOptionalSearch(query.search);
    const planId = parseOptionalObjectId(
        query.planId,
        "subscription plan ID filter",
        "INVALID_PLAN_ID"
    );

    const rawStatus = extractScalar(query.status);
    let status: AdminSubscriptionFilterStatus = "all";
    if (
        rawStatus !== undefined &&
        rawStatus !== null &&
        String(rawStatus).trim() !== ""
    ) {
        const normalized = String(rawStatus)
            .trim()
            .toLowerCase() as AdminSubscriptionFilterStatus;
        if (!ALLOWED_ADMIN_FILTER_STATUSES.has(normalized)) {
            throw new BadRequest(
                "Invalid Admin status filter",
                "INVALID_ADMIN_STATUS_FILTER"
            );
        }
        status = normalized;
    }

    return {
        page,
        limit,
        status,
        ...(search !== undefined ? { search } : {}),
        ...(planId !== undefined ? { planId } : {}),
    };
}

export function validateSuperAdminPaymentListQuery(
    rawQuery: unknown
): SuperAdminSubscriptionPaymentListQueryDTO {
    const query =
        typeof rawQuery === "object" && rawQuery !== null && !Array.isArray(rawQuery)
            ? (rawQuery as Record<string, unknown>)
            : {};

    const page = parsePositiveIntInRange(
        query.page,
        SUPERADMIN_DEFAULT_PAGE,
        1,
        10_000,
        "page"
    );
    const limit = parsePositiveIntInRange(
        query.limit,
        SUPERADMIN_DEFAULT_LIMIT,
        1,
        SUPERADMIN_MAX_LIMIT,
        "limit"
    );
    const search = parseOptionalSearch(query.search);
    const planId = parseOptionalObjectId(
        query.planId,
        "planId",
        "INVALID_PLAN_ID"
    );
    const userId = parseOptionalObjectId(
        query.userId,
        "userId",
        "INVALID_USER_ID"
    );

    const rawStatus = extractScalar(query.status);
    let status: SuperAdminPaymentFilterStatus = "all";
    if (
        rawStatus !== undefined &&
        rawStatus !== null &&
        String(rawStatus).trim() !== ""
    ) {
        const normalized = String(rawStatus).trim().toLowerCase();
        if (normalized === "all") {
            status = "all";
        } else if (
            ALLOWED_PAYMENT_STATUSES.has(
                normalized as AdminSubscriptionPaymentStatus
            )
        ) {
            status = normalized as AdminSubscriptionPaymentStatus;
        } else {
            throw new BadRequest(
                "Invalid subscription payment status filter",
                "INVALID_PAYMENT_STATUS_FILTER"
            );
        }
    }

    const rawPurchaseType = extractScalar(query.purchaseType);
    let purchaseType: SuperAdminPaymentFilterPurchaseType = "all";
    if (
        rawPurchaseType !== undefined &&
        rawPurchaseType !== null &&
        String(rawPurchaseType).trim() !== ""
    ) {
        const normalized = String(rawPurchaseType).trim().toLowerCase();
        if (normalized === "all") {
            purchaseType = "all";
        } else if (
            ALLOWED_PURCHASE_TYPES.has(
                normalized as AdminSubscriptionPurchaseType
            )
        ) {
            purchaseType = normalized as AdminSubscriptionPurchaseType;
        } else {
            throw new BadRequest(
                "Invalid subscription purchaseType filter",
                "INVALID_PURCHASE_TYPE_FILTER"
            );
        }
    }

    const rawRecon = extractScalar(query.requiresReconciliation);
    let requiresReconciliation: boolean | undefined;
    if (
        rawRecon !== undefined &&
        rawRecon !== null &&
        String(rawRecon).trim() !== ""
    ) {
        const str = String(rawRecon).trim().toLowerCase();
        if (str === "true" || str === "1") {
            requiresReconciliation = true;
        } else if (str === "false" || str === "0") {
            requiresReconciliation = false;
        } else {
            throw new BadRequest(
                "requiresReconciliation must be true or false",
                "INVALID_RECONCILIATION_FILTER"
            );
        }
    }

    const fromDate = parseBoundaryDate(query.fromDate, "from");
    const toDate = parseBoundaryDate(query.toDate, "to");
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
        throw new BadRequest(
            "fromDate cannot be later than toDate",
            "INVALID_DATE_RANGE"
        );
    }

    return {
        page,
        limit,
        status,
        purchaseType,
        ...(search !== undefined ? { search } : {}),
        ...(planId !== undefined ? { planId } : {}),
        ...(userId !== undefined ? { userId } : {}),
        ...(requiresReconciliation !== undefined
            ? { requiresReconciliation }
            : {}),
        ...(fromDate !== undefined ? { fromDate } : {}),
        ...(toDate !== undefined ? { toDate } : {}),
    };
}

export function validateAdminSuspensionActionInput(
    rawInput: unknown,
    mode: "suspend" | "restore"
): SuperAdminAdminActionInputDTO {
    if (
        typeof rawInput !== "object" ||
        rawInput === null ||
        Array.isArray(rawInput)
    ) {
        throw new BadRequest(
            `${mode === "suspend" ? "Suspension" : "Restoration"} payload must be a JSON object`,
            mode === "suspend"
                ? "INVALID_SUSPENSION_REASON"
                : "INVALID_RESTORATION_REASON"
        );
    }

    const record = rawInput as Record<string, unknown>;
    const allowedFields = new Set(["reason"]);
    for (const key of Object.keys(record)) {
        if (!allowedFields.has(key)) {
            throw new BadRequest(
                `Field '${key}' is not permitted in Admin ${mode} payload`,
                "UNSUPPORTED_ACTION_FIELD"
            );
        }
    }

    const label = mode === "suspend" ? "Suspension reason" : "Restoration reason";
    const errorCode =
        mode === "suspend"
            ? "INVALID_SUSPENSION_REASON"
            : "INVALID_RESTORATION_REASON";

    try {
        const reason = normalizeRequiredBoundedText(
            record.reason,
            label,
            ADMIN_ACTION_REASON_MIN_LENGTH,
            ADMIN_ACTION_REASON_MAX_LENGTH,
            errorCode
        );
        return { reason };
    } catch (error: unknown) {
        if (error instanceof DomainError) {
            throw new BadRequest(error.message, error.code);
        }
        throw error;
    }
}

