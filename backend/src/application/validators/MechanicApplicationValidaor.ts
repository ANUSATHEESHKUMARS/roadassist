
import {
    LocationCaptureSource,
    MechanicServiceModel,
    SupportedVehicleType,
} from "../../domain/User/entities/MechanicApplication.js";

import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    isValidLatitude,
    isValidLongitude,
    parseStrictCoordinate,
} from "../../shared/utils/coordinates.js";

import {
    SaveMechanicApplicationDraftDto,
    type SaveMechanicApplicationDraftDocumentDto,
} from "../dtos/mechanic/SavemechanicApplicationDraftDto.js";

import {
    SubmitMechanicApplicationDto
} from "../dtos/mechanic/SubmitMechanicApplicationDto.js";

import {
    MechanicSpecializationSelectionDto
} from "../dtos/admin/MechanicSpecializationSelectionDto.js";


export class MechanicApplicationValidator {

    private readonly serviceModels: MechanicServiceModel[] = [
        "mobile",
        "workshop",
        "both",
    ];

    private readonly vehicleTypes: SupportedVehicleType[] = [
        "car",
        "bike",
        "auto",
        "ev",
    ];


    private readonly locationSources: LocationCaptureSource[] = [
        "gps",
        "map",
        "manual",
    ];

    static readonly requiredDocumentTypes = [
        "id_proof",
        "mechanic_certificate",
        "trade_license",
    ] as const;

    private readonly allowedDocumentTypes: ReadonlySet<string> = new Set(
        MechanicApplicationValidator.requiredDocumentTypes
    );

    static normalizeFiniteNumber(value: unknown): number | undefined {
        return parseStrictCoordinate(value, { allowNumericString: true });
    }

    static normalizeOptionalString(value: unknown): string | undefined {
        if (typeof value !== "string") {
            return undefined;
        }
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : undefined;
    }

    private validateOptionalDraftString(
        value: unknown,
        message: string,
        code: string
    ): void {
        if (value === undefined || value === null) {
            return;
        }
        if (typeof value !== "string") {
            throw new BadRequest(message, code);
        }
    }

    // ==========================================
    // VALIDATE DRAFT
    // ==========================================

    validateDraft(data: SaveMechanicApplicationDraftDto): void {

        this.validateOptionalDraftString(
            data.profilePhotoKey,
            "Profile photo key must be a string",
            "INVALID_PROFILE_PHOTO"
        );

        this.validateOptionalDraftString(
            data.professionalDescription,
            "Professional description must be a string",
            "INVALID_PROFESSIONAL_DESCRIPTION"
        );

        if (
            data.experienceYears !== undefined &&
            data.experienceYears !== null &&
            String(data.experienceYears).trim() !== ""
        ) {
            this.validateExperience(
                MechanicApplicationValidator.normalizeFiniteNumber(
                    data.experienceYears
                ) ?? NaN
            );
        }

        if (data.specializations !== undefined) {
            if (!Array.isArray(data.specializations)) {
                throw new BadRequest(
                    "Invalid specialization selection",
                    "INVALID_SPECIALIZATION"
                );
            }
            if (data.specializations.length > 0) {
                this.validateSpecializations(data.specializations);
            }
        }

        if (data.supportedVehicleTypes !== undefined) {
            if (!Array.isArray(data.supportedVehicleTypes)) {
                throw new BadRequest(
                    "Supported vehicle types must be an array",
                    "INVALID_VEHICLE_TYPE"
                );
            }
            if (data.supportedVehicleTypes.length > 0) {
                this.validateVehicleTypes(data.supportedVehicleTypes);
            }
        }

        if (data.serviceOffered !== undefined) {
            if (
                !Array.isArray(data.serviceOffered) ||
                data.serviceOffered.some((service) => typeof service !== "string")
            ) {
                throw new BadRequest(
                    "Services offered must be an array of strings",
                    "INVALID_SERVICES_OFFERED"
                );
            }
        }

        if (data.serviceModel !== undefined) {
            this.validateServiceModel(data.serviceModel);
        }

        this.validateOptionalDraftString(
            data.serviceAddress,
            "Service address must be a string",
            "INVALID_SERVICE_ADDRESS"
        );

        if (data.pincode !== undefined && data.pincode !== null) {
            if (typeof data.pincode !== "string") {
                throw new BadRequest(
                    "Enter a valid 6-digit Indian pincode",
                    "INVALID_PINCODE"
                );
            }
            const trimmedPincode = data.pincode.trim();
            if (trimmedPincode !== "") {
                this.validatePincode(trimmedPincode);
            }
        }

        this.validateCoordinates(
            MechanicApplicationValidator.normalizeFiniteNumber(data.latitude),
            MechanicApplicationValidator.normalizeFiniteNumber(data.longitude)
        );

        if (data.locationSource !== undefined) {
            this.validateLocationSource(data.locationSource);
        }

        if (
            data.serviceRadiusKm !== undefined &&
            data.serviceRadiusKm !== null &&
            String(data.serviceRadiusKm).trim() !== ""
        ) {
            this.validateServiceRadius(
                MechanicApplicationValidator.normalizeFiniteNumber(
                    data.serviceRadiusKm
                ) ?? NaN
            );
        }

        this.validateOptionalDraftString(
            data.workshopName,
            "Workshop name must be a string",
            "INVALID_WORKSHOP_NAME"
        );

        this.validateOptionalDraftString(
            data.workshopAddress,
            "Workshop address must be a string",
            "INVALID_WORKSHOP_ADDRESS"
        );

        this.validateCoordinates(
            MechanicApplicationValidator.normalizeFiniteNumber(
                data.workshopLatitude
            ),
            MechanicApplicationValidator.normalizeFiniteNumber(
                data.workshopLongitude
            ),
            "workshop"
        );

        if (data.workshopLocationSource !== undefined) {
            this.validateLocationSource(data.workshopLocationSource);
        }

        if (data.documents !== undefined) {
            this.validateDocuments(data.documents, false);
        }
    }




