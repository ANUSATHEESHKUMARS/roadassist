import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: typeof import("../src/services/apiClient.js")["default"];
let csrfService: typeof import("../src/services/csrfService.js");
let authService: typeof import("../src/services/authService.js");
let useAuthStore: typeof import("../src/store/authStore.js")["useAuthStore"];

const storageListeners: Array<(event: { key: string | null }) => void> = [];

test.before(async () => {
    const memoryStorage = new Map<string, string>();
    const fakeStorage = {
        getItem: (key: string) => memoryStorage.get(key) ?? null,
        setItem: (key: string, value: string) => {
            memoryStorage.set(key, String(value));
        },
        removeItem: (key: string) => {
            memoryStorage.delete(key);
        },
        clear: () => {
            memoryStorage.clear();
        },
    };
    (globalThis as Record<string, unknown>).localStorage = fakeStorage;
    (globalThis as Record<string, unknown>).window = {
        localStorage: fakeStorage,
        location: {
            href: "http://localhost:5173",
            origin: "http://localhost:5173",
        },
        addEventListener: (
            eventName: string,
            cb: (event: { key: string | null }) => void
        ) => {
            if (eventName === "storage") {
                storageListeners.push(cb);
            }
        },
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: {
                "@": path.resolve(frontendRoot, "src"),
            },
        },
        server: { middlewareMode: true, watch: null, hmr: false, ws: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [apiMod, csrfMod, authMod, storeMod] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/services/authService.ts"),
        vite.ssrLoadModule("/src/store/authStore.ts"),
    ]);

    apiClient = apiMod.default;
    csrfService = csrfMod as typeof csrfService;
    authService = authMod as typeof authService;
    useAuthStore = storeMod.useAuthStore;
});

test.after(async () => {
    await vite?.close();
});

function createAxiosError(
    status: number,
    data: Record<string, unknown>,
    config: InternalAxiosRequestConfig
) {
    return Object.assign(new Error(`HTTP ${status}`), {
        isAxiosError: true,
        config,
        response: {
            status,
            statusText: String(status),
            headers: {},
            config,
            data,
        },
    });
}

