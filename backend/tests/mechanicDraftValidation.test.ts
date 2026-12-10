import test from "node:test";
import assert from "node:assert/strict";

import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { SaveMechanicDraftUseCase } from "../src/application/useCase/mechanic/SaveMechanicApplicaitonDraftuseCase.js";
import { SubmitMechanicApplicationUseCase } from "../src/application/useCase/mechanic/SubmitMechanicApplicationUseCase.js";
import { MechanicApplicationValidator } from "../src/application/validators/MechanicApplicationValidaor.js";
import type { IMechanicSpecializationValidator } from "../src/application/validators/interfaces/IMechanicSpecializationValidator.js";
import { MechanicApplicationController } from "../src/presentation/controllers/mechanic/SaveMechanicDraftController.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";

function createTestHarness() {
    const store = new Map<string, MechanicApplication>();
    let seq = 1;

    const repo: IMechanicApplicationRepository = {
        async create(app) {
            const id = app.id ?? `app_${seq++}`;
            const saved = new MechanicApplication({
                id,
                userId: app.userId,
                status: app.status,
                specializations: app.specializations,
                supportedVehicleTypes: app.supportedVehicleTypes,
                serviceOffered: app.serviceOffered,
                documents: app.documents,
                ...(app.profilePhotoKey !== undefined && {
                    profilePhotoKey: app.profilePhotoKey,
                }),
                ...(app.experienceYears !== undefined && {
                    experienceYears: app.experienceYears,
                }),
                ...(app.professionalDescription !== undefined && {
                    professionalDescription: app.professionalDescription,
                }),
                ...(app.serviceModel !== undefined && {
                    serviceModel: app.serviceModel,
                }),
                ...(app.serviceAddress !== undefined && {
                    serviceAddress: app.serviceAddress,
                }),
                ...(app.pincode !== undefined && { pincode: app.pincode }),
                ...(app.latitude !== undefined && { latitude: app.latitude }),
                ...(app.longitude !== undefined && { longitude: app.longitude }),
                ...(app.locationSource !== undefined && {
                    locationSource: app.locationSource,
                }),
                ...(app.serviceRadiusKm !== undefined && {
                    serviceRadiusKm: app.serviceRadiusKm,
                }),
                ...(app.workshopName !== undefined && {
                    workshopName: app.workshopName,
                }),
                ...(app.workshopAddress !== undefined && {
                    workshopAddress: app.workshopAddress,
                }),
                ...(app.workshopLatitude !== undefined && {
                    workshopLatitude: app.workshopLatitude,
                }),
                ...(app.workshopLongitude !== undefined && {
                    workshopLongitude: app.workshopLongitude,
                }),
                ...(app.workshopLocationSource !== undefined && {
                    workshopLocationSource: app.workshopLocationSource,
                }),
                createdAt: app.createdAt ?? new Date(),
                updatedAt: app.updatedAt ?? new Date(),
            });
            store.set(saved.userId, saved);
            return saved;
        },
        async findById(id) {
            for (const app of store.values()) {
                if (app.id === id) return app;
            }
            return null;
        },
        async findByUserId(userId) {
            return store.get(userId) ?? null;
        },
        async update(applicationId, application) {
            const existing = await this.findById(applicationId);
            if (!existing) return null;
            store.set(application.userId, application);
            return application;
        },
        async updateServiceLocation() {
            return null;
        },
        async findByStatus() {
            return [];
        },
        async findByUserIds() {
            return [];
        },
    };

    const validator = new MechanicApplicationValidator();
    const specValidator: IMechanicSpecializationValidator = {
        async validate() {
            return;
        },
    };

    const saveDraftUseCase = new SaveMechanicDraftUseCase(
        repo,
        validator,
        specValidator
    );
    const submitUseCase = new SubmitMechanicApplicationUseCase(
        repo,
        validator,
        specValidator
    );
    const controller = new MechanicApplicationController(
        saveDraftUseCase,
        submitUseCase,
        {} as never,
        {} as never
    );

    return { store, repo, validator, saveDraftUseCase, submitUseCase, controller };
}

