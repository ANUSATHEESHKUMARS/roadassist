import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter; baseURL?: string } };
let clearCsrfToken: typeof import("../src/services/csrfService.js")["clearCsrfToken"];
let ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META: typeof import("../src/utils/adminApplicationFormat.js")["ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META"];
let formatRemainingDaysLabel: typeof import("../src/utils/adminApplicationFormat.js")["formatRemainingDaysLabel"];
let validateAdminSuspensionReasonInput: typeof import("../src/utils/adminApplicationFormat.js")["validateAdminSuspensionReasonInput"];
let validateSubscriptionPlanFormInput: typeof import("../src/utils/adminApplicationFormat.js")["validateSubscriptionPlanFormInput"];
let getAdmins: typeof import("../src/services/superadmin/superAdmin.js")["getAdmins"];
let superAdminSubService: typeof import("../src/services/superadmin/superAdminSubscriptionService.js")["superAdminSubscriptionService"];
let SuperAdminSubscriptionPlansPage: typeof import("../src/pages/superAdmin/SuperAdminSubscriptionPlansPage.js")["SuperAdminSubscriptionPlansPage"];
let AdminManagementPage: typeof import("../src/pages/superAdmin/AdminMangementPage.js")["AdminManagementPage"];
let SuperAdminSubscriptionPaymentsPage: typeof import("../src/pages/superAdmin/SuperAdminSubscriptionPaymentsPage.js")["SuperAdminSubscriptionPaymentsPage"];
let AdminSuspensionActionModal: typeof import("../src/components/superadmin/subscriptions/AdminSuspensionActionModal.js")["AdminSuspensionActionModal"];
let AdminSubscriptionDetailsModal: typeof import("../src/components/superadmin/subscriptions/AdminSubscriptionDetailsModal.js")["AdminSubscriptionDetailsModal"];
let SuperAdminLayout: typeof import("../src/layouts/SuperAdminLayout.js")["default"];
let superAdminRoutes: typeof import("../src/routes/SuperAdminRoutes.js")["superAdminRoutes"];

test.before(async () => {
    const mem = new Map<string, string>();
    const fakeStorage = {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => mem.set(k, String(v)),
        removeItem: (k: string) => mem.delete(k),
        clear: () => mem.clear(),
    };
    (globalThis as Record<string, unknown>).localStorage = fakeStorage;
    (globalThis as Record<string, unknown>).window = {
        localStorage: fakeStorage,
        location: {
            href: "http://localhost:5173",
            origin: "http://localhost:5173",
        },
        addEventListener: () => undefined,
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
        ssr: {
            external: [
                "react",
                "react-dom",
                "react-dom/server",
                "react-router",
                "react-router-dom",
                "lucide-react",
                "zustand",
            ],
        },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [
        apiMod,
        csrfMod,
        fmtMod,
        saMod,
        saSubMod,
        plansPageMod,
        adminPageMod,
        payPageMod,
        suspModalMod,
        detailModalMod,
        layoutMod,
        routesMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/utils/adminApplicationFormat.ts"),
        vite.ssrLoadModule("/src/services/superadmin/superAdmin.ts"),
        vite.ssrLoadModule("/src/services/superadmin/superAdminSubscriptionService.ts"),
        vite.ssrLoadModule("/src/pages/superAdmin/SuperAdminSubscriptionPlansPage.tsx"),
        vite.ssrLoadModule("/src/pages/superAdmin/AdminMangementPage.tsx"),
        vite.ssrLoadModule("/src/pages/superAdmin/SuperAdminSubscriptionPaymentsPage.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/subscriptions/AdminSuspensionActionModal.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/subscriptions/AdminSubscriptionDetailsModal.tsx"),
        vite.ssrLoadModule("/src/layouts/SuperAdminLayout.tsx"),
        vite.ssrLoadModule("/src/routes/SuperAdminRoutes.tsx"),
    ]);

    apiClient = apiMod.default;
    assert.equal(typeof csrfMod.clearCsrfToken, "function");
    clearCsrfToken = csrfMod.clearCsrfToken;
    assert.equal(typeof fmtMod.validateSubscriptionPlanFormInput, "function");
    assert.equal(typeof fmtMod.validateAdminSuspensionReasonInput, "function");
    assert.equal(typeof fmtMod.formatRemainingDaysLabel, "function");
    assert.equal(typeof fmtMod.ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META, "object");
    ({
        validateSubscriptionPlanFormInput,
        validateAdminSuspensionReasonInput,
        formatRemainingDaysLabel,
        ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META,
    } = fmtMod);
    getAdmins = saMod.getAdmins;
    superAdminSubService = saSubMod.superAdminSubscriptionService;
    SuperAdminSubscriptionPlansPage = plansPageMod.SuperAdminSubscriptionPlansPage;
    AdminManagementPage = adminPageMod.AdminManagementPage;
    SuperAdminSubscriptionPaymentsPage = payPageMod.SuperAdminSubscriptionPaymentsPage;
    AdminSuspensionActionModal = suspModalMod.AdminSuspensionActionModal;
    AdminSubscriptionDetailsModal = detailModalMod.AdminSubscriptionDetailsModal;
    SuperAdminLayout = layoutMod.default;
    superAdminRoutes = routesMod.superAdminRoutes;
});