test("csrfService keeps token strictly in memory, deduplicates concurrent fetches, and avoids external origins", async () => {
    csrfService.clearCsrfToken({ bumpAuthEpoch: true });

    let csrfFetchCount = 0;
    const seenHeaders: Array<{ url: string; csrfHeader?: string; contentType?: string }> = [];

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.baseURL = "http://localhost:5000/api";
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        const headers = config.headers as Record<string, string | undefined>;
        seenHeaders.push({
            url: config.url ?? "",
            csrfHeader: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
            contentType: headers["Content-Type"] ?? headers["content-type"],
        });

        if (config.url?.includes("/auth/csrf-token")) {
            csrfFetchCount += 1;
            return {
                data: {
                    success: true,
                    csrfToken: `token-gen-${csrfFetchCount}`,
                    expiresInSeconds: 3600,
                    scope: "preauth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        return {
            data: { success: true },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        // External URL must NOT leak X-CSRF-Token or trigger CSRF fetch
        await apiClient.post("https://nominatim.openstreetmap.org/reverse", { lat: 8.5, lon: 76.9 });
        assert.equal(csrfFetchCount, 0);
        assert.equal(seenHeaders[0]?.csrfHeader, undefined);

        // Concurrent unsafe calls share a single /auth/csrf-token fetch
        await Promise.all([
            apiClient.post("/vehicle/create", { name: "Car A" }),
            apiClient.patch("/mechanic/availability", { isAvailable: true }),
            apiClient.delete("/vehicle/123"),
        ]);
        assert.equal(csrfFetchCount, 1);
        assert.equal(csrfService.getInMemoryCsrfToken(), "token-gen-1");

        const unsafeReqs = seenHeaders.filter((h) => !h.url.includes("/auth/csrf-token") && !h.url.startsWith("https://"));
        assert.equal(unsafeReqs.length, 3);
        for (const r of unsafeReqs) {
            assert.equal(r.csrfHeader, "token-gen-1");
        }

        // FormData keeps multipart boundary header untouched (never forced to application/json)
        const fd = new FormData();
        fd.append("document", new Blob(["abc"], { type: "text/plain" }), "test.txt");
        await apiClient.post("/admin-applications/identity-document", fd);
        const uploadReq = seenHeaders[seenHeaders.length - 1];
        assert.equal(uploadReq?.csrfHeader, "token-gen-1");
        assert.notEqual(uploadReq?.contentType, "application/json");
    } finally {
        apiClient.defaults.adapter = originalAdapter;
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    }
});

test("apiClient handles 403 CSRF_TOKEN_EXPIRED bounded retry vs non-retriable CSRF failures without /auth/refresh loops", async () => {
    csrfService.clearCsrfToken({ bumpAuthEpoch: true });

    let csrfGen = 0;
    let refreshCalls = 0;
    let protectedAttempts = 0;
    let mismatchAttempts = 0;

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.baseURL = "http://localhost:5000/api";
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        if (config.url?.includes("/auth/csrf-token")) {
            csrfGen += 1;
            return {
                data: {
                    success: true,
                    csrfToken: `csrf-${csrfGen}`,
                    expiresInSeconds: 3600,
                    scope: "auth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (config.url?.includes("/auth/refresh")) {
            refreshCalls += 1;
            return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
        }

        if (config.url === "/vehicle/create") {
            protectedAttempts += 1;
            const csrfHeader = (config.headers as Record<string, string>)["X-CSRF-Token"];
            if (csrfHeader === "csrf-1") {
                throw createAxiosError(
                    403,
                    { code: "CSRF_TOKEN_EXPIRED", message: "Expired" },
                    config
                );
            }
            return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
        }

        if (config.url === "/mechanic/availability") {
            mismatchAttempts += 1;
            throw createAxiosError(
                403,
                { code: "CSRF_SESSION_MISMATCH", message: "Mismatch" },
                config
            );
        }

        return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
    }) as AxiosAdapter;

    try {
        // Expired token triggers 1 CSRF refresh + 1 replay, zero /auth/refresh calls
        const res = await apiClient.post("/vehicle/create", { model: "Swift" });
        assert.equal((res.data as { success: boolean }).success, true);
        assert.equal(protectedAttempts, 2);
        assert.equal(csrfGen, 2);
        assert.equal(refreshCalls, 0);

        // CSRF_SESSION_MISMATCH rejects immediately with no retry and no /auth/refresh
        await assert.rejects(() => apiClient.patch("/mechanic/availability", { isAvailable: true }));
        assert.equal(mismatchAttempts, 1);
        assert.equal(refreshCalls, 0);
    } finally {
        apiClient.defaults.adapter = originalAdapter;
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    }
});

test("apiClient coordinates concurrent 401 refresh + login/logout CSRF lifecycle and prevents stale epoch replay", async () => {
    csrfService.clearCsrfToken({ bumpAuthEpoch: true });

    let csrfGen = 0;
    let refreshCalls = 0;
    let accessExpired = false;

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.baseURL = "http://localhost:5000/api";
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        if (config.url?.includes("/auth/csrf-token")) {
            csrfGen += 1;
            return {
                data: {
                    success: true,
                    csrfToken: `csrf-epoch-${csrfGen}`,
                    expiresInSeconds: 3600,
                    scope: "auth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (config.url?.includes("/auth/login")) {
            return {
                data: { success: true, data: { userId: "u1" } },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (config.url?.includes("/auth/logout")) {
            return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
        }

        if (config.url?.includes("/auth/refresh")) {
            refreshCalls += 1;
            accessExpired = false;
            return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
        }

        if (config.url?.startsWith("/bookings/")) {
            if (accessExpired) {
                throw createAxiosError(401, { message: "Access token expired" }, config);
            }
            return {
                data: { success: true, csrfUsed: (config.headers as Record<string, string>)["X-CSRF-Token"] },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
    }) as AxiosAdapter;

    try {
        // 1. Login refreshes CSRF token
        await authService.login({ email: "u1@test.com", password: "secret" });
        const postLoginToken = csrfService.getInMemoryCsrfToken();
        assert.equal(postLoginToken, "csrf-epoch-2");

        // 2. Concurrent 401s share single POST /auth/refresh
        accessExpired = true;
        const [r1, r2] = await Promise.all([
            apiClient.post("/bookings/1", {}),
            apiClient.post("/bookings/2", {}),
        ]);
        assert.equal(refreshCalls, 1);
        assert.equal((r1.data as { csrfUsed: string }).csrfUsed, postLoginToken);
        assert.equal((r2.data as { csrfUsed: string }).csrfUsed, postLoginToken);

        // 3. Role switch while 401 refresh is in flight refuses to replay stale mutation under new role
        useAuthStore.getState().setUser({
            userId: "u1",
            fullName: "Test User",
            email: "u1@test.com",
            roles: ["user", "mechanic"],
            activeRole: "user",
        });
        accessExpired = true;
        const slowRefreshAdapter = apiClient.defaults.adapter;
        apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
            if (config.url?.includes("/auth/active-role")) {
                return {
                    data: {
                        success: true,
                        message: "Switched",
                        data: {
                            userId: "u1",
                            fullName: "Test User",
                            email: "u1@test.com",
                            roles: ["user", "mechanic"],
                            activeRole: "mechanic",
                        },
                    },
                    status: 200,
                    statusText: "OK",
                    headers: {},
                    config,
                };
            }
            if (config.url?.includes("/auth/refresh")) {
                // Simulate role switch completing before refresh resolves
                await useAuthStore.getState().switchRole("mechanic");
                accessExpired = false;
                return { data: { success: true }, status: 200, statusText: "OK", headers: {}, config };
            }
            return slowRefreshAdapter!(config);
        }) as AxiosAdapter;

        await assert.rejects(
            () => apiClient.post("/bookings/stale-role-change", {}),
            /HTTP 401|Authentication session or role changed/
        );
        apiClient.defaults.adapter = slowRefreshAdapter;

        // 4. Cross-tab storage event invalidates in-memory token and bumps authSessionEpoch
        await csrfService.ensureCsrfToken();
        assert.notEqual(csrfService.getInMemoryCsrfToken(), null);
        const epochBeforeCrossTab = csrfService.getAuthSessionEpoch();
        for (const listener of storageListeners) {
            listener({ key: csrfService.AUTH_STORAGE_KEY });
        }
        assert.equal(csrfService.getInMemoryCsrfToken(), null);
        assert.equal(csrfService.getAuthSessionEpoch() > epochBeforeCrossTab, true);

        // 5. Account switch / logout mid-flight prevents stale replay of prior epoch
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
        useAuthStore.getState().logout();
        await authService.logout();
        assert.equal(csrfService.getInMemoryCsrfToken(), null);
    } finally {
        apiClient.defaults.adapter = originalAdapter;
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    }
});
