import {
    assertValidDurationDays,
    assertValidIsActive,
    assertValidPlanCurrency,
    assertValidPricePaise,
    normalizePlanCode,
    normalizePlanDescription,
    normalizePlanName,
} from "../../domain/adminSubscription/AdminSubscriptionPlan.js";
import { DomainError } from "../../domain/errors/DomainError.js";
import { AppError } from "../../shared/errors/AppError.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { HttpStatusCode } from "../enum/httpCodes.js";
import type {
    CreateAdminSubscriptionPlanDTO,
    UpdateAdminSubscriptionPlanDTO,
    UpdateAdminSubscriptionPlanStatusDTO,
} from "../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const CREATE_ALLOWED_FIELDS: ReadonlySet<string> = new Set([
    "code",
    "name",
    "description",
    "pricePaise",
    "currency",
    "durationDays",
    "isActive",
]);

const CREATE_FORBIDDEN_FIELDS: ReadonlySet<string> = new Set([
    "id",
    "_id",
    "createdBy",
    "createdAt",
    "updatedAt",
]);

const UPDATE_ALLOWED_FIELDS: ReadonlySet<string> = new Set([
    "name",
    "description",
    "pricePaise",
    "durationDays",
]);

const UPDATE_IMMUTABLE_FIELDS: ReadonlySet<string> = new Set([
    "id",
    "_id",
    "code",
    "currency",
    "createdBy",
    "createdAt",
    "updatedAt",
    "isActive",
]);

const STATUS_ALLOWED_FIELDS: ReadonlySet<string> = new Set(["isActive"]);

function assertPlainRecord(
    rawInput: unknown,
    contextLabel: string
): Record<string, unknown> {
    if (
        typeof rawInput !== "object" ||
        rawInput === null ||
        Array.isArray(rawInput)
    ) {
        throw new BadRequest(`${contextLabel} must be a JSON object`);
    }

    return rawInput as Record<string, unknown>;
}

export function translatePlanDomainError(error: unknown): never {
    if (error instanceof DomainError) {
        throw new BadRequest(error.message, error.code);
    }

    throw error;
}

export function buildPlanConflictError(
    message = "Subscription plan code already exists"
): AppError {
    return new AppError(
        message,
        HttpStatusCode.CONFILCT,
        "PLAN_CODE_ALREADY_EXISTS"
    );
}

export function validatePlanId(rawId: unknown): string {
    if (typeof rawId !== "string" || !OBJECT_ID_REGEX.test(rawId.trim())) {
        throw new BadRequest("Invalid subscription plan ID", "INVALID_PLAN_ID");
    }

    return rawId.trim();
}

export function validateCreatePlanInput(
    rawInput: unknown
): CreateAdminSubscriptionPlanDTO {
    const record = assertPlainRecord(rawInput, "Subscription plan payload");

    for (const key of Object.keys(record)) {
        if (CREATE_FORBIDDEN_FIELDS.has(key)) {
            throw new BadRequest(
                `Field '${key}' cannot be supplied by client`,
                "FORBIDDEN_PLAN_FIELD"
            );
        }
        if (!CREATE_ALLOWED_FIELDS.has(key)) {
            throw new BadRequest(
                `Unsupported field '${key}' in subscription plan payload`,
                "UNSUPPORTED_PLAN_FIELD"
            );
        }
    }

    try {
        const code = normalizePlanCode(record.code);
        const name = normalizePlanName(record.name);
        const description = normalizePlanDescription(record.description);
        const pricePaise = assertValidPricePaise(record.pricePaise);
        const durationDays = assertValidDurationDays(record.durationDays);

        if (record.currency !== undefined) {
            assertValidPlanCurrency(record.currency);
        }

        const isActive =
            record.isActive !== undefined
                ? assertValidIsActive(record.isActive)
                : true;

        return {
            code,
            name,
            ...(description !== undefined ? { description } : {}),
            pricePaise,
            durationDays,
            isActive,
        };
    } catch (error: unknown) {
        translatePlanDomainError(error);
    }
}

export function validateUpdatePlanInput(
    rawInput: unknown
): UpdateAdminSubscriptionPlanDTO {
    const record = assertPlainRecord(rawInput, "Subscription plan update payload");
    const keys = Object.keys(record);

    for (const key of keys) {
        if (UPDATE_IMMUTABLE_FIELDS.has(key)) {
            throw new BadRequest(
                `Field '${key}' cannot be modified via plan details update`,
                "IMMUTABLE_PLAN_FIELD"
            );
        }
        if (!UPDATE_ALLOWED_FIELDS.has(key)) {
            throw new BadRequest(
                `Unsupported field '${key}' in subscription plan update payload`,
                "UNSUPPORTED_PLAN_FIELD"
            );
        }
    }

    if (keys.length === 0) {
        throw new BadRequest(
            "At least one updatable plan field (name, description, pricePaise, durationDays) is required",
            "EMPTY_PLAN_UPDATE"
        );
    }

    try {
        const dto: UpdateAdminSubscriptionPlanDTO = {};
        let hasDefinedField = false;

        if (record.name !== undefined) {
            dto.name = normalizePlanName(record.name);
            hasDefinedField = true;
        }

        if (Object.prototype.hasOwnProperty.call(record, "description")) {
            if (record.description === undefined) {
                // Omitted semantics when explicit undefined is sent in JS object
            } else {
                const normalized = normalizePlanDescription(record.description);
                if (normalized === undefined) {
                    dto.clearDescription = true;
                } else {
                    dto.description = normalized;
                }
                hasDefinedField = true;
            }
        }

        if (record.pricePaise !== undefined) {
            dto.pricePaise = assertValidPricePaise(record.pricePaise);
            hasDefinedField = true;
        }

        if (record.durationDays !== undefined) {
            dto.durationDays = assertValidDurationDays(record.durationDays);
            hasDefinedField = true;
        }

        if (!hasDefinedField) {
            throw new BadRequest(
                "At least one updatable plan field (name, description, pricePaise, durationDays) is required",
                "EMPTY_PLAN_UPDATE"
            );
        }

        return dto;
    } catch (error: unknown) {
        translatePlanDomainError(error);
    }
}

export function validateUpdatePlanStatusInput(
    rawInput: unknown
): UpdateAdminSubscriptionPlanStatusDTO {
    const record = assertPlainRecord(
        rawInput,
        "Subscription plan status payload"
    );

    for (const key of Object.keys(record)) {
        if (!STATUS_ALLOWED_FIELDS.has(key)) {
            throw new BadRequest(
                `Unsupported field '${key}' in plan status payload`,
                "UNSUPPORTED_PLAN_FIELD"
            );
        }
    }

    try {
        const isActive = assertValidIsActive(record.isActive);
        return { isActive };
    } catch (error: unknown) {
        translatePlanDomainError(error);
    }
}