    validateSubmission(data: SubmitMechanicApplicationDto): void {

        this.validateNonEmptyString(
            data.profilePhotoKey,
            "Profile photo is required",
            "PROFILE_PHOTO_REQUIRED"
        );

        this.validateExperience(
            MechanicApplicationValidator.normalizeFiniteNumber(
                data.experienceYears
            ) ?? NaN
        );

        this.validateSpecializations(data.specializations);

        this.validateVehicleTypes(data.supportedVehicleTypes);

        this.validateServiceModel(data.serviceModel);

        const lat = MechanicApplicationValidator.normalizeFiniteNumber(
            data.latitude
        );
        const lng = MechanicApplicationValidator.normalizeFiniteNumber(
            data.longitude
        );
        const workshopLat = MechanicApplicationValidator.normalizeFiniteNumber(
            data.workshopLatitude
        );
        const workshopLng = MechanicApplicationValidator.normalizeFiniteNumber(
            data.workshopLongitude
        );
        const radius = MechanicApplicationValidator.normalizeFiniteNumber(
            data.serviceRadiusKm
        );

        if (
            data.serviceModel === "mobile" ||
            data.serviceModel === "both"
        ) {

            this.validateNonEmptyString(
                data.serviceAddress,
                "Service address is required",
                "SERVICE_ADDRESS_REQUIRED"
            );

            this.validatePincode(data.pincode ?? "");

            if (lat === undefined || lng === undefined) {
                throw new BadRequest(
                    "Location coordinates are required for mobile services",
                    "SERVICE_LOCATION_REQUIRED"
                );
            }

            this.validateServiceRadius(radius ?? NaN);
        }


        this.validateCoordinates(lat, lng);
        this.validateCoordinates(workshopLat, workshopLng, "workshop");

        if (data.locationSource !== undefined) {
            this.validateLocationSource(data.locationSource);
        }
        if (data.workshopLocationSource !== undefined) {
            this.validateLocationSource(data.workshopLocationSource);
        }

        if (
            data.serviceModel === "workshop" ||
            data.serviceModel === "both"
        ) {

            this.validateNonEmptyString(
                data.workshopName ?? "",
                "Workshop name is required",
                "WORKSHOP_NAME_REQUIRED"
            );

            this.validateNonEmptyString(
                data.workshopAddress ?? "",
                "Workshop address is required",
                "WORKSHOP_ADDRESS_REQUIRED"
            );

            if (data.serviceModel === "workshop") {
                const hasWorkshopCoords =
                    workshopLat !== undefined && workshopLng !== undefined;
                const hasBaseCoords = lat !== undefined && lng !== undefined;
                if (!hasWorkshopCoords && !hasBaseCoords) {
                    throw new BadRequest(
                        "Workshop coordinates are required for workshop services",
                        "WORKSHOP_LOCATION_REQUIRED"
                    );
                }
                this.validateServiceRadius(radius ?? NaN);
            }
        }


        this.validateDocuments(
            data.documents,
            true
        );
    }


