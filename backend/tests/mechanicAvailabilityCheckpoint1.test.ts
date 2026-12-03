import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Request, Response } from "express";

import { MechanicAvailability } from "../src/domain/User/entities/MechanicAvailability.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { User } from "../src/domain/User/entities/User.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import type { IMechanicAvailabilityRepository } from "../src/domain/repositories/IMechanicAvailabilityRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import type { IMechanicNotificationService } from "../src/application/interfaces/mechanic/IMechanicNotificationService.js";
import { calculateDistanceKm } from "../src/shared/utils/haversine.js";

import { DEFAULT_EMERGENCY_LOCATION_FRESHNESS_MINUTES } from "../src/application/constants/emergencyConfig.js";
import { GetMechanicAvailabilityUseCase } from "../src/application/useCase/mechanic/GetMechanicAvailabilityUseCase.js";
import { UpdateMechanicAvailabilityUseCase } from "../src/application/useCase/mechanic/UpdateMechanicAvailabilityUseCase.js";
import { CreateEmergencyRequestUseCase } from "../src/application/useCase/emergency/CreateEmergencyRequestUseCase.js";
import { CreateEmerencyRequestValidator } from "../src/application/validators/CreateEmergencyRequestValidator.js";
import { MechanicEmergencyController } from "../src/presentation/controllers/mechanic/MechanicEmergencyController.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

function createInMemoryAvailabilityRepo() {
    const store = new Map<string, MechanicAvailability>();
    let upsertCalls = 0;
    let statusUpdateCalls = 0;

    const repo: IMechanicAvailabilityRepository = {
        upsert: async (mechanicId, isAvailable, latitude, longitude) => {
            upsertCalls++;
            const entity = new MechanicAvailability(
                mechanicId,
                isAvailable,
                latitude,
                longitude,
                `avail_${mechanicId}`,
                new Date()
            );
            store.set(mechanicId, entity);
            return entity;
        },
        updateAvailabilityStatus: async (mechanicId, isAvailable) => {
            statusUpdateCalls++;
            const existing = store.get(mechanicId);
            if (!existing) {
                return null;
            }
            const updated = new MechanicAvailability(
                existing.mechanicId,
                isAvailable,
                existing.latitude,
                existing.longitude,
                existing.id,
                new Date()
            );
            store.set(mechanicId, updated);
            return updated;
        },
        findByMechanicId: async (mechanicId) => store.get(mechanicId) ?? null,
        findNearbyAvailableMechanics: async (lat, lng, radiusKm) => {
            return Array.from(store.values()).filter((a) => {
                if (!a.isAvailable) return false;
                return calculateDistanceKm(lat, lng, a.latitude, a.longitude) <= radiusKm;
            });
        },
    };

    return {
        store,
        repo,
        getUpsertCalls: () => upsertCalls,
        getStatusUpdateCalls: () => statusUpdateCalls,
    };
}

function createController(
    getUseCase: GetMechanicAvailabilityUseCase,
    updateUseCase: UpdateMechanicAvailabilityUseCase
) {
    const unused = {} as never;
    return new MechanicEmergencyController(
        updateUseCase,
        unused,
        unused,
        unused,
        unused,
        unused,
        unused,
        unused,
        getUseCase
    );
}

function mockRes() {
    let statusCode = 0;
    let payload: unknown;
    const res = {
        status(code: number) {
            statusCode = code;
            return this;
        },
        json(data: unknown) {
            payload = data;
            return this;
        },
    } as unknown as Response;

    return {
        res,
        getStatus: () => statusCode,
        getPayload: () => payload as { success: boolean; message: string; data: unknown },
    };
}

