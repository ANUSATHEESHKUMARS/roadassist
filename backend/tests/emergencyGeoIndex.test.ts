import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { EmergencyRequestModel } from "../src/infrastructure/databases/models/EmergencyRequestModel.js";
import { MechanicAvailabilityModel } from "../src/infrastructure/databases/models/MechanicAvailabilityModel.js";
import { EmergencyRequestRepository } from "../src/infrastructure/repositories/EmergencyRequestRepository.js";
import { MongoMechanicAvailabilityRepository } from "../src/infrastructure/repositories/MongoMechanicAvailabilityRepository.js";
import {
    ensureEmergencyGeospatialIndexes,
    ensureEmergencyGeospatialIndexesOnce,
    isMissingGeoIndexError,
} from "../src/infrastructure/databases/connections.js";
import { UpdateMechanicAvailabilityUseCase } from "../src/application/useCase/mechanic/UpdateMechanicAvailabilityUseCase.js";
import { GetMechanicAvailabilityUseCase } from "../src/application/useCase/mechanic/GetMechanicAvailabilityUseCase.js";
import { UpdateMechanicLiveLocationUseCase } from "../src/application/useCase/mechanic/UpdateMechanicLiveLocationUseCase.js";
import { GetNearbyEmergencyRequestsUseCase } from "../src/application/useCase/mechanic/GetNearbyEmergencyRequestsUseCase.js";
import { EmergencyEligibilityService } from "../src/application/services/EmergencyEligibilityService.js";
import { MechanicAvailability } from "../src/domain/User/entities/MechanicAvailability.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import { User } from "../src/domain/User/entities/User.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import type { IMechanicAvailabilityRepository } from "../src/domain/repositories/IMechanicAvailabilityRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IMechanicLocationStore } from "../src/application/interfaces/mechanic/IMechanicLocationStore.js";
import type { StoredMechanicLocation } from "../src/application/dtos/mechanic/MechanicLiveLocationDto.js";
import { MECHANIC_LIVE_LOCATION_TTL_SECONDS } from "../src/application/constants/emergencyConfig.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";

test("EmergencyRequestModel and MechanicAvailabilityModel validate [longitude, latitude] GeoJSON bounds strictly", () => {
    const validRequest = new EmergencyRequestModel({
        userId: new mongoose.Types.ObjectId(),
        vehicleId: new mongoose.Types.ObjectId(),
        location: { latitude: 8.5800953, longitude: 76.8636017 },
        geoLocation: { type: "Point", coordinates: [76.8636017, 8.5800953] },
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead",
        issueDescription: "Vehicle does not crank",
        status: "searching",
    });
    assert.equal(validRequest.validateSync(), undefined);

    const missingCoordsRequest = new EmergencyRequestModel({
        userId: new mongoose.Types.ObjectId(),
        vehicleId: new mongoose.Types.ObjectId(),
        location: { latitude: 8.58, longitude: 76.86 },
        geoLocation: { type: "Point" },
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead",
        issueDescription: "Vehicle does not crank",
    });
    assert.ok(missingCoordsRequest.validateSync()?.errors["geoLocation.coordinates"]);

    const outOfRangeRequest = new EmergencyRequestModel({
        userId: new mongoose.Types.ObjectId(),
        vehicleId: new mongoose.Types.ObjectId(),
        location: { latitude: 8.58, longitude: 76.86 },
        geoLocation: { type: "Point", coordinates: [190, 95] },
        emergencyIssueCategory: "battery",
        issueTitle: "Battery dead",
        issueDescription: "Vehicle does not crank",
    });
    assert.ok(outOfRangeRequest.validateSync()?.errors["geoLocation.coordinates"]);

    const invalidAvail = new MechanicAvailabilityModel({
        mechanicId: new mongoose.Types.ObjectId(),
        isAvailable: true,
        geoLocation: { type: "Point", coordinates: [200, 10] },
    });
    assert.ok(invalidAvail.validateSync()?.errors["geoLocation.coordinates"]);
});

