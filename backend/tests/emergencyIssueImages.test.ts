import test from "node:test";
import assert from "node:assert/strict";

import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import {
    DEFAULT_EMERGENCY_IMAGE_URL_TTL_SECONDS,
    resolveIssueImageUrls,
} from "../src/application/services/resolveIssueImageUrls.js";
import { GetEmergencyRequestStatusUseCase } from "../src/application/useCase/emergency/GetEmergencyRequestStatusUseCase.js";
import { GetAssignedEmergencyRequestDetailsUseCase } from "../src/application/useCase/mechanic/GetMechanicAssignedRequestUseCase.js";

function createRequest(issueImages: string[]): EmergencyRequest {
    return new EmergencyRequest(
        "user_owner_1",
        "veh_1",
        { latitude: 9.9312, longitude: 76.2673, address: "MG Road, Kochi" },
        "battery",
        "Dead battery",
        "Car refuses to crank",
        issueImages,
        "assigned",
        "mech_assigned_1",
        [],
        "req_1",
        new Date("2026-11-01T10:00:00.000Z")
    );
}

test("resolveIssueImageUrls signs multiple S3 keys, keeps HTTP URLs, and skips invalid/failed entries", async () => {
    const requestedKeys: Array<{ key: string; ttl: number | undefined }> = [];

    const storage: IFileStorageService = {
        upload: async () => "unused",
        delete: async () => undefined,
        getUrl: async (key: string, expiresInSeconds?: number) => {
            requestedKeys.push({ key, ttl: expiresInSeconds });
            if (key.includes("broken-s3-key")) {
                throw new Error("S3 presign failure");
            }
            return `https://bucket.s3.ap-south-1.amazonaws.com/${key}?X-Amz-Expires=${expiresInSeconds}`;
        },
    };

    const result = await resolveIssueImageUrls(
        [
            "roadassist/emergency-issue/user_1/17700001",
            "https://cdn.example.com/already-signed.jpg",
            "roadassist/emergency-issue/user_1/broken-s3-key",
            "   ",
            "javascript:alert(1)",
            "../etc/passwd",
            "roadassist/emergency-issue/user_1/17700002",
        ],
        storage
    );

    assert.equal(result.length, 3);
    assert.ok(
        result[0]?.startsWith(
            "https://bucket.s3.ap-south-1.amazonaws.com/roadassist/emergency-issue/user_1/17700001"
        )
    );
    assert.equal(result[1], "https://cdn.example.com/already-signed.jpg");
    assert.ok(
        result[2]?.startsWith(
            "https://bucket.s3.ap-south-1.amazonaws.com/roadassist/emergency-issue/user_1/17700002"
        )
    );

    assert.equal(requestedKeys.length, 3);
    assert.equal(requestedKeys[0]?.ttl, DEFAULT_EMERGENCY_IMAGE_URL_TTL_SECONDS);

    assert.deepEqual(await resolveIssueImageUrls([], storage), []);
    assert.deepEqual(await resolveIssueImageUrls(undefined, storage), []);
});

test("GetEmergencyRequestStatusUseCase resolves private S3 issueImages for owner and blocks unauthorized user", async () => {
    const storedRequest = createRequest([
        "roadassist/emergency-issue/user_owner_1/1111",
        "roadassist/emergency-issue/user_owner_1/2222",
    ]);

    const repo = {
        findByIdPopulated: async (id: string) =>
            id === "req_1"
                ? {
                      request: storedRequest,
                      mechanicDetails: {
                          fullName: "Arun Mechanic",
                          email: "arun@example.com",
                          phoneNumber: "9876543210",
                      },
                  }
                : null,
    } as unknown as IEmergencyRequestRepository;

    const storage: IFileStorageService = {
        upload: async () => "unused",
        delete: async () => undefined,
        getUrl: async (key: string, ttl = 3600) =>
            `https://signed.example.com/${key}?expires=${ttl}`,
    };

    const useCase = new GetEmergencyRequestStatusUseCase(
        repo,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        storage
    );

    const statusData = await useCase.execute("req_1", "user_owner_1");
    assert.equal(statusData.request.issueImages.length, 2);
    assert.equal(
        statusData.request.issueImages[0],
        "https://signed.example.com/roadassist/emergency-issue/user_owner_1/1111?expires=900"
    );
    assert.equal(
        statusData.request.issueImages[1],
        "https://signed.example.com/roadassist/emergency-issue/user_owner_1/2222?expires=900"
    );
    assert.deepEqual(storedRequest.issueImages, [
        "roadassist/emergency-issue/user_owner_1/1111",
        "roadassist/emergency-issue/user_owner_1/2222",
    ]);

    await assert.rejects(
        () => useCase.execute("req_1", "unauthorized_user"),
        /not authorized/i
    );
});

test("GetAssignedEmergencyRequestDetailsUseCase resolves issueImages for assigned mechanic and blocks other mechanics", async () => {
    const storedRequest = createRequest([
        "roadassist/emergency-issue/user_owner_1/3333",
    ]);

    const repo = {
        findByIdWithCustomerDetails: async (id: string) =>
            id === "req_1"
                ? {
                      request: storedRequest,
                      customerDetails: {
                          fullName: "Priya Customer",
                          email: "priya@example.com",
                          phoneNumber: "9123456789",
                      },
                  }
                : null,
    } as unknown as IEmergencyRequestRepository;

    const storage: IFileStorageService = {
        upload: async () => "unused",
        delete: async () => undefined,
        getUrl: async (key: string, ttl = 3600) =>
            `https://signed.example.com/${key}?expires=${ttl}`,
    };

    const useCase = new GetAssignedEmergencyRequestDetailsUseCase(
        repo,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        storage
    );

    const assignedDetails = await useCase.execute("req_1", "mech_assigned_1");
    assert.deepEqual(assignedDetails.request.issueImages, [
        "https://signed.example.com/roadassist/emergency-issue/user_owner_1/3333?expires=900",
    ]);

    await assert.rejects(
        () => useCase.execute("req_1", "other_mechanic_99"),
        /not assigned/i
    );
});

