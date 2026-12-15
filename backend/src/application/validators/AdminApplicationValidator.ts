import {
    ADMIN_ADDRESS_MAX_LENGTH,
    ADMIN_ADDRESS_MIN_LENGTH,
    ADMIN_EXPERIENCE_MAX_LENGTH,
    ADMIN_MOTIVATION_MAX_LENGTH,
    ADMIN_MOTIVATION_MIN_LENGTH,
    ADMIN_OCCUPATION_MAX_LENGTH,
    ADMIN_OCCUPATION_MIN_LENGTH,
    normalizeOptionalBoundedText,
    normalizeRequiredBoundedText,
} from "../../domain/adminApplication/AdminApplication.ts";
import {
    isAdminIdentityDocumentType,
    type AdminIdentityDocumentType,
} from "../../domain/adminApplication/AdminApplicationStatus.ts";
import { DomainError } from "../../domain/errors/DomainError.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.ts";
import {
    ADMIN_APPLICATION_HISTORY_DEFAULT_LIMIT,
    ADMIN_APPLICATION_HISTORY_DEFAULT_PAGE,
    ADMIN_APPLICATION_HISTORY_MAX_LIMIT,
} from "../constants/adminApplicationConfig.ts";
import type { SubmitAdminApplicationDTO } from "../dtos/adminApplication/AdminApplicationDtos.ts";
import { HttpStatusCode } from "../enum/httpCodes.ts";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const SUBMIT_ALLOWED_FIELDS: ReadonlySet<string> = new Set([
    "address",
    "occupation",
    "managementExperience",
    "motivation",
    "identityDocumentId",
    "identityDocumentType",
    "termsAccepted",
    "termsVersion",
]);

const SUBMIT_PROTECTED_FIELDS: ReadonlySet<string> = new Set([
    "id",
    "_id",
    "userId",
    "status",
    "reviewedBy",
    "reviewedAt",
    "rejectionReason",
    "withdrawnAt",
    "createdAt",
    "updatedAt",
    "roles",
    "activeRole",
    "subscriptionStatus",
    "storageKey",
    "bucket",
    "termsAcceptedAt",
    "fullName",
    "email",
    "phoneNumber",
]);

export function translateAdminApplicationDomainError(error: unknown): never {
    if (error instanceof DomainError) {
        if (error.code === "IDENTITY_DOCUMENT_ALREADY_ATTACHED") {
            throw new AppError(
                error.message,
                HttpStatusCode.CONFILCT,
                error.code
            );
        }
        if (error.code === "ADMIN_APPLICATION_NOT_PENDING") {
            throw new AppError(
                error.message,
                HttpStatusCode.CONFILCT,
                error.code
            );
        }
        if (error.code === "IDENTITY_DOCUMENT_TOO_LARGE") {
            throw new AppError(error.message, 413, error.code);
        }
        if (error.code === "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE") {
            throw new AppError(error.message, 415, error.code);
        }
        if (error.code === "ADMIN_APPLICANT_NOT_ELIGIBLE") {
            throw new ForbiddenError(error.message, error.code);
        }
        throw new BadRequest(error.message, error.code);
    }

    throw error;
}

export function validateApplicationObjectId(
    rawId: unknown,
    fieldLabel = "application ID",
    errorCode = "INVALID_APPLICATION_ID"
): string {
    if (typeof rawId !== "string" || !OBJECT_ID_REGEX.test(rawId.trim())) {
        throw new BadRequest(`Invalid ${fieldLabel}`, errorCode);
    }

    return rawId.trim();
}

export function validateIdentityDocumentTypeInput(
    rawDocumentType: unknown
): AdminIdentityDocumentType {
    if (!isAdminIdentityDocumentType(rawDocumentType)) {
        throw new BadRequest(
            "Unsupported identity document type. Allowed types: driving_license, voter_id, passport",
            "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
        );
    }

    return rawDocumentType;
}

