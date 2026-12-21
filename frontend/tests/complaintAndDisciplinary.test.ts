import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: {
    get: (...args: unknown[]) => Promise<unknown>;
    post: (...args: unknown[]) => Promise<unknown>;
    patch: (...args: unknown[]) => Promise<unknown>;
};
let complaintService: typeof import("../src/services/complaint/complaintService.js")["complaintService"];
let MechanicDisciplinaryBanner: typeof import("../src/components/mechanic/MechanicDisciplinaryBanner.js")["MechanicDisciplinaryBanner"];
let ReportProblemModal: typeof import("../src/components/complaint/ReportProblemModal.js")["ReportProblemModal"];
let UserComplaintsPage: React.FC;
let AdminComplaintsPage: React.FC;
let MechanicComplaintsPage: React.FC;
let ToastProvider: React.FC<{ children: React.ReactNode }>;

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173", origin: "http://localhost:5173" },
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: { "@": path.resolve(frontendRoot, "src") },
        },
        server: { middlewareMode: true, watch: null, hmr: false, ws: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [
        apiMod,
        complaintSvcMod,
        bannerMod,
        modalMod,
        userPageMod,
        adminPageMod,
        mechPageMod,
        toastMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/complaint/complaintService.ts"),
        vite.ssrLoadModule("/src/components/mechanic/MechanicDisciplinaryBanner.tsx"),
        vite.ssrLoadModule("/src/components/complaint/ReportProblemModal.tsx"),
        vite.ssrLoadModule("/src/pages/user/UserComplaintsPage.tsx"),
        vite.ssrLoadModule("/src/pages/admin/AdminComplaintsPage.tsx"),
        vite.ssrLoadModule("/src/pages/mechanic/MechanicComplaintsPage.tsx"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
    ]);

    apiClient = apiMod.default;
    complaintService = complaintSvcMod.complaintService;
    MechanicDisciplinaryBanner = bannerMod.MechanicDisciplinaryBanner;
    ReportProblemModal = modalMod.ReportProblemModal;
    UserComplaintsPage = userPageMod.default as React.FC;
    AdminComplaintsPage = adminPageMod.default as React.FC;
    MechanicComplaintsPage = mechPageMod.default as React.FC;
    ToastProvider = toastMod.ToastProvider as React.FC<{ children: React.ReactNode }>;
});

test.after(async () => {
    if (vite) await vite.close();
});

test("complaintService hits exact Customer, Mechanic & Admin endpoints cleanly", async () => {
    const calls: Array<{ method: string; url: string; payload?: unknown }> = [];
    const origGet = apiClient.get;
    const origPost = apiClient.post;
    const origPatch = apiClient.patch;

    apiClient.get = async (url: unknown, config?: unknown) => {
        calls.push({ method: "GET", url: String(url), payload: config });
        return { data: { success: true, data: { items: [], stats: {}, pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } } } };
    };
    apiClient.post = async (url: unknown, body?: unknown) => {
        calls.push({ method: "POST", url: String(url), payload: body });
        return { data: { success: true, data: { id: "c1" } } };
    };
    apiClient.patch = async (url: unknown, body?: unknown) => {
        calls.push({ method: "PATCH", url: String(url), payload: body });
        return { data: { success: true, data: { id: "c1" } } };
    };

    try {
        await complaintService.createComplaint({
            serviceId: "s1",
            serviceType: "emergency",
            category: "overcharging",
            description: "Mechanic demanded double rate.",
        });
        await complaintService.getMyComplaints({ status: "pending", page: 1 });
        await complaintService.getMechanicDisciplinaryStatus();
        await complaintService.submitMechanicResponse("c1", { response: "Standard charge." });
        await complaintService.getAdminComplaints({ status: "under_review", page: 1 });
        await complaintService.claimAdminComplaint("c1");
        await complaintService.requestMechanicResponse("c1", "Clarify");
        await complaintService.resolveAdminComplaint("c1", {
            decision: "substantiated",
            reason: "Verified overcharge receipt",
        });

        assert.equal(calls[0]?.method, "POST");
        assert.equal(calls[0]?.url, "/complaints");
        assert.equal(calls[1]?.url, "/complaints/my");
        assert.equal(calls[2]?.url, "/mechanic/disciplinary-status");
        assert.equal(calls[3]?.url, "/mechanic/complaints/c1/respond");
        assert.equal(calls[4]?.url, "/admin/complaints");
        assert.equal(calls[5]?.method, "PATCH");
        assert.equal(calls[5]?.url, "/admin/complaints/c1/review");
        assert.equal(calls[6]?.url, "/admin/complaints/c1/request-response");
        assert.equal(calls[7]?.url, "/admin/complaints/c1/resolve");
    } finally {
        apiClient.get = origGet;
        apiClient.post = origPost;
        apiClient.patch = origPatch;
    }
});

