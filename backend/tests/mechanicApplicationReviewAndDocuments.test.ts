import test from "node:test";
import assert from "node:assert/strict";

import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { MechanicCategory } from "../src/domain/User/entities/MechanicCategory.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IMechanicCategoryRepository } from "../src/domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";

import { MechanicCategoryLookupService } from "../src/application/services/MechanicCategoryLookupService.js";
import { MechanicApplicationMapper } from "../src/application/mappers/MechanicApplicationMapper.js";
import { GetMechanicApplicationDocumentUrlUseCase } from "../src/application/useCase/mechanic/GetMechanicApplicationDocumentUrlUseCase.js";
import { ReviewMechanicDocumentUseCase } from "../src/application/useCase/admin/ReviewMechanicDocumentUseCase.js";
import { ApproveMechanicApplicationUseCase } from "../src/application/useCase/admin/ApproveMechanicApplicationUseCase.js";

const APP_ID = "65f1a2b3c4d5e6f7a8b9c0d1";
const USER_ID = "65f1a2b3c4d5e6f7a8b9c0d2";
const ADMIN_ID = "65f1a2b3c4d5e6f7a8b9c0d3";
const CATEGORY_ID = "65f1a2b3c4d5e6f7a8b9c0d4";
const SUBCATEGORY_ID = "65f1a2b3c4d5e6f7a8b9c0d5";

class FakeTransactionManager implements ITransactionManager {
    async execute<T>(operation: (tx: ITransactionContext) => Promise<T>): Promise<T> {
        return operation({});
    }
}

function createApplication(overrides?: {
    status?: MechanicApplication["status"];
    specStatus?: "pending" | "approved" | "rejected";
    docStatus?: "pending" | "verified" | "rejected";
    mimeType?: string;
    documents?: MechanicApplication["documents"];
}) {
    return new MechanicApplication({
        id: APP_ID,
        userId: USER_ID,
        status: overrides?.status ?? "pending",
        serviceModel: "mobile",
        serviceAddress: "12 MG Road, Kochi",
        pincode: "682001",
        experienceYears: 5,
        specializations: [
            {
                categoryId: CATEGORY_ID,
                subcategories: [
                    {
                        subcategoryId: SUBCATEGORY_ID,
                        verificationStatus: overrides?.specStatus ?? "approved",
                    },
                ],
            },
        ],
        supportedVehicleTypes: ["car", "bike"],
        serviceOffered: ["Battery Jumpstart", "Tyre Puncture"],
        documents: overrides?.documents ?? [
            {
                documentType: "id_proof",
                fileKey: "mechanic_verification/65f1/id-card.pdf",
                originalName: "aadhaar.pdf",
                mimeType: overrides?.mimeType ?? "application/pdf",
                verificationStatus: overrides?.docStatus ?? "pending",
                uploadedAt: new Date("2026-11-01T10:00:00.000Z"),
            },
            {
                documentType: "trade_license",
                fileKey: "mechanic_verification/65f1/license.png",
                originalName: "license.png",
                mimeType: "image/png",
                verificationStatus: overrides?.docStatus ?? "verified",
                uploadedAt: new Date("2026-11-01T10:05:00.000Z"),
            },
        ],
    });
}

