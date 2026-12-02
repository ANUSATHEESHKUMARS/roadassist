import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import type {
    AdminJobOverviewStats,
    AdminJobQuery,
    AdminJobSummary,
} from "../src/types/admin/adminJob.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let adminJobService: typeof import("../src/services/admin/adminJobService.js")["adminJobService"];
let serializeAdminJobQuery: typeof import("../src/services/admin/adminJobService.js")["serializeAdminJobQuery"];
let AdminJobStatsCards: React.FC<{
    stats: AdminJobOverviewStats | null;
    loading: boolean;
}>;
let AdminJobTypeBadge: React.FC<{ jobType: "emergency" | "scheduled" }>;
let AdminJobStatusBadge: React.FC<{
    jobType: "emergency" | "scheduled";
    status: string;
}>;
let AdminAttentionBadge: React.FC<{ reason?: string }>;
let AdminSidebar: React.FC<{ isOpen: boolean; onClose: () => void }>;
let AdminJobMonitoringPage: React.FC;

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

    const [
        apiClientMod,
        routesMod,
        serviceMod,
        statsMod,
        badgesMod,
        sidebarMod,
        pageMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/apiRoutes.ts"),
        vite.ssrLoadModule("/src/services/admin/adminJobService.ts"),
        vite.ssrLoadModule("/src/components/admin/jobs/AdminJobStatsCards.tsx"),
        vite.ssrLoadModule("/src/components/admin/jobs/AdminJobStatusBadge.tsx"),
        vite.ssrLoadModule("/src/components/admin/layout/AdminSidebar.tsx"),
        vite.ssrLoadModule("/src/pages/admin/AdminJobMonitoringPage.tsx"),
    ]);

    apiClient = apiClientMod.default;
    API_ROUTES = routesMod.default;
    adminJobService = serviceMod.adminJobService;
    serializeAdminJobQuery = serviceMod.serializeAdminJobQuery;
    AdminJobStatsCards = statsMod.AdminJobStatsCards as typeof AdminJobStatsCards;
    AdminJobTypeBadge = badgesMod.AdminJobTypeBadge as typeof AdminJobTypeBadge;
    AdminJobStatusBadge =
        badgesMod.AdminJobStatusBadge as typeof AdminJobStatusBadge;
    AdminAttentionBadge =
        badgesMod.AdminAttentionBadge as typeof AdminAttentionBadge;
    AdminSidebar = sidebarMod.AdminSidebar as typeof AdminSidebar;
    AdminJobMonitoringPage = pageMod.default as React.FC;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("API_ROUTES and adminJobService serialize monitoring filters cleanly without mutation endpoints", async () => {
    assert.equal(API_ROUTES.ADMIN.JOBS.STATS, "/admin/jobs/stats");
    assert.equal(API_ROUTES.ADMIN.JOBS.LIST, "/admin/jobs");
    assert.equal(
        API_ROUTES.ADMIN.JOBS.DETAILS("emergency", "req_123"),
        "/admin/jobs/emergency/req_123"
    );
    assert.equal(
        API_ROUTES.ADMIN.JOBS.EMERGENCY_REPORT("req_123"),
        "/admin/jobs/emergency/req_123/service-report"
    );
    assert.equal(
        API_ROUTES.ADMIN.JOBS.EMERGENCY_LIVE_LOCATION("req_123"),
        "/admin/jobs/emergency/req_123/live-location"
    );

    const query: AdminJobQuery = {
        jobType: "emergency",
        status: "all",
        paymentStatus: "paid",
        search: "  KL07  ",
        page: 2,
        limit: 20,
        sort: "newest",
    };
    assert.deepEqual(serializeAdminJobQuery(query), {
        jobType: "emergency",
        paymentStatus: "paid",
        search: "KL07",
        page: 2,
        limit: 20,
        sort: "newest",
    });

    const recordedCalls: Array<{ method?: string; url?: string; params?: unknown }> =
        [];
    const previousAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        recordedCalls.push({
            method: config.method,
            url: config.url,
            params: config.params,
        });
        const sampleItem: AdminJobSummary = {
            jobId: "65f1a0a0a0a0a0a0a0a0a0a0",
            jobReference: "EM-A0A0A0A0",
            jobType: "emergency",
            status: "on_the_way",
            displayGroup: "active",
            assignmentStatus: "assigned",
            customerSummary: {
                userId: "u1",
                fullName: "Asha Nair",
                email: "asha@roadassist.in",
            },
            vehicleSummary: null,
            mechanicSummary: null,
            paymentStatus: "unpaid",
            currency: "INR",
            serviceTitle: "Tyre Burst",
            createdAt: "2026-12-01T10:00:00.000Z",
            needsAttention: false,
        };
        return {
            data: {
                success: true,
                data: {
                    items: [sampleItem],
                    total: 1,
                    page: 1,
                    limit: 10,
                    totalPages: 1,
                },
            },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        const res = await adminJobService.listJobs({ jobType: "emergency" });
        assert.equal(res.total, 1);
        assert.equal(res.items[0]?.jobReference, "EM-A0A0A0A0");
        assert.equal(recordedCalls[0]?.method, "get");
        assert.equal(recordedCalls[0]?.url, "/admin/jobs");
    } finally {
        apiClient.defaults.adapter = previousAdapter;
    }
});

