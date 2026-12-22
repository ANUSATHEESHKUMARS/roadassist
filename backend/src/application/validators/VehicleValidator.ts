import type { FuelType, VehicleType } from "../../domain/vehilce/Vehilce.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { UpdateVehicleDto } from "../dtos/updateVehicleDto.js";
import { VehicleDto } from "../dtos/vehicle.js";
import { IVehiclevalidator } from "./interfaces/IVehicleValidator.js";

export const VALID_VEHICLE_TYPES: readonly VehicleType[] = [
    "car",
    "bike",
    "auto",
    "ev",
];

export const VALID_FUEL_TYPES: readonly FuelType[] = [
    "petrol",
    "diesel",
    "electric",
];

export const MIN_VEHICLE_YEAR = 1900;
const MAX_BRAND_LENGTH = 80;
const MAX_MODEL_LENGTH = 80;
const MAX_COLOR_LENGTH = 50;
const MAX_REGISTRATION_RAW_LENGTH = 25;

const ALLOWED_VEHICLE_BODY_FIELDS: ReadonlySet<string> = new Set([
    "registrationNumber",
    "vehicleType",
    "brand",
    "model",
    "year",
    "fuelType",
    "color",
]);

const STANDARD_INDIAN_REG_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$/;
const BH_SERIES_REG_REGEX = /^\d{2}BH\d{4}[A-Z]{1,2}$/;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidVehicleObjectId(id: string): boolean {
    return typeof id === "string" && OBJECT_ID_REGEX.test(id.trim());
}

export function normalizeRegistrationNumber(value: string): string {
    return value.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export function isValidRegistrationNumber(value: string): boolean {
    const normalized = normalizeRegistrationNumber(value);
    if (normalized.length < 4 || normalized.length > 15) {
        return false;
    }
    return (
        STANDARD_INDIAN_REG_REGEX.test(normalized) ||
        BH_SERIES_REG_REGEX.test(normalized)
    );
}

function assertPlainRecord(raw: unknown): Record<string, unknown> {
    if (
        typeof raw !== "object" ||
        raw === null ||
        Array.isArray(raw)
    ) {
        throw new BadRequest("Invalid vehicle request payload", "INVALID_VEHICLE_PAYLOAD");
    }

    const record = raw as Record<string, unknown>;
    for (const key of Object.keys(record)) {
        if (!ALLOWED_VEHICLE_BODY_FIELDS.has(key)) {
            throw new BadRequest(
                `Unexpected or protected field in vehicle request: ${key}`,
                "UNEXPECTED_VEHICLE_FIELD"
            );
        }
    }

    return record;
}

function parseRequiredString(
    value: unknown,
    fieldLabel: string,
    code: string,
    maxLength: number
): string {
    if (typeof value !== "string") {
        throw new BadRequest(`${fieldLabel} must be a valid string`, code);
    }

    const trimmed = value.trim();
    if (!trimmed) {
        throw new BadRequest(`${fieldLabel} is required`, code);
    }

    if (trimmed.length > maxLength) {
        throw new BadRequest(
            `${fieldLabel} must not exceed ${maxLength} characters`,
            code
        );
    }

    return trimmed;
}

function parseRegistrationNumber(value: unknown): string {
    if (typeof value !== "string") {
        throw new BadRequest(
            "Vehicle registration number is required",
            "REGISTRATION_NUMBER_ISSUE"
        );
    }

    const trimmed = value.trim();
    if (!trimmed) {
        throw new BadRequest(
            "Vehicle registration number is required",
            "REGISTRATION_NUMBER_ISSUE"
        );
    }

    if (trimmed.length > MAX_REGISTRATION_RAW_LENGTH) {
        throw new BadRequest(
            "Enter a valid registration number",
            "REGISTRATION_NUMBER_INVALID"
        );
    }

    const normalized = normalizeRegistrationNumber(trimmed);
    if (!isValidRegistrationNumber(normalized)) {
        throw new BadRequest(
            "Enter a valid registration number",
            "REGISTRATION_NUMBER_INVALID"
        );
    }

    return normalized;
}

function parseVehicleType(value: unknown): VehicleType {
    if (typeof value !== "string" || !value.trim()) {
        throw new BadRequest(
            "Please select a valid vehicle type",
            "VEHICLE_TYPE_REQUIRED"
        );
    }

    const normalized = value.trim() as VehicleType;
    if (!VALID_VEHICLE_TYPES.includes(normalized)) {
        throw new BadRequest(
            "Please select a valid vehicle type",
            "VEHICLE_TYPE_INVALID"
        );
    }

    return normalized;
}

function parseFuelType(value: unknown): FuelType {
    if (typeof value !== "string" || !value.trim()) {
        throw new BadRequest("Fuel type is required", "FUEL_TYPE_REQUIRED");
    }

    const normalized = value.trim() as FuelType;
    if (!VALID_FUEL_TYPES.includes(normalized)) {
        throw new BadRequest("Invalid fuel type", "FUEL_TYPE_INVALID");
    }

    return normalized;
}

function parseManufacturingYear(value: unknown): number {
    let numericYear: number;

    if (typeof value === "number") {
        numericYear = value;
    } else if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed || !/^-?\d+$/.test(trimmed)) {
            throw new BadRequest(
                "Invalid manufacturing year",
                "YEAR_REQUIRED"
            );
        }
        numericYear = Number(trimmed);
    } else {
        throw new BadRequest(
            "Manufacturing year is required",
            "YEAR_NOT_ADDED"
        );
    }

    const currentYear = new Date().getFullYear();
    if (
        !Number.isFinite(numericYear) ||
        !Number.isInteger(numericYear) ||
        numericYear < MIN_VEHICLE_YEAR ||
        numericYear > currentYear
    ) {
        throw new BadRequest(
            `Manufacturing year must be an integer between ${MIN_VEHICLE_YEAR} and ${currentYear}`,
            "YEAR_REQUIRED"
        );
    }

    return numericYear;
}