function createHarness(initialApp?: MechanicApplication) {
    let storedApp: MechanicApplication | null = initialApp ?? createApplication();
    const signedUrlCalls: Array<{ key: string; expiresInSeconds: number | undefined }> = [];

    const users = new Map<string, User>([
        [
            USER_ID,
            new User(
                "Ravi Mechanic",
                "ravi@example.com",
                "+919876543210",
                undefined,
                ["user"],
                USER_ID,
                undefined,
                "LOCAL",
                "active",
                "user"
            ),
        ],
    ]);

    const applicationRepo: IMechanicApplicationRepository = {
        findByUserId: async (userId: string) =>
            storedApp && storedApp.userId === userId ? storedApp : null,
        findById: async (id: string) =>
            storedApp && storedApp.id === id ? storedApp : null,
        findByStatus: async () => (storedApp ? [storedApp] : []),
        findByUserIds: async (userIds: string[]) =>
            storedApp && userIds.includes(storedApp.userId) ? [storedApp] : [],
        create: async (app: MechanicApplication) => {
            storedApp = app;
            return app;
        },
        update: async (id: string, app: MechanicApplication) => {
            if (!storedApp || storedApp.id !== id) return null;
            storedApp = app;
            return app;
        },
        updateServiceLocation: async () => storedApp,
    };

    const userRepo: IUserRepository = {
        findById: async (id: string) => users.get(id) ?? null,
        addRole: async (userId: string, role: UserRole) => {
            const existing = users.get(userId);
            if (!existing) return null;
            const updatedRoles = existing.roles.includes(role)
                ? existing.roles
                : [...existing.roles, role];
            const updated = new User(
                existing.fullName,
                existing.email,
                existing.phoneNumber,
                existing.getpassword(),
                updatedRoles,
                existing.userId,
                existing.googleId,
                existing.authProvider,
                existing.status,
                existing.activeRole
            );
            users.set(userId, updated);
            return updated;
        },
    } as unknown as IUserRepository;

    const categoryRepo: IMechanicCategoryRepository = {
        findAll: async () => [
            new MechanicCategory({
                id: CATEGORY_ID,
                name: "Engine & Drivetrain",
                slug: "engine-drivetrain",
                isActive: true,
                subcategories: [
                    {
                        id: SUBCATEGORY_ID,
                        name: "Alternator Repair",
                        slug: "alternator-repair",
                        isActive: true,
                    },
                ],
            }),
        ],
    } as unknown as IMechanicCategoryRepository;

    const fileStorage: IFileStorageService = {
        upload: async () => "unused",
        delete: async () => undefined,
        getUrl: async (fileKey: string, expiresInSeconds?: number) => {
            signedUrlCalls.push({ key: fileKey, expiresInSeconds });
            return `https://signed.s3.example.com/${encodeURIComponent(fileKey)}?expires=${expiresInSeconds ?? 3600}`;
        },
    };

    return {
        getStoredApp: () => storedApp,
        getUser: () => users.get(USER_ID)!,
        signedUrlCalls,
        applicationRepo,
        userRepo,
        categoryRepo,
        fileStorage,
    };
}

test("MechanicApplicationMapper enriches specialization names and strips fileKey by default", async () => {
    const { categoryRepo } = createHarness();
    const lookupService = new MechanicCategoryLookupService(categoryRepo);
    const categoryMap = await lookupService.getLookupMap();
    const app = createApplication();

    const adminDto = MechanicApplicationMapper.toResponse(app, { categoryMap });
    const firstSpec = adminDto.specializations[0];
    assert.ok(firstSpec);
    assert.equal(firstSpec.categoryName, "Engine & Drivetrain");
    const firstSub = firstSpec.subcategories[0];
    assert.ok(firstSub);
    assert.equal(firstSub.subcategoryName, "Alternator Repair");

    const firstDoc = adminDto.documents[0];
    assert.ok(firstDoc);
    assert.equal(
        "fileKey" in firstDoc,
        false,
        "fileKey must be masked on Admin/Status responses by default"
    );

    const draftDto = MechanicApplicationMapper.toResponse(app, {
        categoryMap,
        includeFileKeys: true,
    });
    const firstDraftDoc = draftDto.documents[0] as { fileKey?: string } | undefined;
    assert.equal(
        firstDraftDoc?.fileKey,
        "mechanic_verification/65f1/id-card.pdf"
    );
});