test("MechanicDisciplinaryBanner renders all four warning/suspension/ban thresholds accurately", () => {
    const w1Html = renderToStaticMarkup(
        React.createElement(MechanicDisciplinaryBanner, {
            status: {
                effectiveOperationalStatus: "active",
                storedOperationalStatus: "active",
                violationCount: 1,
                suspensionExpired: false,
                disciplinaryReason: "Overcharged customer",
                violations: [],
            },
        })
    );
    assert.match(w1Html, /first verified warning/i);

    const w2Html = renderToStaticMarkup(
        React.createElement(MechanicDisciplinaryBanner, {
            status: {
                effectiveOperationalStatus: "active",
                storedOperationalStatus: "active",
                violationCount: 2,
                suspensionExpired: false,
                disciplinaryReason: "Incomplete service",
                violations: [],
            },
        })
    );
    assert.match(w2Html, /final warning/i);
    assert.match(w2Html, /30-day suspension/i);

    const suspHtml = renderToStaticMarkup(
        React.createElement(MechanicDisciplinaryBanner, {
            status: {
                effectiveOperationalStatus: "suspended",
                storedOperationalStatus: "suspended",
                violationCount: 3,
                suspensionExpired: false,
                suspendedAt: "2026-12-01T10:00:00.000Z",
                suspendedUntil: "2026-12-31T10:00:00.000Z",
                remainingSuspensionMs: 12 * 24 * 60 * 60 * 1000,
                disciplinaryReason: "Repeated overcharging",
                latestViolationRef: "CMP-123456",
                violations: [],
            },
        })
    );
    assert.match(suspHtml, /suspended for 30 days/i);
    assert.match(suspHtml, /12 days/);
    assert.match(suspHtml, /CMP-123456/);

    const banHtml = renderToStaticMarkup(
        React.createElement(MechanicDisciplinaryBanner, {
            status: {
                effectiveOperationalStatus: "banned",
                storedOperationalStatus: "banned",
                violationCount: 4,
                suspensionExpired: false,
                bannedAt: "2026-12-20T10:00:00.000Z",
                disciplinaryReason: "Four verified violations",
                violations: [],
            },
        })
    );
    assert.match(banHtml, /permanently banned following four verified violations/i);
    assert.match(banHtml, /Four verified violations/);
});

test("Customer, Admin, and Mechanic Complaint views, routes & sidebars render cleanly with zero Super Admin links", () => {
    const modalHtml = renderToStaticMarkup(
        React.createElement(ToastProvider, {
            children: React.createElement(ReportProblemModal, {
                open: true,
                onClose: () => undefined,
                serviceId: "svc123",
                serviceType: "scheduled",
                serviceReferenceLabel: "BK-SVC123",
                mechanicName: "Mike Mechanic",
            }),
        })
    );
    assert.match(modalHtml, /Report a Problem/);
    assert.match(modalHtml, /BK-SVC123/);
    assert.match(modalHtml, /Mike Mechanic/);

    const userPageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(UserComplaintsPage)
        )
    );
    assert.match(userPageHtml, /My Complaints/);

    const adminPageHtml = renderToStaticMarkup(
        React.createElement(
            ToastProvider,
            null,
            React.createElement(
                MemoryRouter,
                null,
                React.createElement(AdminComplaintsPage)
            )
        )
    );
    assert.match(adminPageHtml, /Customer Complaints &amp; Disciplinary Action/);

    const mechPageHtml = renderToStaticMarkup(
        React.createElement(
            ToastProvider,
            null,
            React.createElement(
                MemoryRouter,
                null,
                React.createElement(MechanicComplaintsPage)
            )
        )
    );
    assert.match(mechPageHtml, /Complaints &amp; Warnings/);

    // Verify route/sidebar wiring and Super Admin exclusion
    const userRoutesSrc = fs.readFileSync(path.join(frontendRoot, "src/routes/UserRoutes.tsx"), "utf8");
    const adminRoutesSrc = fs.readFileSync(path.join(frontendRoot, "src/routes/AdminRoutes.tsx"), "utf8");
    const mechRoutesSrc = fs.readFileSync(path.join(frontendRoot, "src/routes/MechanicRoutes.tsx"), "utf8");
    const superAdminRoutesSrc = fs.readFileSync(path.join(frontendRoot, "src/routes/SuperAdminRoutes.tsx"), "utf8");
    const adminSidebarSrc = fs.readFileSync(path.join(frontendRoot, "src/components/admin/layout/AdminSidebar.tsx"), "utf8");
    const userSidebarSrc = fs.readFileSync(path.join(frontendRoot, "src/components/layout/user/Sidebar.tsx"), "utf8");
    const mechSidebarSrc = fs.readFileSync(path.join(frontendRoot, "src/components/mechanic/MechanicSidebar.tsx"), "utf8");

    assert.ok(userRoutesSrc.includes('path: "complaints"'));
    assert.ok(adminRoutesSrc.includes('path: "complaints"'));
    assert.ok(mechRoutesSrc.includes('path: "/mechanic/complaints"'));
    assert.ok(userSidebarSrc.includes('"/user/complaints"'));
    assert.ok(adminSidebarSrc.includes('"/admin/complaints"'));
    assert.ok(mechSidebarSrc.includes('"/mechanic/complaints"'));
    assert.doesNotMatch(superAdminRoutesSrc, /complaint/i);
});