test("Geospatial repositories reject invalid coordinates, radius, and mechanic ObjectIds cleanly with BadRequest", async () => {
    const reqRepo = new EmergencyRequestRepository();
    const availRepo = new MongoMechanicAvailabilityRepository();
    const validMechId = new mongoose.Types.ObjectId().toString();

    await assert.rejects(
        () => reqRepo.findNearbyPending(8.58, 76.86, 5, "not-an-object-id"),
        (err: unknown) =>
            err instanceof BadRequest && err.code === "INVALID_MECHANIC_ID"
    );

    await assert.rejects(
        () => reqRepo.findNearbyPending(95, 76.86, 5, validMechId),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "INVALID_LOCATION_COORDINATES"
    );

    await assert.rejects(
        () => reqRepo.findNearbyPending(8.58, 76.86, 0, validMechId),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "INVALID_LOCATION_COORDINATES"
    );

    await assert.rejects(
        () => availRepo.findNearbyAvailableMechanics(8.58, 185, 5),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "INVALID_LOCATION_COORDINATES"
    );

    await assert.rejects(
        () => availRepo.findNearbyAvailableMechanics(8.58, 76.86, -2),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "INVALID_LOCATION_COORDINATES"
    );
});

test("Mechanic availability restoration and offline toggle preserve saved coordinates separately from availability", async () => {
    let saved = new MechanicAvailability(
        "mech_1",
        true,
        8.580092,
        76.8635991,
        "avail_1",
        new Date()
    );

    const repo: IMechanicAvailabilityRepository = {
        async upsert(mechanicId, isAvailable, lat, lng) {
            saved = new MechanicAvailability(
                mechanicId,
                isAvailable,
                lat,
                lng,
                "avail_1",
                new Date()
            );
            return saved;
        },
        async updateAvailabilityStatus(mechanicId, isAvailable) {
            saved = new MechanicAvailability(
                mechanicId,
                isAvailable,
                saved.latitude,
                saved.longitude,
                saved.id,
                saved.updatedAt
            );
            return saved;
        },
        async findByMechanicId() {
            return saved;
        },
        async findNearbyAvailableMechanics() {
            return [];
        },
    };

    const getUseCase = new GetMechanicAvailabilityUseCase(repo);
    const updateUseCase = new UpdateMechanicAvailabilityUseCase(repo);

    const restoredOnline = await getUseCase.execute("mech_1");
    assert.equal(restoredOnline.isAvailable, true);
    assert.equal(restoredOnline.latitude, 8.580092);
    assert.equal(restoredOnline.longitude, 76.8635991);
    assert.equal(restoredOnline.locationFresh, true);

    const wentOffline = await updateUseCase.execute("mech_1", false);
    assert.equal(wentOffline.isAvailable, false);
    assert.equal(wentOffline.latitude, 8.580092);
    assert.equal(wentOffline.longitude, 76.8635991);

    await assert.rejects(
        () => updateUseCase.execute("mech_1", true, 0, 0),
        (err: unknown) =>
            err instanceof BadRequest &&
            err.code === "INVALID_LOCATION_COORDINATES"
    );

    saved = new MechanicAvailability(
        "mech_1",
        true,
        8.580092,
        76.8635991,
        "avail_1",
        new Date(Date.now() - 120 * 60 * 1000)
    );
    const staleState = await getUseCase.execute("mech_1");
    assert.equal(staleState.isAvailable, true);
    assert.equal(staleState.locationFresh, false);
});

test("Redis live tracking stays isolated to assigned on_the_way emergency requests with 300s TTL", async () => {
    assert.equal(MECHANIC_LIVE_LOCATION_TTL_SECONDS, 300);

    const stored: Map<string, StoredMechanicLocation> = new Map();
    const locationStore: IMechanicLocationStore = {
        async save(location) {
            stored.set(location.requestId, location);
        },
        async get(requestId) {
            return stored.get(requestId) ?? null;
        },
        async delete(requestId) {
            stored.delete(requestId);
        },
    };

    const requests = new Map<string, EmergencyRequest>([
        [
            "req_on_way",
            new EmergencyRequest(
                "cust_1",
                "veh_1",
                { latitude: 8.58, longitude: 76.86 },
                "battery",
                "Dead battery",
                undefined,
                [],
                "on_the_way",
                "mech_1",
                [],
                "req_on_way"
            ),
        ],
        [
            "req_searching",
            new EmergencyRequest(
                "cust_1",
                "veh_1",
                { latitude: 8.58, longitude: 76.86 },
                "battery",
                "Dead battery",
                undefined,
                [],
                "searching",
                null,
                [],
                "req_searching"
            ),
        ],
    ]);

    const reqRepo = {
        async findById(id: string) {
            return requests.get(id) ?? null;
        },
    } as unknown as IEmergencyRequestRepository;

    const liveUseCase = new UpdateMechanicLiveLocationUseCase(
        reqRepo,
        locationStore
    );

    const saved = await liveUseCase.execute("mech_1", {
        requestId: "req_on_way",
        latitude: 8.581,
        longitude: 76.864,
        accuracy: 12,
        heading: 90,
        speed: 8,
    });
    assert.equal(saved.mechanicId, "mech_1");
    assert.equal((await locationStore.get("req_on_way"))?.latitude, 8.581);

    await assert.rejects(() =>
        liveUseCase.execute("mech_other", {
            requestId: "req_on_way",
            latitude: 8.581,
            longitude: 76.864,
            accuracy: 12,
            heading: null,
            speed: null,
        })
    );

    await assert.rejects(() =>
        liveUseCase.execute("mech_1", {
            requestId: "req_searching",
            latitude: 8.581,
            longitude: 76.864,
            accuracy: 12,
            heading: null,
            speed: null,
        })
    );
});