test("AdminJobStatsCards, badges, AdminSidebar, AdminRoutes, and AdminJobMonitoringPage render strictly read-only monitoring UI", () => {
    const stats: AdminJobOverviewStats = {
        totalJobs: 12,
        emergencyJobs: 5,
        scheduledJobs: 7,
        pendingJobs: 2,
        activeJobs: 3,
        completedJobs: 5,
        cancelledJobs: 1,
        awaitingAssignmentJobs: 1,
        attentionRequiredJobs: 2,
        emergencyStatusBreakdown: {
            pending: 0,
            searching: 1,
            assigned: 1,
            on_the_way: 1,
            arrived: 0,
            cancelled: 0,
            completed: 2,
        },
        scheduledStatusBreakdown: { completed: 3, confirmed: 2, pending: 2 },
        thresholds: {
            emergencyUnassignedMinutes: 15,
            scheduledDelayedHours: 24,
        },
    };

    const statsMarkup = renderToStaticMarkup(
        React.createElement(AdminJobStatsCards, { stats, loading: false })
    );
    assert.match(statsMarkup, /Total Jobs/);
    assert.match(statsMarkup, /Attention Required/);
    assert.match(statsMarkup, /5 Emergency/);

    const badgesMarkup = renderToStaticMarkup(
        React.createElement(
            React.Fragment,
            null,
            React.createElement(AdminJobTypeBadge, { jobType: "emergency" }),
            React.createElement(AdminJobStatusBadge, {
                jobType: "emergency",
                status: "on_the_way",
            }),
            React.createElement(AdminAttentionBadge, {
                reason: "Unassigned emergency request past SLA threshold",
            })
        )
    );
    assert.match(badgesMarkup, /Emergency/);
    assert.match(badgesMarkup, /On The Way/);
    assert.match(badgesMarkup, /Attention/);

    const sidebarMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/admin/jobs"] },
            React.createElement(AdminSidebar, {
                isOpen: true,
                onClose: () => {},
            })
        )
    );
    assert.match(sidebarMarkup, /href="\/admin\/jobs"/);
    assert.match(sidebarMarkup, /Job Monitoring/);

    const pageMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/admin/jobs"] },
            React.createElement(AdminJobMonitoringPage)
        )
    );
    assert.match(pageMarkup, /Job Monitoring/);
    assert.match(pageMarkup, /Emergency SOS/);
    assert.match(pageMarkup, /Scheduled Bookings/);
    assert.equal(/Cancel Job|Reassign Mechanic|Issue Refund/i.test(pageMarkup), false);

    // Verify routes live strictly under /admin RoleRoute(["admin"])
    const adminRoutesSource = fs.readFileSync(
        path.resolve(frontendRoot, "src/routes/AdminRoutes.tsx"),
        "utf8"
    );
    assert.match(adminRoutesSource, /allowedRoles=\{\["admin"\]\}/);
    assert.match(adminRoutesSource, /path:\s*"jobs"/);
    assert.match(adminRoutesSource, /path:\s*"jobs\/:jobType\/:jobId"/);
    assert.equal(adminRoutesSource.includes("superadmin"), false);
});