test("1. Save draft with serviceModel: 'mobile' and empty/no workshop information succeeds", async () => {
    const h = createTestHarness();

    const saved = await h.saveDraftUseCase.execute("user_mobile_1", {
        serviceModel: "mobile",
        profilePhotoKey: "",
        serviceAddress: "",
        pincode: "",
        specializations: [],
        supportedVehicleTypes: [],
        workshopName: "",
        workshopAddress: "",
        experienceYears: 0,
        serviceRadiusKm: 5,
        documents: [],
    });

    assert.equal(saved.status, "incomplete");
    assert.equal(saved.serviceModel, "mobile");
    assert.equal(saved.workshopName, undefined);
    assert.equal(saved.workshopAddress, undefined);
});

test("2. Save draft with serviceModel: 'workshop' and incomplete workshop information succeeds under draft rules", async () => {
    const h = createTestHarness();

    const saved = await h.saveDraftUseCase.execute("user_workshop_1", {
        serviceModel: "workshop",
        workshopName: "",
        workshopAddress: "",
        experienceYears: 3,
    });

    assert.equal(saved.status, "incomplete");
    assert.equal(saved.serviceModel, "workshop");
    assert.equal(saved.experienceYears, 3);
    assert.equal(saved.workshopName, undefined);
});

test("3. Save draft with serviceModel: 'both' and incomplete workshop information succeeds under draft rules", async () => {
    const h = createTestHarness();

    const saved = await h.saveDraftUseCase.execute("user_both_1", {
        serviceModel: "both",
        serviceAddress: "MG Road, Kochi",
        workshopName: "",
        workshopAddress: "",
    });

    assert.equal(saved.status, "incomplete");
    assert.equal(saved.serviceModel, "both");
    assert.equal(saved.serviceAddress, "MG Road, Kochi");
    assert.equal(saved.workshopName, undefined);
});

test("4. Save draft with partially completed personal information succeeds via controller", async () => {
    const h = createTestHarness();
    let statusCode = 0;
    const captured: { body: { success?: boolean; data?: MechanicApplication } | null } = {
        body: null,
    };

    await h.controller.saveDraft(
        {
            user: { userId: "user_partial_1" },
            body: {
                serviceModel: "mobile",
                serviceAddress: "Palarivattom",
                pincode: "",
                serviceRadiusKm: 10,
                specializations: [],
                supportedVehicleTypes: [],
            },
        } as never,
        {
            status(code: number) {
                statusCode = code;
                return this;
            },
            json(payload: { success?: boolean; data?: MechanicApplication }) {
                captured.body = payload;
            },
        } as never
    );

    assert.equal(statusCode, 200);
    assert.equal(captured.body?.success, true);
    assert.equal(captured.body?.data?.serviceAddress, "Palarivattom");
});

test("5. Save draft rejects invalid serviceModel, malformed types, and invalid non-empty pincode", async () => {
    const h = createTestHarness();

    await assert.rejects(
        () =>
            h.saveDraftUseCase.execute("user_invalid_1", {
                serviceModel: "flying_garage" as never,
            }),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "INVALID_SERVICE_MODEL"
    );

    await assert.rejects(
        () =>
            h.saveDraftUseCase.execute("user_invalid_2", {
                workshopName: 12345 as never,
            }),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "INVALID_WORKSHOP_NAME"
    );

    await assert.rejects(
        () =>
            h.saveDraftUseCase.execute("user_invalid_3", {
                pincode: "123",
            }),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "INVALID_PINCODE"
    );
});