test("GET availability: returns uninitialized state when absent, persisted fresh state when online, and false freshness when stale", async () => {
    const { store, repo } = createInMemoryAvailabilityRepo();
    const getUseCase = new GetMechanicAvailabilityUseCase(repo);

    // 4. Uninitialized state when no record exists
    const initial = await getUseCase.execute("mech_1");
    assert.deepEqual(initial, {
        isAvailable: false,
        latitude: null,
        longitude: null,
        updatedAt: null,
        locationFresh: false,
    });

    // 1, 2, 3. Persisted fresh availability state + coordinates
    await repo.upsert("mech_1", true, 8.5241, 76.9366);
    const fresh = await getUseCase.execute("mech_1");
    assert.equal(fresh.isAvailable, true);
    assert.equal(fresh.latitude, 8.5241);
    assert.equal(fresh.longitude, 76.9366);
    assert.ok(typeof fresh.updatedAt === "string");
    assert.equal(fresh.locationFresh, true);

    // 3. Stale timestamp (> DEFAULT_EMERGENCY_LOCATION_FRESHNESS_MINUTES) yields locationFresh: false
    const staleDate = new Date(
        Date.now() - (DEFAULT_EMERGENCY_LOCATION_FRESHNESS_MINUTES + 5) * 60 * 1000
    );
    store.set(
        "mech_1",
        new MechanicAvailability("mech_1", true, 8.5241, 76.9366, "avail_mech_1", staleDate)
    );
    const stale = await getUseCase.execute("mech_1");
    assert.equal(stale.isAvailable, true);
    assert.equal(stale.latitude, 8.5241);
    assert.equal(stale.longitude, 76.9366);
    assert.equal(stale.locationFresh, false);
});