    // ==========================================
    // SPECIALIZATION VALIDATION
    // ==========================================

    private validateSpecializations(
        specializations: MechanicSpecializationSelectionDto[]
    ): void {

        if (
            !Array.isArray(specializations) ||
            specializations.length === 0
        ) {
            throw new BadRequest(
                "Select at least one service specialization",
                "SPECIALIZATION_REQUIRED"
            );
        }

        const categoryIds = new Set<string>();

        for (const specialization of specializations) {

            if (!specialization || typeof specialization !== "object") {
                throw new BadRequest(
                    "Invalid specialization selection",
                    "INVALID_SPECIALIZATION"
                );
            }

            this.validateNonEmptyString(
                specialization.categoryId,
                "Category ID is required",
                "CATEGORY_ID_REQUIRED"
            );


            // Prevent duplicate categories

            if (categoryIds.has(specialization.categoryId)) {
                throw new BadRequest(
                    "Duplicate category selection is not allowed",
                    "DUPLICATE_CATEGORY"
                );
            }

            categoryIds.add(specialization.categoryId);



            this.validateNonEmptyArray(
                specialization.subcategoryIds,
                "Select at least one subcategory",
                "SUBCATEGORY_REQUIRED"
            );


            const subcategoryIds = new Set<string>();

            for (const subcategoryId of specialization.subcategoryIds) {

                if (subcategoryIds.has(subcategoryId)) {
                    throw new BadRequest(
                        "Duplicate subcategory selection is not allowed",
                        "DUPLICATE_SUBCATEGORY"
                    );
                }

                subcategoryIds.add(subcategoryId);
            }
        }
    }



    private validateNonEmptyString(
        value: string,
        message: string,
        code: string
    ): void {

        if (
            typeof value !== "string" ||
            !value.trim()
        ) {
            throw new BadRequest(message, code);
        }
    }


    private validateNonEmptyArray(
        values: string[],
        message: string,
        code: string
    ): void {

        if (
            !Array.isArray(values) ||
            values.length === 0 ||
            values.some(
                value =>
                    typeof value !== "string" ||
                    !value.trim()
            )
        ) {
            throw new BadRequest(message, code);
        }
    }


    private validateExperience(
        experienceYears: number
    ): void {

        if (
            !Number.isInteger(experienceYears) ||
            experienceYears < 0 ||
            experienceYears > 60
        ) {
            throw new BadRequest(
                "Experience must be an integer between 0 and 60",
                "INVALID_EXPERIENCE"
            );
        }
    }


    private validatePincode(
        pincode: string
    ): void {

        if (
            typeof pincode !== "string" ||
            !/^\d{6}$/.test(pincode)
        ) {
            throw new BadRequest(
                "Enter a valid 6-digit Indian pincode",
                "INVALID_PINCODE"
            );
        }
    }


    private validateVehicleTypes(
        types: SupportedVehicleType[]
    ): void {

        if (
            !Array.isArray(types) ||
            types.length === 0
        ) {
            throw new BadRequest(
                "Select at least one supported vehicle type",
                "VEHICLE_TYPE_REQUIRED"
            );
        }

        if (
            types.some(
                type => !this.vehicleTypes.includes(type)
            )
        ) {
            throw new BadRequest(
                "One or more supported vehicle types are invalid",
                "INVALID_VEHICLE_TYPE"
            );
        }

        if (new Set(types).size !== types.length) {
            throw new BadRequest(
                "Duplicate vehicle types are not allowed",
                "DUPLICATE_VEHICLE_TYPE"
            );
        }
    }