test("6. Final submission with serviceModel: 'workshop' and missing required workshop information is rejected", async () => {
    const h = createTestHarness();

    await h.saveDraftUseCase.execute("user_submit_ws", {
        profilePhotoKey: "profiles/ws.jpg",
        experienceYears: 4,
        specializations: [{ categoryId: "cat_1", subcategoryIds: ["sub_1"] }],
        supportedVehicleTypes: ["car"],
        serviceOffered: ["Engine Tuning"],
        serviceModel: "workshop",
        serviceAddress: "NH Bypass, Kochi",
        pincode: "682024",
        latitude: 9.9816,
        longitude: 76.2999,
        serviceRadiusKm: 10,
        documents: [
            {
                documentType: "id_proof",
                fileKey: "docs/id.pdf",
                originalName: "id.pdf",
                mimeType: "application/pdf",
                verificationStatus: "pending",
            },
            {
                documentType: "mechanic_certificate",
                fileKey: "docs/cert.pdf",
                originalName: "cert.pdf",
                mimeType: "application/pdf",
                verificationStatus: "pending",
            },
        ],
    });

    await assert.rejects(
        () => h.submitUseCase.execute("user_submit_ws"),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "WORKSHOP_NAME_REQUIRED"
    );
});

test("7. Final submission with serviceModel: 'mobile' and no workshop information succeeds cleanly", async () => {
    const h = createTestHarness();

    await h.saveDraftUseCase.execute("user_submit_mob", {
        profilePhotoKey: "profiles/mob.jpg",
        experienceYears: 5,
        specializations: [{ categoryId: "cat_1", subcategoryIds: ["sub_1"] }],
        supportedVehicleTypes: ["car", "bike"],
        serviceOffered: ["Flat Tyre Repair"],
        serviceModel: "mobile",
        serviceAddress: "Edappally, Kochi",
        pincode: "682024",
        latitude: 10.0261,
        longitude: 76.3125,
        serviceRadiusKm: 12,
        workshopName: "",
        workshopAddress: "",
        documents: [
            {
                documentType: "id_proof",
                fileKey: "docs/id.pdf",
                originalName: "id.pdf",
                mimeType: "application/pdf",
                verificationStatus: "pending",
            },
            {
                documentType: "mechanic_certificate",
                fileKey: "docs/cert.pdf",
                originalName: "cert.pdf",
                mimeType: "application/pdf",
                verificationStatus: "pending",
            },
        ],
    });

    const submitted = await h.submitUseCase.execute("user_submit_mob");
    assert.equal(submitted.status, "pending");
    assert.equal(submitted.serviceModel, "mobile");
    assert.equal(submitted.workshopName, undefined);
});

test("8. Existing saved workshop & draft data are preserved when partial updates omit optional fields or send empty strings on model switch", async () => {
    const h = createTestHarness();

    await h.saveDraftUseCase.execute("user_preserve_1", {
        profilePhotoKey: "profiles/existing.jpg",
        serviceModel: "workshop",
        serviceAddress: "Aluva, Kochi",
        pincode: "683101",
        workshopName: "Precision Garage",
        workshopAddress: "Industrial Estate, Aluva",
        workshopLatitude: 10.1004,
        workshopLongitude: 76.357,
    });

    // Switch to mobile with empty workshop strings & omitted photo/address
    const updated = await h.saveDraftUseCase.execute("user_preserve_1", {
        serviceModel: "mobile",
        workshopName: "",
        workshopAddress: "",
        serviceRadiusKm: 15,
    });

    assert.equal(updated.serviceModel, "mobile");
    assert.equal(updated.serviceRadiusKm, 15);
    assert.equal(updated.profilePhotoKey, "profiles/existing.jpg");
    assert.equal(updated.serviceAddress, "Aluva, Kochi");
    assert.equal(updated.pincode, "683101");
    assert.equal(updated.workshopName, "Precision Garage");
    assert.equal(updated.workshopAddress, "Industrial Estate, Aluva");
    assert.equal(updated.workshopLatitude, 10.1004);
    assert.equal(updated.workshopLongitude, 76.357);
});
