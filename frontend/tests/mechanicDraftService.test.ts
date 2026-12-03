import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import type { SaveMechanicDraftRequest } from "../src/types/mechanic/mechanicOnboarding.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let sanitizeMechanicDraftPayload: typeof import("../src/services/mechanic/mechanicApplicaitonService.js")["sanitizeMechanicDraftPayload"];
let saveMechanicDraft: typeof import("../src/services/mechanic/mechanicApplicaitonService.js")["saveMechanicDraft"];

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173" },
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: {
                "@": path.resolve(frontendRoot, "src"),
            },
        },
        server: { middlewareMode: true, watch: null, hmr: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [apiClientMod, serviceMod] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/mechanic/mechanicApplicaitonService.ts"),
    ]);

    apiClient = apiClientMod.default;
    sanitizeMechanicDraftPayload = serviceMod.sanitizeMechanicDraftPayload;
    saveMechanicDraft = serviceMod.saveMechanicDraft;
});

test.after(async () => {
    await vite?.close();
});

test("sanitizeMechanicDraftPayload strips empty optional string fields while keeping populated data", () => {
    const raw: SaveMechanicDraftRequest = {
        serviceModel: "mobile",
        profilePhotoKey: "",
        serviceAddress: "  Kakkanad, Kochi  ",
        pincode: "",
        professionalDescription: "   ",
        workshopName: "",
        workshopAddress: "",
        experienceYears: 2,
        serviceRadiusKm: 8,
    };

    const sanitized = sanitizeMechanicDraftPayload(raw);

    assert.equal("profilePhotoKey" in sanitized, false);
    assert.equal("pincode" in sanitized, false);
    assert.equal("professionalDescription" in sanitized, false);
    assert.equal("workshopName" in sanitized, false);
    assert.equal("workshopAddress" in sanitized, false);
    assert.equal(sanitized.serviceAddress, "Kakkanad, Kochi");
    assert.equal(sanitized.serviceModel, "mobile");
    assert.equal(sanitized.experienceYears, 2);
});

test("saveMechanicDraft sends sanitized PATCH /mechanic/draft payload without empty workshop strings", async () => {
    let capturedBody: unknown = null;
    let capturedUrl = "";
    let capturedMethod = "";

    const prevAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        capturedMethod = config.method ?? "";
        capturedUrl = config.url ?? "";
        capturedBody =
            typeof config.data === "string" ? JSON.parse(config.data) : config.data;
        return {
            data: {
                success: true,
                message: "Mechanic application draft saved successfully",
            },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        const res = await saveMechanicDraft({
            serviceModel: "mobile",
            workshopName: "",
            workshopAddress: "",
            serviceAddress: "MG Road",
        });

        assert.equal(res.success, true);
        assert.equal(capturedMethod, "patch");
        assert.equal(capturedUrl, "/mechanic/draft");
        assert.deepEqual(capturedBody, {
            serviceModel: "mobile",
            serviceAddress: "MG Road",
        });
    } finally {
        apiClient.defaults.adapter = prevAdapter;
    }
});