test("GET availability controller & route enforce mechanic auth, role isolation, and cannot access another mechanic", async () => {
    const { repo } = createInMemoryAvailabilityRepo();
    await repo.upsert("mech_self", true, 9.9312, 76.2673);
    await repo.upsert("mech_other", true, 10.5276, 76.2144);

    const controller = createController(
        new GetMechanicAvailabilityUseCase(repo),
        new UpdateMechanicAvailabilityUseCase(repo)
    );

    // Unauthenticated rejected cleanly
    const unauthMock = mockRes();
    await controller.getAvailability({} as Request, unauthMock.res);
    assert.equal(unauthMock.getStatus(), 401);

    // Even if client passes another mechanicId in query/params/body, authenticated userId is always used
    const authMock = mockRes();
    await controller.getAvailability(
        {
            user: { userId: "mech_self", email: "m@test.com", roles: ["mechanic"], activeRole: "mechanic" },
            query: { mechanicId: "mech_other" },
            params: { mechanicId: "mech_other" },
            body: { mechanicId: "mech_other" },
        } as unknown as Request,
        authMock.res
    );
    assert.equal(authMock.getStatus(), 200);
    const body = authMock.getPayload() as { success: boolean; data: { latitude: number; longitude: number } };
    assert.equal(body.success, true);
    assert.equal(body.data.latitude, 9.9312);
    assert.equal(body.data.longitude, 76.2673);

    // Role middleware rejects "user" & allows "mechanic"
    let nextCalledWith: unknown = null;
    authorizeRoles("mechanic")(
        { user: { userId: "u1", roles: ["user"], activeRole: "user" } } as unknown as Request,
        mockRes().res,
        (err?: unknown) => {
            nextCalledWith = err ?? "ok";
        }
    );
    assert.notEqual(nextCalledWith, "ok");

    let mechNext: unknown = null;
    authorizeRoles("mechanic")(
        { user: { userId: "mech_self", roles: ["mechanic"], activeRole: "mechanic" } } as unknown as Request,
        mockRes().res,
        (err?: unknown) => {
            mechNext = err ?? "ok";
        }
    );
    assert.equal(mechNext, "ok");

    // Verify route registration in mechanicRoutes.ts
    const routesSource = fs.readFileSync(
        path.resolve(backendRoot, "src/presentation/routes/mechanicRoutes.ts"),
        "utf8"
    );
    assert.match(routesSource, /mechanicRouter\.get\(\s*"\/availability"/);
    assert.match(routesSource, /mechanicEmergencyController\.getAvailability/);
});

test("UpdateMechanicAvailabilityUseCase validates Online coordinates and preserves saved coordinates when going Offline", async () => {
    const { store, repo, getUpsertCalls, getStatusUpdateCalls } =
        createInMemoryAvailabilityRepo();
    const updateUseCase = new UpdateMechanicAvailabilityUseCase(repo);

    // 2–8. Reject invalid online coordinates
    const invalidOnlineCases: Array<[number | undefined, number | undefined, string]> = [
        [undefined, 76.9366, "missing latitude"],
        [8.5241, undefined, "missing longitude"],
        [Number.NaN, 76.9366, "NaN latitude"],
        [8.5241, Number.NaN, "NaN longitude"],
        [Number.POSITIVE_INFINITY, 76.9366, "Infinity latitude"],
        [8.5241, Number.NEGATIVE_INFINITY, "-Infinity longitude"],
        [-91, 76.9366, "latitude < -90"],
        [91, 76.9366, "latitude > 90"],
        [8.5241, -181, "longitude < -180"],
        [8.5241, 181, "longitude > 180"],
        [0, 0, "(0, 0) coordinates"],
    ];

    for (const [lat, lng, label] of invalidOnlineCases) {
        await assert.rejects(
            () => updateUseCase.execute("mech_1", true, lat, lng),
            (err) => err instanceof BadRequest,
            `Expected BadRequest for ${label}`
        );
    }
    assert.equal(getUpsertCalls(), 0);

    // 1. Valid coordinates allow going Online
    const online = await updateUseCase.execute("mech_1", true, 8.5241, 76.9366);
    assert.equal(online.isAvailable, true);
    assert.equal(online.latitude, 8.5241);
    assert.equal(online.longitude, 76.9366);
    assert.equal(online.locationFresh, true);
    assert.equal(getUpsertCalls(), 1);

    // 9, 10, 11. Going Offline updates isAvailable to false WITHOUT overwriting stored coords with (0,0)
    const offlineWithZeroPassed = await updateUseCase.execute("mech_1", false, 0, 0);
    assert.equal(offlineWithZeroPassed.isAvailable, false);
    assert.equal(offlineWithZeroPassed.latitude, 8.5241);
    assert.equal(offlineWithZeroPassed.longitude, 76.9366);
    assert.equal(getStatusUpdateCalls(), 1);
    assert.equal(getUpsertCalls(), 1, "Going offline must not call upsert()");

    const persisted = store.get("mech_1");
    assert.equal(persisted?.isAvailable, false);
    assert.equal(persisted?.latitude, 8.5241);
    assert.equal(persisted?.longitude, 76.9366);

    // 12. Going Offline works even without coordinates & when no prior record exists
    const offlineWithoutCoords = await updateUseCase.execute("mech_1", false);
    assert.equal(offlineWithoutCoords.isAvailable, false);
    assert.equal(offlineWithoutCoords.latitude, 8.5241);

    const offlineUninitialized = await updateUseCase.execute("mech_never_online", false);
    assert.deepEqual(offlineUninitialized, {
        isAvailable: false,
        latitude: null,
        longitude: null,
        updatedAt: null,
        locationFresh: false,
    });
    assert.equal(store.has("mech_never_online"), false);
});

test("Regression: 5 km discovery, 10 km fallback, offline exclusion, stale exclusion, and searching fallback remain intact", async () => {
    const { store, repo: availabilityRepo } = createInMemoryAvailabilityRepo();
    const updateAvailability = new UpdateMechanicAvailabilityUseCase(availabilityRepo);

    const requests = new Map<string, EmergencyRequest>();
    let reqSeq = 1;
    const emergencyRepo: IEmergencyRequestRepository = {
        create: async (req: EmergencyRequest) => {
            const saved = new EmergencyRequest(
                req.userId,
                req.vehicleId,
                req.location,
                req.emergencyIssueCategory,
                req.issueTitle,
                req.issueDescription,
                req.issueImages,
                req.status,
                req.assignedMechanicId,
                req.rejectedByMechanicIds,
                `req_${reqSeq++}`,
                new Date()
            );
            requests.set(saved.id!, saved);
            return saved;
        },
        findActiveByUserId: async () => null,
        findActiveAssignedMechanicIds: async () => new Set<string>(),
    } as unknown as IEmergencyRequestRepository;

    const customerCoords = { latitude: 8.5568, longitude: 76.8816 };

    const users = new Map<string, User>([
        ["mech_near", new User("Near", "near@test.com", "9000000001", undefined, ["mechanic"], "mech_near", undefined, "LOCAL", "active", "mechanic")],
        ["mech_10km", new User("Far", "far@test.com", "9000000002", undefined, ["mechanic"], "mech_10km", undefined, "LOCAL", "active", "mechanic")],
        ["mech_stale", new User("Stale", "stale@test.com", "9000000003", undefined, ["mechanic"], "mech_stale", undefined, "LOCAL", "active", "mechanic")],
    ]);

    const apps = new Map<string, MechanicApplication>([
        ["mech_near", new MechanicApplication({ id: "a1", userId: "mech_near", status: "approved", supportedVehicleTypes: ["car"], serviceOffered: ["Battery"] })],
        ["mech_10km", new MechanicApplication({ id: "a2", userId: "mech_10km", status: "approved", supportedVehicleTypes: ["car"], serviceOffered: ["Battery"] })],
        ["mech_stale", new MechanicApplication({ id: "a3", userId: "mech_stale", status: "approved", supportedVehicleTypes: ["car"], serviceOffered: ["Battery"] })],
    ]);

    const vehicleRepo: IVehicleRepository = {
        findById: async () =>
            new Vehicle("cust_1", "KL01AB1234", "car", "Hyundai", "i20", 2022, "petrol", "Silver", undefined, undefined, undefined, "veh_1"),
    } as unknown as IVehicleRepository;

    const notifiedIds: string[] = [];
    const notifService: IMechanicNotificationService = {
        notifyNewEmergencyRequest: async (mechanicId) => {
            notifiedIds.push(mechanicId);
        },
        notifyRequestTaken: async () => undefined,
        notifyCustomerRequestUpdated: async () => undefined,
        notifyMechanicRequestUpdated: async () => undefined,
    };

    const createUseCase = new CreateEmergencyRequestUseCase(
        emergencyRepo,
        vehicleRepo,
        new CreateEmerencyRequestValidator(),
        availabilityRepo,
        notifService,
        { findByIds: async (ids) => ids.map((id) => users.get(id)).filter((u): u is User => Boolean(u)) } as IUserRepository,
        { findByUserIds: async (ids) => ids.map((id) => apps.get(id)).filter((a): a is MechanicApplication => Boolean(a)) } as IMechanicApplicationRepository
    );

    // Near mechanic ~2 km away; 10km mechanic ~7.5 km away; stale mechanic ~2 km away with 90m-old timestamp
    await updateAvailability.execute("mech_near", true, 8.57, 76.8816);
    await updateAvailability.execute("mech_10km", true, 8.624, 76.8816);
    store.set(
        "mech_stale",
        new MechanicAvailability(
            "mech_stale",
            true,
            8.56,
            76.8816,
            "avail_stale",
            new Date(Date.now() - 90 * 60 * 1000)
        )
    );

    // 1. Primary 5 km discovery picks mech_near and excludes mech_stale
    const r1 = await createUseCase.execute("cust_1", {
        vehicleId: "veh_1",
        location: customerCoords,
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead",
        issueDescription: "Engine will not crank",
    });
    assert.equal(r1.discoverySummary?.searchRadiusKm, 5);
    assert.equal(r1.discoverySummary?.fallbackUsed, false);
    assert.deepEqual(notifiedIds, ["mech_near"]);

    // 2. Near mechanic goes Offline -> coords preserved, excluded from discovery -> 10 km fallback finds mech_10km
    notifiedIds.length = 0;
    await updateAvailability.execute("mech_near", false);
    assert.equal(store.get("mech_near")?.latitude, 8.57);

    const r2 = await createUseCase.execute("cust_1", {
        vehicleId: "veh_1",
        location: customerCoords,
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead 2",
        issueDescription: "Still will not start",
    });
    assert.equal(r2.discoverySummary?.searchRadiusKm, 10);
    assert.equal(r2.discoverySummary?.fallbackUsed, true);
    assert.deepEqual(notifiedIds, ["mech_10km"]);

    // 3. 10 km mechanic goes Offline -> searching ticket created with 0 matches
    notifiedIds.length = 0;
    await updateAvailability.execute("mech_10km", false);
    const r3 = await createUseCase.execute("cust_1", {
        vehicleId: "veh_1",
        location: customerCoords,
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead 3",
        issueDescription: "Need jumpstart",
    });
    assert.equal(r3.status, "searching");
    assert.equal(r3.discoverySummary?.matchedMechanicsCount, 0);
    assert.equal(r3.discoverySummary?.searchRadiusKm, null);
    assert.deepEqual(notifiedIds, []);
});