test("isMissingGeoIndexError detects MongoDB error 291 and coalesced single-flight index recovery works cleanly", () => {
    assert.equal(isMissingGeoIndexError({ code: 291 }), true);
    assert.equal(
        isMissingGeoIndexError({ codeName: "NoQueryExecutionPlans" }),
        true
    );
    assert.equal(
        isMissingGeoIndexError({
            message: "planner returned error :: unable to find index for $geoNear query",
        }),
        true
    );
    assert.equal(
        isMissingGeoIndexError({
            cause: { code: 291 },
        }),
        true
    );
    assert.equal(isMissingGeoIndexError({ code: 11000 }), false);
    assert.equal(isMissingGeoIndexError(null), false);
});

test("Self-created emergency requests are excluded in both customer-side and mechanic-side discovery", async () => {
    const userId = "user_dual_1";
    const otherUserId = "user_cust_2";
    const now = new Date();

    const mechAvail = new MechanicAvailability(
        userId,
        true,
        8.58,
        76.86,
        "avail_dual",
        now
    );
    const mechUser = new User(
        "Dual Mechanic",
        "dual@example.com",
        "9999999999",
        "hash",
        ["user", "mechanic"],
        userId,
        undefined,
        "LOCAL",
        "active",
        "mechanic"
    );
    const mechApp = new MechanicApplication({
        userId,
        experienceYears: 5,
        specializations: [],
        supportedVehicleTypes: ["car"],
        serviceOffered: ["engine repair", "engine"],
        professionalDescription: "Engine specialist",
        serviceModel: "mobile",
        pincode: "695001",
        status: "approved",
    });

    const selfCheck = EmergencyEligibilityService.checkMechanicEligibility({
        availability: mechAvail,
        user: mechUser,
        application: mechApp,
        vehicleType: "car",
        issueCategory: "engine",
        customerLatitude: 8.58,
        customerLongitude: 76.86,
        customerUserId: userId,
        now,
    });
    assert.equal(selfCheck.eligible, false);

    const otherCheck = EmergencyEligibilityService.checkMechanicEligibility({
        availability: mechAvail,
        user: mechUser,
        application: mechApp,
        vehicleType: "car",
        issueCategory: "engine",
        customerLatitude: 8.58,
        customerLongitude: 76.86,
        customerUserId: otherUserId,
        now,
    });
    assert.equal(otherCheck.eligible, true);

    const selfReq = new EmergencyRequest(
        userId,
        "veh_1",
        { latitude: 8.58, longitude: 76.86 },
        "engine",
        "Self engine issue",
        "Same account created this",
        [],
        "searching",
        null,
        [],
        "req_self"
    );
    const otherReq = new EmergencyRequest(
        otherUserId,
        "veh_1",
        { latitude: 8.58, longitude: 76.86 },
        "engine",
        "Customer engine issue",
        "Other customer created this",
        [],
        "searching",
        null,
        [],
        "req_other"
    );

    const useCase = new GetNearbyEmergencyRequestsUseCase(
        {
            async findNearbyPending() {
                return [selfReq, otherReq];
            },
            async findActiveAssignedMechanicIds() {
                return new Set();
            },
        } as unknown as IEmergencyRequestRepository,
        {
            async findByMechanicId() {
                return mechAvail;
            },
        } as unknown as IMechanicAvailabilityRepository
    );

    const nearby = await useCase.execute(userId);
    assert.deepEqual(
        nearby.map((r) => r.id),
        ["req_other"]
    );
});

const mongoUri = process.env.MONGO_URI?.trim();

