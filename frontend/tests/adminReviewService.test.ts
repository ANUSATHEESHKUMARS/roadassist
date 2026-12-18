import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let csrfService: typeof import("../src/services/csrfService.js");
let adminReviewService: typeof import("../src/services/admin/adminReviewService.js")["adminReviewService"];
let serializeAdminReviewsQuery: typeof import("../src/services/admin/adminReviewService.js")["serializeAdminReviewsQuery"];
let serializeAdminReviewReportsQuery: typeof import("../src/services/admin/adminReviewService.js")["serializeAdminReviewReportsQuery"];

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173", origin: "http://localhost:5173" },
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

    const [apiMod, routesMod, csrfMod, adminSvcMod] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/apiRoutes.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/services/admin/adminReviewService.ts"),
    ]);

    apiClient = apiMod.default;
    API_ROUTES = routesMod.default;
    csrfService = csrfMod as typeof csrfService;
    adminReviewService = adminSvcMod.adminReviewService;
    serializeAdminReviewsQuery = adminSvcMod.serializeAdminReviewsQuery;
    serializeAdminReviewReportsQuery =
        adminSvcMod.serializeAdminReviewReportsQuery;
});

test.after(async () => {
    await vite?.close();
});

function mockAdapter(
    handler: (config: InternalAxiosRequestConfig) => {
        status: number;
        data: unknown;
    }
) {
    csrfService.clearCsrfToken();
    const captured: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async (config) => {
        if (csrfService.isCsrfEndpointUrl(config.url)) {
            return {
                status: 200,
                statusText: "OK",
                headers: {},
                config,
                data: {
                    success: true,
                    csrfToken: "admin-review-csrf",
                    expiresInSeconds: 3600,
                    scope: "auth",
                },
            };
        }

        if (csrfService.isUnsafeHttpMethod(config.method)) {
            const csrfHeader =
                typeof config.headers?.get === "function"
                    ? config.headers.get("X-CSRF-Token")
                    : (config.headers as Record<string, unknown> | undefined)?.[
                          "X-CSRF-Token"
                      ];
            assert.equal(csrfHeader, "admin-review-csrf");
        }

        captured.push(config);
        const res = handler(config);
        if (res.status >= 400) {
            throw Object.assign(new Error(`HTTP ${res.status}`), {
                isAxiosError: true,
                config,
                response: {
                    status: res.status,
                    statusText: "Error",
                    headers: {},
                    config,
                    data: res.data,
                },
            });
        }
        return {
            status: res.status,
            statusText: "OK",
            headers: {},
            config,
            data: res.data,
        };
    };
    return captured;
}

test("API_ROUTES.ADMIN.REVIEWS and query serializers omit sentinel 'all' values and preserve ID filters", () => {
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.STATISTICS,
        "/admin/reviews/statistics"
    );
    assert.equal(API_ROUTES.ADMIN.REVIEWS.LIST, "/admin/reviews");
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.DETAILS("rev_99"),
        "/admin/reviews/rev_99"
    );
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.MODERATION_HISTORY("rev_99"),
        "/admin/reviews/rev_99/moderation-history"
    );
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.HIDE("rev_99"),
        "/admin/reviews/rev_99/hide"
    );
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.RESTORE("rev_99"),
        "/admin/reviews/rev_99/restore"
    );
    assert.equal(API_ROUTES.ADMIN.REVIEWS.REPORTS, "/admin/reviews/reports");
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.DISMISS_REPORT("rep_2"),
        "/admin/reviews/reports/rep_2/dismiss"
    );
    assert.equal(
        API_ROUTES.ADMIN.REVIEWS.RESOLVE_REPORT("rep_2"),
        "/admin/reviews/reports/rep_2/resolve"
    );

    assert.deepEqual(
        serializeAdminReviewsQuery({
            page: 2,
            limit: 20,
            mechanicId: " 64b64c4f1a2b3c4d5e6f7a8b ",
            customerId: "64b64c4f1a2b3c4d5e6f7a8c",
            rating: 5,
            serviceType: "all",
            status: "published",
            hasOpenReports: true,
            fromDate: "2026-12-01",
            toDate: "2026-12-18",
            search: " Arjun ",
            sortBy: "highest_rating",
        }),
        {
            page: 2,
            limit: 20,
            mechanicId: "64b64c4f1a2b3c4d5e6f7a8b",
            customerId: "64b64c4f1a2b3c4d5e6f7a8c",
            rating: 5,
            status: "published",
            hasOpenReports: true,
            fromDate: "2026-12-01",
            toDate: "2026-12-18",
            search: "Arjun",
            sortBy: "highest_rating",
        }
    );

    assert.deepEqual(
        serializeAdminReviewReportsQuery({
            page: 1,
            limit: 10,
            status: "open",
            reason: "all",
            reporterRole: "mechanic",
            mechanicId: "64b64c4f1a2b3c4d5e6f7a8b",
            reviewId: "64b64c4f1a2b3c4d5e6f7a8d",
        }),
        {
            page: 1,
            limit: 10,
            status: "open",
            reporterRole: "mechanic",
            mechanicId: "64b64c4f1a2b3c4d5e6f7a8b",
            reviewId: "64b64c4f1a2b3c4d5e6f7a8d",
        }
    );
});

test("adminReviewService invokes statistics, list, details, moderation history, reports, dismiss, resolve, hide, and restore with CSRF", async () => {
    const calls = mockAdapter((cfg) => ({
        status: 200,
        data: { success: true, message: "ok", data: { ok: true, url: cfg.url } },
    }));

    await adminReviewService.getStatistics();
    await adminReviewService.listReviews({
        page: 1,
        limit: 10,
        status: "hidden",
        sortBy: "oldest",
    });
    await adminReviewService.getReviewDetails("rev_1");
    await adminReviewService.getModerationHistory("rev_1", {
        page: 2,
        limit: 5,
    });
    await adminReviewService.listReports({
        page: 1,
        limit: 10,
        status: "open",
        reviewId: "rev_1",
    });
    await adminReviewService.dismissReport("rep_1", {
        reason: "Not a policy violation",
    });
    await adminReviewService.resolveReport("rep_2", {
        reason: "Covered by prior hide action",
    });
    await adminReviewService.hideReview("rev_1", {
        reason: "Spam link",
        associatedReportId: "rep_3",
    });
    await adminReviewService.restoreReview("rev_1", {
        reason: "Verified appeal",
    });

    assert.equal(calls.length, 9);
    assert.equal(calls[5]?.method?.toUpperCase(), "PATCH");
    assert.deepEqual(JSON.parse(String(calls[7]?.data)), {
        reason: "Spam link",
        associatedReportId: "rep_3",
    });
    assert.deepEqual(JSON.parse(String(calls[8]?.data)), {
        reason: "Verified appeal",
    });

    // Ensure 409 conflict propagates cleanly
    mockAdapter(() => ({
        status: 409,
        data: {
            success: false,
            code: "REVIEW_ALREADY_HIDDEN",
            message: "Already hidden",
        },
    }));
    await assert.rejects(() =>
        adminReviewService.hideReview("rev_1", { reason: "Retry" })
    );
});

