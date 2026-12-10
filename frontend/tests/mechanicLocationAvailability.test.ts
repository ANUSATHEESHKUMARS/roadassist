import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: {
    defaults: {
        adapter?: AxiosAdapter;
    };
};
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let mechanicEmergencyService: typeof import("../src/services/mechanic/mechanicEmergencyService.js")["mechanicEmergencyService"];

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

    const apiClientMod = await vite.ssrLoadModule("/src/services/apiClient.ts");
    const routesMod = await vite.ssrLoadModule("/src/services/apiRoutes.ts");
    const svcMod = await vite.ssrLoadModule(
        "/src/services/mechanic/mechanicEmergencyService.ts"
    );

    apiClient = apiClientMod.default;
    API_ROUTES = routesMod.default;
    mechanicEmergencyService = svcMod.mechanicEmergencyService;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("mechanicEmergencyService.getAvailability and updateAvailability handle backend restoration and offline toggle cleanly", async () => {
    const calls: Array<{
        method: string | undefined;
        url: string | undefined;
        data: unknown;
    }> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        const parsedData =
            typeof config.data === "string"
                ? JSON.parse(config.data)
                : config.data;
        calls.push({
            method: config.method?.toUpperCase(),
            url: config.url,
            data: parsedData,
        });

        if (config.method?.toLowerCase() === "get") {
            return {
                status: 200,
                statusText: "OK",
                headers: {},
                config,
                data: {
                    success: true,
                    message: "Mechanic availability retrieved successfully",
                    data: {
                        isAvailable: true,
                        latitude: 8.580092,
                        longitude: 76.8635991,
                        updatedAt: "2026-12-03T05:36:10.745Z",
                        locationFresh: true,
                    },
                },
            };
        }

        return {
            status: 200,
            statusText: "OK",
            headers: {},
            config,
            data: {
                success: true,
                message: "Updated",
                data: {
                    isAvailable: Boolean(parsedData.isAvailable),
                    latitude: 8.580092,
                    longitude: 76.8635991,
                    updatedAt: "2026-12-03T05:40:00.000Z",
                    locationFresh: true,
                },
            },
        };
    };

    const restored = await mechanicEmergencyService.getAvailability();
    assert.equal(restored.isAvailable, true);
    assert.equal(restored.latitude, 8.580092);
    assert.equal(restored.longitude, 76.8635991);
    assert.equal(restored.locationFresh, true);

    const offline = await mechanicEmergencyService.updateAvailability(false);
    assert.equal(offline.isAvailable, false);
    assert.deepEqual(calls[1], {
        method: "PATCH",
        url: API_ROUTES.MECHANIC.AVAILABILITY,
        data: { isAvailable: false },
    });

    const online = await mechanicEmergencyService.updateAvailability(
        true,
        8.580092,
        76.8635991
    );
    assert.equal(online.isAvailable, true);
    assert.deepEqual(calls[2], {
        method: "PATCH",
        url: API_ROUTES.MECHANIC.AVAILABILITY,
        data: {
            isAvailable: true,
            latitude: 8.580092,
            longitude: 76.8635991,
        },
    });
});

test("MechanicDashboardPage, MechanicLayout, and MechanicServiceRequestsPage enforce shared socket ownership, confirmed location sync, stale state, and error isolation", () => {
    const dashboardSrc = fs.readFileSync(
        path.resolve(frontendRoot, "src/pages/mechanic/MechanicDashboardPage.tsx"),
        "utf8"
    );
    const layoutSrc = fs.readFileSync(
        path.resolve(
            frontendRoot,
            "src/components/mechanic/MechanicLayout.tsx"
        ),
        "utf8"
    );
    const serviceReqSrc = fs.readFileSync(
        path.resolve(
            frontendRoot,
            "src/pages/mechanic/MechanicServiceRequestsPage.tsx"
        ),
        "utf8"
    );

    // MechanicDashboardPage must NOT connect or disconnect the shared singleton socket
    assert.equal(dashboardSrc.includes("socket.connect()"), false);
    assert.equal(dashboardSrc.includes("socket.disconnect()"), false);
    assert.ok(dashboardSrc.includes("socket.on(\"new_emergency_request\""));
    assert.ok(dashboardSrc.includes("socket.off(\"new_emergency_request\""));

    // MechanicLayout owns socket lifecycle and reconnects when role/user changes
    assert.ok(layoutSrc.includes("activeRole"));
    assert.ok(layoutSrc.includes("socket.connect()"));
    assert.ok(layoutSrc.includes("socket.disconnect()"));

    // Location synchronization & stale location state
    assert.ok(dashboardSrc.includes("mechanicEmergencyService.getAvailability()"));
    assert.ok(dashboardSrc.includes("confirmedLocationRef"));
    assert.ok(dashboardSrc.includes("Location Expired"));
    assert.ok(dashboardSrc.includes("isDiscoverableOnline"));
    assert.ok(dashboardSrc.includes("isLocationExpired"));
    assert.ok(dashboardSrc.includes("err.PERMISSION_DENIED"));
    assert.ok(dashboardSrc.includes("err.POSITION_UNAVAILABLE"));
    assert.ok(dashboardSrc.includes("err.TIMEOUT"));
    assert.ok(dashboardSrc.includes("visibilitychange"));
    assert.ok(dashboardSrc.includes("if (isOnlineRef.current)"));

    assert.ok(serviceReqSrc.includes("isAvailabilityError"));
    assert.ok(
        serviceReqSrc.includes(
            "A server or connection error occurred while loading nearby requests."
        )
    );
});