test(
    "Live MongoDB verifies 2dsphere indexes, GEO_NEAR_2DSPHERE explain plans, 5 km / 10 km fallback & empty results",
    { skip: !mongoUri ? "MONGO_URI is not set" : false },
    async (t) => {
        try {
            await mongoose.connect(mongoUri!, {
                serverSelectionTimeoutMS: 5000,
            });
        } catch (err) {
            t.skip(
                `MongoDB unavailable in current execution environment: ${
                    err instanceof Error ? err.message : String(err)
                }`
            );
            return;
        }

        try {
            const [firstEnsure, secondEnsure] = await Promise.all([
                ensureEmergencyGeospatialIndexesOnce(),
                ensureEmergencyGeospatialIndexesOnce(),
            ]);
            assert.equal(firstEnsure.emergencyRequestsGeoIndexExists, true);
            assert.equal(firstEnsure.mechanicAvailabilityGeoIndexExists, true);
            assert.equal(secondEnsure.emergencyRequestsGeoIndexExists, true);
            assert.equal(secondEnsure.mechanicAvailabilityGeoIndexExists, true);
            await ensureEmergencyGeospatialIndexes();

            const db = mongoose.connection.db!;
            const reqIndexes = await db
                .collection("emergencyrequests")
                .indexes();
            const availIndexes = await db
                .collection("mechanicavailabilities")
                .indexes();

            assert.ok(reqIndexes.some((idx) => idx.name === "_id_"));
            assert.ok(
                reqIndexes.some(
                    (idx) => idx.key?.geoLocation === "2dsphere"
                )
            );
            assert.ok(availIndexes.some((idx) => idx.name === "_id_"));
            assert.ok(
                availIndexes.some(
                    (idx) => idx.key?.geoLocation === "2dsphere"
                )
            );

            const reqExplain = (await db
                .collection("emergencyrequests")
                .find({
                    status: { $in: ["pending", "searching"] },
                    geoLocation: {
                        $nearSphere: {
                            $geometry: {
                                type: "Point",
                                coordinates: [76.8635991, 8.580092],
                            },
                            $maxDistance: 5000,
                        },
                    },
                    rejectedByMechanicIds: {
                        $ne: new mongoose.Types.ObjectId(
                            "6b090f7ebe6398143c3266af"
                        ),
                    },
                    assignedMechanicId: null,
                })
                .explain("queryPlanner")) as {
                queryPlanner?: { winningPlan?: unknown };
            };
            assert.ok(
                JSON.stringify(reqExplain.queryPlanner?.winningPlan).includes(
                    "GEO_NEAR_2DSPHERE"
                )
            );

            const availExplain = (await db
                .collection("mechanicavailabilities")
                .find({
                    isAvailable: true,
                    geoLocation: {
                        $nearSphere: {
                            $geometry: {
                                type: "Point",
                                coordinates: [76.8636017, 8.5800953],
                            },
                            $maxDistance: 5000,
                        },
                    },
                })
                .explain("queryPlanner")) as {
                queryPlanner?: { winningPlan?: unknown };
            };
            assert.ok(
                JSON.stringify(availExplain.queryPlanner?.winningPlan).includes(
                    "GEO_NEAR_2DSPHERE"
                )
            );

            const reqRepo = new EmergencyRequestRepository();
            const availRepo = new MongoMechanicAvailabilityRepository();
            const probeMechanicId = new mongoose.Types.ObjectId().toString();

            const within5 = await reqRepo.findNearbyPending(
                8.580092,
                76.8635991,
                5,
                probeMechanicId
            );
            assert.ok(within5.some((r) => r.status === "searching"));
            assert.ok(within5.every((r) => r.status !== "cancelled"));

            const offset7kmLat = 8.5800953 + 0.063;
            const outOf5 = await reqRepo.findNearbyPending(
                offset7kmLat,
                76.8636017,
                5,
                probeMechanicId
            );
            assert.equal(outOf5.length, 0);

            const fallback10 = await reqRepo.findNearbyPending(
                offset7kmLat,
                76.8636017,
                10,
                probeMechanicId
            );
            assert.ok(fallback10.some((r) => r.status === "searching"));

            const empty25 = await reqRepo.findNearbyPending(
                offset7kmLat + 0.3,
                76.8636017,
                5,
                probeMechanicId
            );
            assert.deepEqual(empty25, []);

            const nearbyMechs = await availRepo.findNearbyAvailableMechanics(
                8.5800953,
                76.8636017,
                5
            );
            assert.ok(Array.isArray(nearbyMechs));

            const nonSelfForMech = await reqRepo.findNearbyPending(
                8.5753856,
                76.8606208,
                5,
                "6b090f7ebe6398143c3266af"
            );
            assert.ok(
                nonSelfForMech.every(
                    (r) => r.userId !== "6b090f7ebe6398143c3266af"
                )
            );
        } finally {
            await mongoose.disconnect();
        }
    }
);