export class VehicleValidator implements IVehiclevalidator {
    validate(data: VehicleDto): void {
        this.validateCreate(data);
    }

    validateCreate(rawBody: unknown): VehicleDto {
        const body = assertPlainRecord(rawBody);

        const registrationNumber = parseRegistrationNumber(
            body.registrationNumber
        );
        const vehicleType = parseVehicleType(body.vehicleType);
        const brand = parseRequiredString(
            body.brand,
            "Brand",
            "BRAND_IS_REQUIRED",
            MAX_BRAND_LENGTH
        );
        const model = parseRequiredString(
            body.model,
            "Model",
            "MODEL_IS_REQUIRED",
            MAX_MODEL_LENGTH
        );
        const year = parseManufacturingYear(body.year);
        const fuelType = parseFuelType(body.fuelType);
        const color = parseRequiredString(
            body.color,
            "Color",
            "COLOR_IS_REQUIRED",
            MAX_COLOR_LENGTH
        );

        return {
            registrationNumber,
            vehicleType,
            brand,
            model,
            year,
            fuelType,
            color,
        };
    }

    validateUpdate(rawBody: unknown, hasFiles = false): UpdateVehicleDto {
        const body = assertPlainRecord(rawBody);
        const sanitized: UpdateVehicleDto = {};

        if ("registrationNumber" in body && body.registrationNumber !== undefined) {
            sanitized.registrationNumber = parseRegistrationNumber(
                body.registrationNumber
            );
        }

        if ("vehicleType" in body && body.vehicleType !== undefined) {
            sanitized.vehicleType = parseVehicleType(body.vehicleType);
        }

        if ("brand" in body && body.brand !== undefined) {
            sanitized.brand = parseRequiredString(
                body.brand,
                "Brand",
                "BRAND_IS_REQUIRED",
                MAX_BRAND_LENGTH
            );
        }

        if ("model" in body && body.model !== undefined) {
            sanitized.model = parseRequiredString(
                body.model,
                "Model",
                "MODEL_IS_REQUIRED",
                MAX_MODEL_LENGTH
            );
        }

        if ("year" in body && body.year !== undefined) {
            sanitized.year = parseManufacturingYear(body.year);
        }

        if ("fuelType" in body && body.fuelType !== undefined) {
            sanitized.fuelType = parseFuelType(body.fuelType);
        }

        if ("color" in body && body.color !== undefined) {
            sanitized.color = parseRequiredString(
                body.color,
                "Color",
                "COLOR_IS_REQUIRED",
                MAX_COLOR_LENGTH
            );
        }

        if (Object.keys(sanitized).length === 0 && !hasFiles) {
            throw new BadRequest(
                "At least one vehicle field or file must be provided for update",
                "EMPTY_VEHICLE_UPDATE"
            );
        }

        return sanitized;
    }
}