test.after(async () => {
    await vite?.close();
});

test("Validators & formatting metadata handle plan inputs, suspension/restoration reasons, and all 6 payment statuses", () => {
    const validPlan = validateSubscriptionPlanFormInput({
        isEdit: false,
        code: "  Quarterly-Pro  ",
        name: "Quarterly Pro",
        description: "90 days global admin access",
        priceRupees: "2499.50",
        durationDays: "90",
    });
    assert.equal(validPlan.error, null);
    assert.deepEqual(validPlan.parsed, {
        code: "quarterly-pro",
        name: "Quarterly Pro",
        description: "90 days global admin access",
        pricePaise: 249950,
        durationDays: 90,
    });

    const badCode = validateSubscriptionPlanFormInput({
        isEdit: false,
        code: "INVALID CODE!",
        name: "Test Plan",
        description: "",
        priceRupees: "100",
        durationDays: "30",
    });
    assert.match(badCode.error ?? "", /lowercase letters/i);

    const badFractionalPaise = validateSubscriptionPlanFormInput({
        isEdit: false,
        code: "test-plan",
        name: "Test Plan",
        description: "",
        priceRupees: "100.123",
        durationDays: "30",
    });
    assert.match(badFractionalPaise.error ?? "", /2 decimal/i);

    assert.match(
        validateAdminSuspensionReasonInput("   abc  ", "suspend") ?? "",
        /at least 5/i
    );
    assert.equal(
        validateAdminSuspensionReasonInput("Confirmed SLA violation", "suspend"),
        null
    );
    assert.match(
        validateAdminSuspensionReasonInput("", "restore") ?? "",
        /Restoration reason is required/i
    );

    assert.equal(formatRemainingDaysLabel(0), "Expired (0 days)");
    assert.equal(formatRemainingDaysLabel(14), "14 days remaining");

    for (const status of [
        "created",
        "captured",
        "failed",
        "requires_reconciliation",
        "expired",
        "refunded",
    ] as const) {
        assert.ok(ADMIN_SUBSCRIPTION_PAYMENT_STATUS_META[status]?.label);
    }
});