export function validateSubmitAdminApplicationInput(
    rawInput: unknown
): SubmitAdminApplicationDTO {
    if (
        typeof rawInput !== "object" ||
        rawInput === null ||
        Array.isArray(rawInput)
    ) {
        throw new BadRequest("Application payload must be a JSON object");
    }

    const record = rawInput as Record<string, unknown>;

    for (const key of Object.keys(record)) {
        if (SUBMIT_PROTECTED_FIELDS.has(key)) {
            throw new BadRequest(
                `Field '${key}' is server-controlled and cannot be submitted`,
                "FORBIDDEN_APPLICATION_FIELD"
            );
        }
        if (!SUBMIT_ALLOWED_FIELDS.has(key)) {
            throw new BadRequest(
                `Unsupported field '${key}' in Admin application payload`,
                "UNSUPPORTED_APPLICATION_FIELD"
            );
        }
    }

    if (record.termsAccepted !== true) {
        throw new BadRequest(
            "Explicit terms and conditions acceptance (termsAccepted: true) is required",
            "ADMIN_TERMS_NOT_ACCEPTED"
        );
    }

    const termsVersion =
        typeof record.termsVersion === "string"
            ? record.termsVersion.trim()
            : "";
    if (!termsVersion || termsVersion.length > 100) {
        throw new BadRequest(
            "Accepted terms version is required",
            "ADMIN_TERMS_NOT_ACCEPTED"
        );
    }

    const identityDocumentId = validateApplicationObjectId(
        record.identityDocumentId,
        "identity document reference",
        "INVALID_IDENTITY_DOCUMENT"
    );

    let identityDocumentType: AdminIdentityDocumentType | undefined;
    if (record.identityDocumentType !== undefined) {
        identityDocumentType = validateIdentityDocumentTypeInput(
            record.identityDocumentType
        );
    }

    try {
        const address = normalizeRequiredBoundedText(
            record.address,
            "Residential address",
            ADMIN_ADDRESS_MIN_LENGTH,
            ADMIN_ADDRESS_MAX_LENGTH
        );
        const occupation = normalizeRequiredBoundedText(
            record.occupation,
            "Current occupation",
            ADMIN_OCCUPATION_MIN_LENGTH,
            ADMIN_OCCUPATION_MAX_LENGTH
        );
        const managementExperience = normalizeOptionalBoundedText(
            record.managementExperience,
            "Previous management experience",
            ADMIN_EXPERIENCE_MAX_LENGTH
        );
        const motivation = normalizeRequiredBoundedText(
            record.motivation,
            "Motivation",
            ADMIN_MOTIVATION_MIN_LENGTH,
            ADMIN_MOTIVATION_MAX_LENGTH
        );

        return {
            address,
            occupation,
            ...(managementExperience !== undefined
                ? { managementExperience }
                : {}),
            motivation,
            identityDocumentId,
            ...(identityDocumentType !== undefined
                ? { identityDocumentType }
                : {}),
            termsAccepted: true,
            termsVersion,
        };
    } catch (error: unknown) {
        translateAdminApplicationDomainError(error);
    }
}

export function validateHistoryPaginationQuery(
    rawPage: unknown,
    rawLimit: unknown
): { page: number; limit: number } {
    const page = parsePositiveQueryNumber(
        rawPage,
        ADMIN_APPLICATION_HISTORY_DEFAULT_PAGE,
        Number.MAX_SAFE_INTEGER,
        "page"
    );
    const limit = parsePositiveQueryNumber(
        rawLimit,
        ADMIN_APPLICATION_HISTORY_DEFAULT_LIMIT,
        ADMIN_APPLICATION_HISTORY_MAX_LIMIT,
        "limit"
    );

    return { page, limit };
}

function parsePositiveQueryNumber(
    rawValue: unknown,
    defaultValue: number,
    maxValue: number,
    fieldName: string
): number {
    if (rawValue === undefined || rawValue === null || rawValue === "") {
        return defaultValue;
    }

    const single = Array.isArray(rawValue) ? rawValue[0] : rawValue;
    const parsed =
        typeof single === "number"
            ? single
            : typeof single === "string"
              ? Number(single.trim())
              : Number.NaN;

    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new BadRequest(
            `${fieldName} must be a positive integer`,
            "INVALID_PAGINATION"
        );
    }

    return Math.min(parsed, maxValue);
}