    private validateServiceModel(
        serviceModel: MechanicServiceModel
    ): void {

        if (!this.serviceModels.includes(serviceModel)) {
            throw new BadRequest(
                "Invalid mechanic service model",
                "INVALID_SERVICE_MODEL"
            );
        }
    }


    private validateServiceRadius(
        serviceRadiusKm: number
    ): void {

        if (
            !Number.isFinite(serviceRadiusKm) ||
            serviceRadiusKm <= 0 ||
            serviceRadiusKm > 100
        ) {
            throw new BadRequest(
                "Service radius must be greater than 0 and at most 100 km",
                "INVALID_SERVICE_RADIUS"
            );
        }
    }


    private validateLocationSource(
        source: LocationCaptureSource
    ): void {
        if (!this.locationSources.includes(source)) {
            throw new BadRequest(
                "Invalid location source",
                "INVALID_LOCATION_SOURCE"
            );
        }
    }

    private validateCoordinates(
        latitude: number | undefined,
        longitude: number | undefined,
        label = "service"
    ): void {

        if (
            (latitude === undefined) !==
            (longitude === undefined)
        ) {
            throw new BadRequest(
                `Latitude and longitude must be provided together for ${label} location`,
                "INVALID_COORDINATES"
            );
        }

        if (latitude !== undefined && !isValidLatitude(latitude)) {
            throw new BadRequest(
                "Latitude must be between -90 and 90",
                "INVALID_LATITUDE"
            );
        }

        if (longitude !== undefined && !isValidLongitude(longitude)) {
            throw new BadRequest(
                "Longitude must be between -180 and 180",
                "INVALID_LONGITUDE"
            );
        }
    }


    // ==========================================
    // DOCUMENT VALIDATION
    // ==========================================

    private validateDocuments(
        documents: SaveMechanicApplicationDraftDocumentDto[],
        requireComplete: boolean
    ): void {

        if (!Array.isArray(documents)) {
            throw new BadRequest(
                "Documents must be an array",
                "INVALID_DOCUMENTS"
            );
        }

        const seenDocumentTypes = new Set<string>();

        for (const [index, document] of documents.entries()) {

            if (
                !document ||
                typeof document !== "object"
            ) {
                throw new BadRequest(
                    `Document ${index + 1} is invalid`,
                    "INVALID_DOCUMENT"
                );
            }

            this.validateNonEmptyString(
                document.documentType,
                `Document ${index + 1}: document type is required`,
                "DOCUMENT_TYPE_REQUIRED"
            );

            const normalizedDocType = document.documentType.trim();
            if (!this.allowedDocumentTypes.has(normalizedDocType)) {
                throw new BadRequest(
                    `Document ${index + 1}: unsupported document type '${normalizedDocType}'`,
                    "INVALID_DOCUMENT_TYPE"
                );
            }

            if (seenDocumentTypes.has(normalizedDocType)) {
                throw new BadRequest(
                    `Duplicate verification document type: ${normalizedDocType}`,
                    "DUPLICATE_DOCUMENT_TYPE"
                );
            }
            seenDocumentTypes.add(normalizedDocType);

            this.validateNonEmptyString(
                document.fileKey,
                `Document ${index + 1}: file key is required`,
                "DOCUMENT_FILE_REQUIRED"
            );

            this.validateNonEmptyString(
                document.originalName,
                `Document ${index + 1}: original filename is required`,
                "DOCUMENT_FILENAME_REQUIRED"
            );

            this.validateNonEmptyString(
                document.mimeType,
                `Document ${index + 1}: MIME type is required`,
                "DOCUMENT_MIME_TYPE_REQUIRED"
            );
        }

        if (requireComplete) {
            const missingTypes =
                MechanicApplicationValidator.requiredDocumentTypes.filter(
                    (requiredType) => !seenDocumentTypes.has(requiredType)
                );

            if (missingTypes.length > 0) {
                throw new BadRequest(
                    "Upload your ID proof, mechanic certificate, and trade license.",
                    "DOCUMENT_REQUIRED"
                );
            }
        }
    }
}