test("Super Admin subscription & admin management API services send exact params and CSRF headers on mutations", async () => {
    const originalAdapter = apiClient.defaults.adapter;
    const calls: Array<{
        method: string;
        url: string;
        params?: Record<string, unknown>;
        headers?: Record<string, unknown>;
        data?: unknown;
    }> = [];

    clearCsrfToken();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        if ((config.url ?? "").includes("/auth/csrf-token")) {
            return {
                data: {
                    success: true,
                    csrfToken: "csrf-sa-6b-token",
                    expiresInSeconds: 900,
                    scope: "auth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        const parsedData =
            typeof config.data === "string"
                ? JSON.parse(config.data)
                : config.data;
        calls.push({
            method: (config.method ?? "get").toUpperCase(),
            url: config.url ?? "",
            params: config.params as Record<string, unknown> | undefined,
            headers: config.headers as Record<string, unknown>,
            data: parsedData,
        });

        return {
            data: {
                success: true,
                data: [],
                pagination: {
                    currentPage: 1,
                    totalPage: 0,
                    totalRecords: 0,
                    pageSize: 10,
                },
            },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    };

    try {
        await getAdmins("anita", 2, 10, {
            status: "expired_paid",
            planId: "plan-id-1",
        });
        assert.equal(calls[0].url, "/superadmin/admins");
        assert.deepEqual(calls[0].params, {
            search: "anita",
            page: 2,
            limit: 10,
            status: "expired_paid",
            planId: "plan-id-1",
        });

        await superAdminSubService.getAdminStats();
        assert.equal(calls[1].url, "/superadmin/admins/stats");

        await superAdminSubService.createSubscriptionPlan({
            code: "half-yearly",
            name: "Half Yearly",
            pricePaise: 549900,
            durationDays: 180,
            isActive: true,
        });
        assert.equal(calls[2].method, "POST");
        assert.equal(calls[2].url, "/superadmin/subscription-plans");
        assert.equal(calls[2].headers?.["X-CSRF-Token"], "csrf-sa-6b-token");

        await superAdminSubService.updateSubscriptionPlan("p1", {
            name: "Updated Name",
            pricePaise: 599900,
        });
        assert.equal(calls[3].method, "PATCH");
        assert.equal(calls[3].url, "/superadmin/subscription-plans/p1");
        assert.equal(calls[3].headers?.["X-CSRF-Token"], "csrf-sa-6b-token");

        await superAdminSubService.updateSubscriptionPlanStatus("p1", false);
        assert.equal(calls[4].method, "PATCH");
        assert.equal(calls[4].url, "/superadmin/subscription-plans/p1/status");
        assert.deepEqual(calls[4].data, { isActive: false });

        await superAdminSubService.suspendAdmin("u1", "Breach of policy");
        assert.equal(calls[5].method, "PATCH");
        assert.equal(calls[5].url, "/superadmin/admins/u1/suspend");
        assert.deepEqual(calls[5].data, { reason: "Breach of policy" });
        assert.equal(calls[5].headers?.["X-CSRF-Token"], "csrf-sa-6b-token");

        await superAdminSubService.restoreAdmin("u1", "Audit resolved cleanly");
        assert.equal(calls[6].method, "PATCH");
        assert.equal(calls[6].url, "/superadmin/admins/u1/restore");
        assert.deepEqual(calls[6].data, { reason: "Audit resolved cleanly" });

        await superAdminSubService.getSubscriptionPayments({
            page: 1,
            limit: 20,
            requiresReconciliation: true,
            fromDate: "2026-12-01",
            toDate: "2026-12-10",
        });
        assert.equal(calls[7].url, "/superadmin/subscription-payments");
        assert.deepEqual(calls[7].params, {
            page: 1,
            limit: 20,
            requiresReconciliation: true,
            fromDate: "2026-12-01",
            toDate: "2026-12-10",
        });
    } finally {
        apiClient.defaults.adapter = originalAdapter;
    }
});

test("SSR renders Subscription Plans, Extended Admin Management, Suspension Modal, Read-Only Payments page, and protects Super Admin routes", () => {
    const plansMarkup = renderToStaticMarkup(
        React.createElement(SuperAdminSubscriptionPlansPage)
    );
    assert.match(plansMarkup, /Subscription Plans/);
    assert.match(plansMarkup, /Create Plan/);
    assert.match(plansMarkup, /Total Plans/);
    assert.match(plansMarkup, /Active Plans/);

    const adminsMarkup = renderToStaticMarkup(
        React.createElement(AdminManagementPage)
    );
    assert.match(adminsMarkup, /Admin Management/);
    assert.match(adminsMarkup, /Total Admins/);
    assert.match(adminsMarkup, /Active Paid/);
    assert.match(adminsMarkup, /Expired Paid/);
    assert.match(adminsMarkup, /Grandfathered/);
    assert.match(adminsMarkup, /Admin Suspended/);
    assert.match(adminsMarkup, /Missing Subscription/);

    const paymentsMarkup = renderToStaticMarkup(
        React.createElement(SuperAdminSubscriptionPaymentsPage)
    );
    assert.match(paymentsMarkup, /Subscription Payments/);
    assert.match(paymentsMarkup, /Needs Reconciliation/);
    assert.equal(/Force Settle|Manual Capture|Refund Payment/i.test(paymentsMarkup), false);

    const suspendModalMarkup = renderToStaticMarkup(
        React.createElement(AdminSuspensionActionModal, {
            target: {
                userId: "u1",
                fullName: "Anita Admin",
                email: "anita@roadassist.test",
                roles: ["user", "admin"],
                activeRole: "admin",
                authProvider: "LOCAL",
                status: "active",
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                subscriptionType: "paid",
                subscriptionEffectiveStatus: "active",
                subscription: null,
                effectiveEntitlement: { entitled: true },
            },
            mode: "suspend",
            loading: false,
            onCancel: () => undefined,
            onConfirm: async () => undefined,
        })
    );
    assert.match(suspendModalMarkup, /Suspend Admin Access\?/);
    assert.match(suspendModalMarkup, /Suspension Reason/);

    const closedDetailMarkup = renderToStaticMarkup(
        React.createElement(AdminSubscriptionDetailsModal, {
            adminId: null,
            onClose: () => undefined,
            onRequestSuspend: () => undefined,
            onRequestRestore: () => undefined,
        })
    );
    assert.equal(closedDetailMarkup, "");

    const layoutMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/superadmin/admins"] },
            React.createElement(SuperAdminLayout)
        )
    );
    assert.match(layoutMarkup, /Subscription Plans/);
    assert.match(layoutMarkup, /\/superadmin\/subscription-plans/);
    assert.match(layoutMarkup, /Subscription Payments/);
    assert.match(layoutMarkup, /\/superadmin\/subscription-payments/);

    const roleRoute = superAdminRoutes[0]?.children?.[0];
    assert.deepEqual(
        (roleRoute?.element as { props?: { allowedRoles?: string[] } })?.props
            ?.allowedRoles,
        ["superadmin"]
    );
    const childPaths =
        roleRoute?.children?.[0]?.children?.map((c) => c.path) ?? [];
    assert.ok(childPaths.includes("admins"));
    assert.ok(childPaths.includes("admin-applications"));
    assert.ok(childPaths.includes("subscription-plans"));
    assert.ok(childPaths.includes("subscription-payments"));
    assert.ok(childPaths.includes("revenue"));
});

test("Super Admin stats service & AdminMangementPage support successfulSubscriptionPayments alongside reconciliation and gross revenue", async () => {
    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        if ((config.url ?? "") === "/superadmin/admins/stats") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        totalAdmins: 5,
                        activeAdmins: 4,
                        blockedAdmins: 1,
                        activePaidSubscriptions: 2,
                        expiredPaidSubscriptions: 1,
                        grandfatheredAdmins: 1,
                        suspendedAdmins: 1,
                        missingSubscriptionRecords: 0,
                        successfulSubscriptionPayments: 7,
                        reconciliationRequiredPayments: 2,
                        grossSubscriptionRevenuePaise: 299700,
                        recordedRevenueEntriesCount: 3,
                        grossRevenueDisclaimer: "Gross platform revenue",
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }
        throw new Error(`Unexpected stats URL: ${config.url}`);
    };

    try {
        const stats = await superAdminSubService.getAdminStats();
        assert.equal(stats.successfulSubscriptionPayments, 7);
        assert.equal(stats.reconciliationRequiredPayments, 2);
        assert.equal(stats.grossSubscriptionRevenuePaise, 299700);
    } finally {
        apiClient.defaults.adapter = originalAdapter;
    }

    const adminMgmtSource = fs.readFileSync(
        path.join(frontendRoot, "src/pages/superAdmin/AdminMangementPage.tsx"),
        "utf8"
    );
    assert.ok(adminMgmtSource.includes("Successful (Captured)"));
    assert.ok(adminMgmtSource.includes("successfulSubscriptionPayments"));
    assert.ok(adminMgmtSource.includes("Needs Reconciliation"));
    assert.ok(adminMgmtSource.includes("Gross Subscription Revenue"));
});
