import type { FuelType, VehicleType } from "@/types/user/vehicle";

export const VEHICLE_TYPE_OPTIONS: readonly VehicleType[] = [
    "car",
    "bike",
    "auto",
    "ev",
];

export const ALL_FUEL_TYPES: readonly FuelType[] = [
    "petrol",
    "diesel",
    "electric",
];

export const FUEL_OPTIONS_BY_TYPE: Record<VehicleType, FuelType[]> = {
    car: ["petrol", "diesel"],
    bike: ["petrol", "electric"],
    auto: ["petrol", "electric"],
    ev: ["electric"],
};

export const MIN_VEHICLE_YEAR = 1900;
export const MAX_VEHICLE_BRAND_LENGTH = 80;
export const MAX_VEHICLE_MODEL_LENGTH = 80;
export const MAX_VEHICLE_COLOR_LENGTH = 50;
export const MAX_VEHICLE_REGISTRATION_RAW_LENGTH = 25;
export const MAX_VEHICLE_FILE_BYTES = 5 * 1024 * 1024;

const STANDARD_INDIAN_REG_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$/;
const BH_SERIES_REG_REGEX = /^\d{2}BH\d{4}[A-Z]{1,2}$/;

const IMAGE_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
]);

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

const DOC_MIME_TYPES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
]);

const DOC_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png"];

export interface VehicleFieldErrors {
    registrationNumber?: string;
    vehicleType?: string;
    brand?: string;
    model?: string;
    year?: string;
    fuelType?: string;
    color?: string;
}

export interface VehicleValidationInput {
    registrationNumber: string;
    vehicleType: VehicleType;
    brand: string;
    model: string;
    year: number;
    fuelType: FuelType;
    color: string;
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

export function validateVehicleFields(
    input: VehicleValidationInput,
    options?: { enforceCategoryFuelMatch?: boolean }
): VehicleFieldErrors {
    const errors: VehicleFieldErrors = {};
    const currentYear = new Date().getFullYear();

    const trimmedReg = input.registrationNumber.trim();
    if (!trimmedReg) {
        errors.registrationNumber = "Vehicle registration number is required.";
    } else if (
        trimmedReg.length > MAX_VEHICLE_REGISTRATION_RAW_LENGTH ||
        !isValidRegistrationNumber(trimmedReg)
    ) {
        errors.registrationNumber =
            "Enter a valid registration number (e.g. KL-01-AB-1234).";
    }

    if (!VEHICLE_TYPE_OPTIONS.includes(input.vehicleType)) {
        errors.vehicleType = "Please select a valid vehicle type.";
    }

    const trimmedBrand = input.brand.trim();
    if (!trimmedBrand) {
        errors.brand = "Please enter the vehicle brand.";
    } else if (trimmedBrand.length > MAX_VEHICLE_BRAND_LENGTH) {
        errors.brand = `Brand must not exceed ${MAX_VEHICLE_BRAND_LENGTH} characters.`;
    }

    const trimmedModel = input.model.trim();
    if (!trimmedModel) {
        errors.model = "Please enter the vehicle model.";
    } else if (trimmedModel.length > MAX_VEHICLE_MODEL_LENGTH) {
        errors.model = `Model must not exceed ${MAX_VEHICLE_MODEL_LENGTH} characters.`;
    }

    if (
        !Number.isFinite(input.year) ||
        !Number.isInteger(input.year) ||
        input.year < MIN_VEHICLE_YEAR ||
        input.year > currentYear
    ) {
        errors.year = `Enter a valid year between ${MIN_VEHICLE_YEAR} and ${currentYear}.`;
    }

    if (!ALL_FUEL_TYPES.includes(input.fuelType)) {
        errors.fuelType = "Please select a valid fuel type.";
    } else if (
        options?.enforceCategoryFuelMatch &&
        VEHICLE_TYPE_OPTIONS.includes(input.vehicleType) &&
        !FUEL_OPTIONS_BY_TYPE[input.vehicleType].includes(input.fuelType)
    ) {
        errors.fuelType = "Please select a valid fuel type for this vehicle.";
    }

    const trimmedColor = input.color.trim();
    if (!trimmedColor) {
        errors.color = "Please enter the vehicle color.";
    } else if (trimmedColor.length > MAX_VEHICLE_COLOR_LENGTH) {
        errors.color = `Color must not exceed ${MAX_VEHICLE_COLOR_LENGTH} characters.`;
    }

    return errors;
}

function getFileExtension(fileName: string): string {
    const idx = fileName.lastIndexOf(".");
    return idx === -1 ? "" : fileName.slice(idx).trim().toLowerCase();
}

export function validateVehicleImageFile(file: File): string | null {
    if (file.size <= 0) {
        return "Selected vehicle image file cannot be empty.";
    }
    if (file.size > MAX_VEHICLE_FILE_BYTES) {
        return "Vehicle image must be 5 MB or smaller.";
    }
    const mime = file.type.trim().toLowerCase();
    const ext = getFileExtension(file.name);
    const mimeValid = IMAGE_MIME_TYPES.has(mime);
    const extValid = !ext || IMAGE_EXTENSIONS.includes(ext);

    if (!mimeValid || !extValid) {
        return "Vehicle image must be a PNG, JPG, or WebP file.";
    }
    return null;
}

export function validateVehicleDocumentFile(
    file: File,
    label = "Certificate"
): string | null {
    if (file.size <= 0) {
        return `${label} file cannot be empty.`;
    }
    if (file.size > MAX_VEHICLE_FILE_BYTES) {
        return `${label} must be 5 MB or smaller.`;
    }
    const mime = file.type.trim().toLowerCase();
    const ext = getFileExtension(file.name);
    const mimeValid = DOC_MIME_TYPES.has(mime);
    const extValid = !ext || DOC_EXTENSIONS.includes(ext);

    if (!mimeValid || !extValid) {
        return `${label} must be a PDF, PNG, or JPG file.`;
    }
    return null;
}

