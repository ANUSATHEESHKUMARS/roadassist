import { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import {
    MechanicApplication,
    MechanicApplicationProps,
    MechanicSpecialization,
    MechanicSubSpecialization
} from "../../../domain/User/entities/MechanicApplication.js";

import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";

import {
    SaveMechanicApplicationDraftDto
} from "../../dtos/mechanic/SavemechanicApplicationDraftDto.js";

import {
    ISaveMechanicApplicationDraftUseCase
} from "../../interfaces/mechanic/ISaveMechanicApplicationDraftUseCase.js";

import {
    MechanicApplicationValidator
} from "../../validators/MechanicApplicationValidaor.js";
import { IMechanicSpecializationValidator } from "../../validators/interfaces/IMechanicSpecializationValidator.js";


export class SaveMechanicDraftUseCase
    implements ISaveMechanicApplicationDraftUseCase {

    constructor(
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly mechanicApplicationValidator: MechanicApplicationValidator,
        private readonly mechanicSpecializationValidator: IMechanicSpecializationValidator
        
    ) { }


    async execute(
        userId: string,
        dto: SaveMechanicApplicationDraftDto
    ): Promise<MechanicApplication> {


        this.mechanicApplicationValidator.validateDraft(dto);

        await this.mechanicSpecializationValidator.validate(dto.specializations)

        const normalizedExperienceYears =
            MechanicApplicationValidator.normalizeFiniteNumber(
                dto.experienceYears
            );
        const normalizedProfilePhotoKey =
            MechanicApplicationValidator.normalizeOptionalString(
                dto.profilePhotoKey
            );
        this.assertSafeMechanicFileKey(userId, normalizedProfilePhotoKey);
        for (const doc of dto.documents ?? []) {
            this.assertSafeMechanicFileKey(userId, doc.fileKey);
        }
        const normalizedProfessionalDescription =
            MechanicApplicationValidator.normalizeOptionalString(
                dto.professionalDescription
            );
        const normalizedServiceAddress =
            MechanicApplicationValidator.normalizeOptionalString(
                dto.serviceAddress
            );
        const normalizedPincode =
            MechanicApplicationValidator.normalizeOptionalString(dto.pincode);
        const normalizedLatitude =
            MechanicApplicationValidator.normalizeFiniteNumber(dto.latitude);
        const normalizedLongitude =
            MechanicApplicationValidator.normalizeFiniteNumber(dto.longitude);
        const normalizedServiceRadiusKm =
            MechanicApplicationValidator.normalizeFiniteNumber(
                dto.serviceRadiusKm
            );
        const normalizedWorkshopName =
            MechanicApplicationValidator.normalizeOptionalString(
                dto.workshopName
            );
        const normalizedWorkshopAddress =
            MechanicApplicationValidator.normalizeOptionalString(
                dto.workshopAddress
            );
        const normalizedWorkshopLatitude =
            MechanicApplicationValidator.normalizeFiniteNumber(
                dto.workshopLatitude
            );
        const normalizedWorkshopLongitude =
            MechanicApplicationValidator.normalizeFiniteNumber(
                dto.workshopLongitude
            );
        
        const existingApplication =
            await this.mechanicApplicationRepository.findByUserId(userId);



        if (!existingApplication) {

            const specializations: MechanicSpecialization[] =
                (dto.specializations ?? []).map(specialization => ({
                    categoryId: specialization.categoryId,

                    subcategories: specialization.subcategoryIds.map(
                        subcategoryId => ({
                            subcategoryId,
                            verificationStatus: "pending"
                        })
                    )
                }));


            const now = new Date();
            const application = new MechanicApplication({

                userId,

                status: "incomplete",

                specializations,

                supportedVehicleTypes: dto.supportedVehicleTypes ?? [],

                serviceOffered: dto.serviceOffered ?? [],

                documents: (dto.documents ?? []).map((doc) => ({
                    documentType: doc.documentType.trim(),
                    fileKey: doc.fileKey.trim(),
                    originalName: doc.originalName.trim(),
                    mimeType: doc.mimeType.trim(),
                    verificationStatus: "pending",
                    uploadedAt: now,
                })),

                ...(normalizedProfilePhotoKey !== undefined && {
                    profilePhotoKey: normalizedProfilePhotoKey
                }),

                ...(normalizedExperienceYears !== undefined && {
                    experienceYears: normalizedExperienceYears
                }),

                ...(normalizedProfessionalDescription !== undefined && {
                    professionalDescription: normalizedProfessionalDescription
                }),

                ...(dto.serviceModel !== undefined && {
                    serviceModel: dto.serviceModel
                }),

                ...(normalizedServiceAddress !== undefined && {
                    serviceAddress: normalizedServiceAddress
                }),

                ...(normalizedPincode !== undefined && {
                    pincode: normalizedPincode
                }),

                ...(normalizedLatitude !== undefined && {
                    latitude: normalizedLatitude
                }),

                ...(normalizedLongitude !== undefined && {
                    longitude: normalizedLongitude
                }),

                ...(dto.locationSource !== undefined && {
                    locationSource: dto.locationSource
                }),

                ...(normalizedServiceRadiusKm !== undefined && {
                    serviceRadiusKm: normalizedServiceRadiusKm
                }),

                ...(normalizedWorkshopName !== undefined && {
                    workshopName: normalizedWorkshopName
                }),

                ...(normalizedWorkshopAddress !== undefined && {
                    workshopAddress: normalizedWorkshopAddress
                }),

                ...(normalizedWorkshopLatitude !== undefined && {
                    workshopLatitude: normalizedWorkshopLatitude
                }),

                ...(normalizedWorkshopLongitude !== undefined && {
                    workshopLongitude: normalizedWorkshopLongitude
                }),

                ...(dto.workshopLocationSource !== undefined && {
                    workshopLocationSource: dto.workshopLocationSource
                })
            });


            return this.mechanicApplicationRepository.create(application);
        }


        // 4. Check whether existing application is editable

        if (
            existingApplication.status !== "incomplete" &&
            existingApplication.status !== "changes_requested"
        ) {
            throw new ConflictError(
                "This application cannot be edited in its current status.",
                "APPLICATION_NOT_EDITABLE"
            );
        }


        // 5. Validate existing application ID

        if (!existingApplication.id) {
            throw new BadRequest(
                "The existing application has no ID.",
                "APPLICATION_ID_MISSING"
            );
        }



        const specializations = dto.specializations !== undefined
            ? this.mergeSpecializations(
                dto.specializations,
                existingApplication.specializations
            )
            : existingApplication.specializations;



        const updatedProps: MechanicApplicationProps = {

            id: existingApplication.id,

            userId: existingApplication.userId,

            status: existingApplication.status,

            specializations,

            supportedVehicleTypes:
                dto.supportedVehicleTypes ??
                existingApplication.supportedVehicleTypes,

            serviceOffered:
                dto.serviceOffered ??
                existingApplication.serviceOffered,

            documents:
                dto.documents !== undefined
                    ? this.mergeDocuments(
                          dto.documents,
                          existingApplication.documents
                      )
                    : existingApplication.documents,

            ...(normalizedProfilePhotoKey !== undefined
                ? { profilePhotoKey: normalizedProfilePhotoKey }
                : existingApplication.profilePhotoKey !== undefined
                    ? { profilePhotoKey: existingApplication.profilePhotoKey }
                    : {}),

            ...(normalizedExperienceYears !== undefined
                ? { experienceYears: normalizedExperienceYears }
                : existingApplication.experienceYears !== undefined
                    ? { experienceYears: existingApplication.experienceYears }
                    : {}),

            ...(normalizedProfessionalDescription !== undefined
                ? { professionalDescription: normalizedProfessionalDescription }
                : existingApplication.professionalDescription !== undefined
                    ? { professionalDescription: existingApplication.professionalDescription }
                    : {}),

            ...(dto.serviceModel !== undefined
                ? { serviceModel: dto.serviceModel }
                : existingApplication.serviceModel !== undefined
                    ? { serviceModel: existingApplication.serviceModel }
                    : {}),

            ...(normalizedServiceAddress !== undefined
                ? { serviceAddress: normalizedServiceAddress }
                : existingApplication.serviceAddress !== undefined
                    ? { serviceAddress: existingApplication.serviceAddress }
                    : {}),

            ...(normalizedPincode !== undefined
                ? { pincode: normalizedPincode }
                : existingApplication.pincode !== undefined
                    ? { pincode: existingApplication.pincode }
                    : {}),

            ...(normalizedLatitude !== undefined
                ? { latitude: normalizedLatitude }
                : existingApplication.latitude !== undefined
                    ? { latitude: existingApplication.latitude }
                    : {}),

            ...(normalizedLongitude !== undefined
                ? { longitude: normalizedLongitude }
                : existingApplication.longitude !== undefined
                    ? { longitude: existingApplication.longitude }
                    : {}),

            ...(dto.locationSource !== undefined
                ? { locationSource: dto.locationSource }
                : existingApplication.locationSource !== undefined
                    ? { locationSource: existingApplication.locationSource }
                    : {}),

            ...(normalizedServiceRadiusKm !== undefined
                ? { serviceRadiusKm: normalizedServiceRadiusKm }
                : existingApplication.serviceRadiusKm !== undefined
                    ? { serviceRadiusKm: existingApplication.serviceRadiusKm }
                    : {}),

            ...(normalizedWorkshopName !== undefined
                ? { workshopName: normalizedWorkshopName }
                : existingApplication.workshopName !== undefined
                    ? { workshopName: existingApplication.workshopName }
                    : {}),

            ...(normalizedWorkshopAddress !== undefined
                ? { workshopAddress: normalizedWorkshopAddress }
                : existingApplication.workshopAddress !== undefined
                    ? { workshopAddress: existingApplication.workshopAddress }
                    : {}),

            ...(normalizedWorkshopLatitude !== undefined
                ? { workshopLatitude: normalizedWorkshopLatitude }
                : existingApplication.workshopLatitude !== undefined
                    ? { workshopLatitude: existingApplication.workshopLatitude }
                    : {}),

            ...(normalizedWorkshopLongitude !== undefined
                ? { workshopLongitude: normalizedWorkshopLongitude }
                : existingApplication.workshopLongitude !== undefined
                    ? { workshopLongitude: existingApplication.workshopLongitude }
                    : {}),

            ...(dto.workshopLocationSource !== undefined
                ? { workshopLocationSource: dto.workshopLocationSource }
                : existingApplication.workshopLocationSource !== undefined
                    ? { workshopLocationSource: existingApplication.workshopLocationSource }
                    : {}),

            ...(existingApplication.submittedAt !== undefined && {
                submittedAt: existingApplication.submittedAt
            }),

            ...(existingApplication.reviewedBy !== undefined && {
                reviewedBy: existingApplication.reviewedBy
            }),

            ...(existingApplication.reviewedAt !== undefined && {
                reviewedAt: existingApplication.reviewedAt
            }),

            ...(existingApplication.reviewReason !== undefined && {
                reviewReason: existingApplication.reviewReason
            }),

            ...(existingApplication.createdAt !== undefined && {
                createdAt: existingApplication.createdAt
            }),

            updatedAt: new Date()
        };



        const updatedApplication =
            new MechanicApplication(updatedProps);



        const savedApplication =
            await this.mechanicApplicationRepository.update(
                existingApplication.id,
                updatedApplication
            );


        if (!savedApplication) {
            throw new BadRequest(
                "Unable to save mechanic application draft.",
                "DRAFT_SAVE_FAILED"
            );
        }


        return savedApplication;
    }

    private mergeDocuments(
        incomingDocs: NonNullable<SaveMechanicApplicationDraftDto["documents"]>,
        existingDocs: MechanicApplication["documents"]
    ): MechanicApplication["documents"] {
        const now = new Date();
        return incomingDocs.map((doc) => {
            const documentType = doc.documentType.trim();
            const fileKey = doc.fileKey.trim();
            const originalName = doc.originalName.trim();
            const mimeType = doc.mimeType.trim();

            const existing = existingDocs.find(
                (item) => item.documentType === documentType
            );
            if (existing && existing.fileKey === fileKey) {
                return {
                    documentType: existing.documentType,
                    fileKey: existing.fileKey,
                    originalName,
                    mimeType,
                    verificationStatus: existing.verificationStatus,
                    ...(existing.rejectionReason !== undefined && {
                        rejectionReason: existing.rejectionReason,
                    }),
                    ...(existing.reviewedBy !== undefined && {
                        reviewedBy: existing.reviewedBy,
                    }),
                    ...(existing.reviewedAt !== undefined && {
                        reviewedAt: existing.reviewedAt,
                    }),
                    uploadedAt: existing.uploadedAt ?? now,
                };
            }
            return {
                documentType,
                fileKey,
                originalName,
                mimeType,
                verificationStatus: "pending",
                uploadedAt: now,
            };
        });
    }



    private mergeSpecializations(
        selections: NonNullable<SaveMechanicApplicationDraftDto["specializations"]>,
        existingSpecializations: MechanicSpecialization[]
    ): MechanicSpecialization[] {

        return selections.map(selection => {

            const existingCategory = existingSpecializations.find(
                item => item.categoryId === selection.categoryId
            );

            const subcategories: MechanicSubSpecialization[] =
                selection.subcategoryIds.map(subcategoryId => {

                    const existingSubcategory =
                        existingCategory?.subcategories.find(
                            item => item.subcategoryId === subcategoryId
                        );

                    if (existingSubcategory) {
                        return existingSubcategory;
                    }

                    return {
                        subcategoryId,
                        verificationStatus: "pending"
                    };
                });

            return {
                categoryId: selection.categoryId,
                subcategories
            };
        });
    }

    private assertSafeMechanicFileKey(
        userId: string,
        fileKey: string | undefined
    ): void {
        if (!fileKey) {
            return;
        }
        const trimmed = fileKey.trim();
        if (
            trimmed.startsWith("mechanics/") &&
            !trimmed.startsWith(`mechanics/${userId}/`)
        ) {
            throw new ForbiddenError(
                "You are not authorized to attach another user's uploaded media",
                "MEDIA_OWNERSHIP_DENIED"
            );
        }
    }
}