test("GetMechanicApplicationDocumentUrlUseCase generates short-lived signed URLs for admin & applicant and blocks unauthorized access", async () => {
    const harness = createHarness();
    const useCase = new GetMechanicApplicationDocumentUrlUseCase(
        harness.applicationRepo,
        harness.fileStorage
    );

    const adminView = await useCase.executeForAdmin(APP_ID, "id_proof");
    assert.equal(adminView.documentType, "id_proof");
    assert.equal(adminView.expiresInSeconds, 300);
    assert.equal(adminView.previewSupported, true);
    assert.equal(harness.signedUrlCalls[0]?.key, "mechanic_verification/65f1/id-card.pdf");
    assert.equal(harness.signedUrlCalls[0]?.expiresInSeconds, 300);
    assert.ok(adminView.url.startsWith("https://signed.s3.example.com/"));

    const applicantView = await useCase.executeForApplicant(USER_ID, "trade_license");
    assert.equal(applicantView.documentType, "trade_license");
    assert.equal(applicantView.previewSupported, true);

    await assert.rejects(
        () => useCase.executeForApplicant("65f1a2b3c4d5e6f7a8b9c0ff", "id_proof"),
        /not found/i
    );

    await assert.rejects(
        () => useCase.executeForAdmin("not-an-object-id", "id_proof"),
        /Invalid mechanic application ID/i
    );

    await assert.rejects(
        () => useCase.executeForAdmin(APP_ID, "non_existent_doc"),
        /Document not found/i
    );

    const unsupportedHarness = createHarness(
        createApplication({ mimeType: "application/octet-stream" })
    );
    const unsupportedUseCase = new GetMechanicApplicationDocumentUrlUseCase(
        unsupportedHarness.applicationRepo,
        unsupportedHarness.fileStorage
    );
    const unsupportedView = await unsupportedUseCase.executeForAdmin(APP_ID, "id_proof");
    assert.equal(unsupportedView.previewSupported, false);
});

test("ReviewMechanicDocumentUseCase verifies/rejects individual documents, enforces reason & prevents duplicate review", async () => {
    const harness = createHarness();
    const reviewUseCase = new ReviewMechanicDocumentUseCase(harness.applicationRepo);

    await assert.rejects(
        () =>
            reviewUseCase.execute(APP_ID, "id_proof", ADMIN_ID, {
                decision: "rejected",
                rejectionReason: "   ",
            }),
        /Rejection reason is required/i
    );

    const updated = await reviewUseCase.execute(APP_ID, "id_proof", ADMIN_ID, {
        decision: "rejected",
        rejectionReason: "Document image is blurry",
    });

    const rejectedDoc = updated.documents.find((d) => d.documentType === "id_proof")!;
    assert.equal(rejectedDoc.verificationStatus, "rejected");
    assert.equal(rejectedDoc.rejectionReason, "Document image is blurry");
    assert.equal(rejectedDoc.reviewedBy, ADMIN_ID);
    assert.ok(rejectedDoc.reviewedAt instanceof Date);

    await assert.rejects(
        () =>
            reviewUseCase.execute(APP_ID, "id_proof", ADMIN_ID, {
                decision: "verified",
            }),
        /already been reviewed/i
    );
});

test("ApproveMechanicApplicationUseCase enforces pending/rejected document checks before granting mechanic role", async () => {
    const pendingHarness = createHarness(
        createApplication({
            specStatus: "approved",
            documents: [
                {
                    documentType: "id_proof",
                    fileKey: "k1",
                    originalName: "id.pdf",
                    mimeType: "application/pdf",
                    verificationStatus: "pending",
                },
            ],
        })
    );

    const approvePendingUseCase = new ApproveMechanicApplicationUseCase(
        pendingHarness.applicationRepo,
        pendingHarness.userRepo,
        new FakeTransactionManager()
    );

    await assert.rejects(
        () => approvePendingUseCase.execute(APP_ID, ADMIN_ID),
        /review all submitted documents/i
    );

    const rejectedHarness = createHarness(
        createApplication({
            specStatus: "approved",
            documents: [
                {
                    documentType: "id_proof",
                    fileKey: "k1",
                    originalName: "id.pdf",
                    mimeType: "application/pdf",
                    verificationStatus: "rejected",
                    rejectionReason: "Expired ID",
                },
            ],
        })
    );

    const approveRejectedUseCase = new ApproveMechanicApplicationUseCase(
        rejectedHarness.applicationRepo,
        rejectedHarness.userRepo,
        new FakeTransactionManager()
    );

    await assert.rejects(
        () => approveRejectedUseCase.execute(APP_ID, ADMIN_ID),
        /submitted documents are rejected/i
    );

    const reviewUseCase = new ReviewMechanicDocumentUseCase(pendingHarness.applicationRepo);
    await reviewUseCase.execute(APP_ID, "id_proof", ADMIN_ID, {
        decision: "verified",
    });

    const approvedApp = await approvePendingUseCase.execute(APP_ID, ADMIN_ID);
    assert.equal(approvedApp.status, "approved");
    assert.equal(pendingHarness.getUser().roles.includes("mechanic"), true);
});
