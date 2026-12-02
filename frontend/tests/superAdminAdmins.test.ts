import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import type { GetAdminsResponse } from "../src/services/superadmin/superAdmin.js";
import type { SuperAdminAccount } from "../src/types/admin/user.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: {
    defaults: {
        adapter?: AxiosAdapter;
    };
};
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let getAdmins: typeof import("../src/services/superadmin/superAdmin.js")["getAdmins"];
let AdminManagementPage: React.FC;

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
    const superAdminMod = await vite.ssrLoadModule(
        "/src/services/superadmin/superAdmin.ts"
    );
    const pageMod = await vite.ssrLoadModule(
        "/src/pages/superAdmin/AdminMangementPage.tsx"
    );

    apiClient = apiClientMod.default;
    API_ROUTES = routesMod.default;
    getAdmins = superAdminMod.getAdmins;
    AdminManagementPage = pageMod.default as React.FC;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("getAdmins requests /superadmin/admins with search/page/limit and returns aligned SuperAdminAccount[] + global stats", async () => {
    let capturedUrl = "";
    let capturedParams: Record<string, unknown> = {};

    const sampleAdmins: SuperAdminAccount[] = [
        {
            userId: "67c100000000000000000001",
            fullName: "Alice Admin",
            email: "alice@roadassist.in",
            phoneNumber: "9000000001",
            roles: ["admin"],
            activeRole: "admin",
            authProvider: "LOCAL",
            status: "active",
        },
        {
            userId: "67c100000000000000000002",
            fullName: "Bob Admin",
            email: "bob@roadassist.in",
            phoneNumber: "9000000002",
            roles: ["user", "admin"],
            activeRole: "user",
            authProvider: "GOOGLE",
            status: "blocked",
        },
    ];

    const payload: GetAdminsResponse = {
        success: true,
        data: sampleAdmins,
        pagination: {
            currentPage: 2,
            totalPage: 3,
            totalRecords: 5,
            pageSize: 2,
        },
        stats: {
            totalAdmins: 5,
            activeAdmins: 4,
            blockedAdmins: 1,
        },
    };

    const prevAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        capturedUrl = config.url ?? "";
        capturedParams = (config.params ?? {}) as Record<string, unknown>;
        return {
            data: payload,
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    };

    try {
        const res = await getAdmins("alice", 2, 2);

        assert.equal(capturedUrl, API_ROUTES.SUPERADMIN.ADMINS);
        assert.equal(capturedUrl, "/superadmin/admins");
        assert.deepEqual(capturedParams, { search: "alice", page: 2, limit: 2 });

        assert.equal(res.data.length, 2);
        assert.deepEqual(res.data[1]!.roles, ["user", "admin"]);
        assert.equal(res.data[1]!.activeRole, "user");
        assert.deepEqual(res.pagination, {
            currentPage: 2,
            totalPage: 3,
            totalRecords: 5,
            pageSize: 2,
        });
        assert.deepEqual(res.stats, {
            totalAdmins: 5,
            activeAdmins: 4,
            blockedAdmins: 1,
        });
    } finally {
        apiClient.defaults.adapter = prevAdapter;
    }
});

test("getAdmins handles genuine empty results and propagates backend authorization/network errors cleanly", async () => {
    const prevAdapter = apiClient.defaults.adapter;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
        data: {
            success: true,
            data: [],
            pagination: {
                currentPage: 1,
                totalPage: 0,
                totalRecords: 0,
                pageSize: 10,
            },
            stats: {
                totalAdmins: 0,
                activeAdmins: 0,
                blockedAdmins: 0,
            },
        },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
    });

    try {
        const emptyRes = await getAdmins("missing", 1, 10);
        assert.equal(emptyRes.data.length, 0);
        assert.equal(emptyRes.stats?.totalAdmins, 0);

        apiClient.defaults.adapter = async (
            config: InternalAxiosRequestConfig
        ) => {
            throw {
                isAxiosError: true,
                response: {
                    status: 403,
                    data: { message: "Forbidden" },
                },
                config,
            };
        };

        await assert.rejects(() => getAdmins("", 1, 10));
    } finally {
        apiClient.defaults.adapter = prevAdapter;
    }
});

test("AdminManagementPage renders KPI statistics cards, search controls, and initial loading state without runtime errors", () => {
    const html = renderToStaticMarkup(React.createElement(AdminManagementPage));

    assert.ok(html.includes("Admin Management"));
    assert.ok(html.includes("Total Admins"));
    assert.ok(html.includes("Active Admins"));
    assert.ok(html.includes("Blocked Admins"));
    assert.ok(html.includes("Loading admins..."));
});

