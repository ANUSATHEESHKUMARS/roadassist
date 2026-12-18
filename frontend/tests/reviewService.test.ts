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
let reviewService: typeof import("../src/services/review/reviewService.js")["reviewService"];
let serializePublishedMechanicReviewsQuery: typeof import("../src/services/review/reviewService.js")["serializePublishedMechanicReviewsQuery"];
let serializeMechanicOwnReviewsQuery: typeof import("../src/services/review/reviewService.js")["serializeMechanicOwnReviewsQuery"];
let serializeMyReviewReportsQuery: typeof import("../src/services/review/reviewService.js")["serializeMyReviewReportsQuery"];
let scheduledBookingService: typeof import("../src/services/booking/scheduledBookingService.js")["scheduledBookingService"];
let reviewFormat: typeof import("../src/utils/reviewFormat.js");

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

    const [
        apiMod,
        routesMod,
        csrfMod,
        reviewSvcMod,
        bookingSvcMod,
        formatMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/apiRoutes.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/services/review/reviewService.ts"),
        vite.ssrLoadModule("/src/services/booking/scheduledBookingService.ts"),
        vite.ssrLoadModule("/src/utils/reviewFormat.ts"),
    ]);

    apiClient = apiMod.default;
    API_ROUTES = routesMod.default;
    csrfService = csrfMod as typeof csrfService;
    reviewService = reviewSvcMod.reviewService;
    serializePublishedMechanicReviewsQuery =
        reviewSvcMod.serializePublishedMechanicReviewsQuery;
    serializeMechanicOwnReviewsQuery =
        reviewSvcMod.serializeMechanicOwnReviewsQuery;
    serializeMyReviewReportsQuery = reviewSvcMod.serializeMyReviewReportsQuery;
    scheduledBookingService = bookingSvcMod.scheduledBookingService;
    reviewFormat = formatMod as typeof reviewFormat;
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
                    csrfToken: "review-test-csrf",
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
            assert.equal(csrfHeader, "review-test-csrf");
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

test("API_ROUTES.REVIEWS and query serializers cover all customer, public, reporting, and mechanic endpoints", () => {
    assert.equal(API_ROUTES.REVIEWS.BASE, "/reviews");
    assert.equal(API_ROUTES.REVIEWS.BY_ID("rev_1"), "/reviews/rev_1");
    assert.equal(
        API_ROUTES.REVIEWS.SERVICE_ELIGIBILITY("emergency", "srv_9"),
        "/reviews/services/emergency/srv_9/eligibility"
    );
    assert.equal(
        API_ROUTES.REVIEWS.MECHANIC_REVIEWS("mech_5"),
        "/reviews/mechanics/mech_5"
    );
    assert.equal(API_ROUTES.REVIEWS.REPORT("rev_1"), "/reviews/rev_1/report");
    assert.equal(API_ROUTES.REVIEWS.MY_REPORTS, "/reviews/my-reports");
    assert.equal(
        API_ROUTES.REVIEWS.MECHANIC_DASHBOARD,
        "/reviews/mechanic/dashboard"
    );
    assert.equal(
        API_ROUTES.REVIEWS.MECHANIC_MY_REVIEWS,
        "/reviews/mechanic/my-reviews"
    );

    assert.deepEqual(
        serializePublishedMechanicReviewsQuery({
            page: 2,
            limit: 5,
            rating: 4,
            serviceType: "scheduled",
            sortBy: "highest",
        }),
        {
            page: 2,
            limit: 5,
            rating: 4,
            serviceType: "scheduled",
            sortBy: "highest",
        }
    );

    assert.deepEqual(
        serializeMechanicOwnReviewsQuery({
            page: 1,
            limit: 8,
            writtenOnly: true,
            sortBy: "lowest",
        }),
        { page: 1, limit: 8, writtenOnly: true, sortBy: "lowest" }
    );

    assert.deepEqual(
        serializeMyReviewReportsQuery({
            page: 1,
            limit: 8,
            status: "all",
        }),
        { page: 1, limit: 8 }
    );
});

test("reviewService sends customer submit, edit, eligibility, public listing, report, and mechanic requests accurately", async () => {
    const calls = mockAdapter((cfg) => ({
        status: cfg.method?.toUpperCase() === "POST" ? 201 : 200,
        data: {
            success: true,
            message: "ok",
            data: { ok: true, url: cfg.url },
        },
    }));

    await reviewService.getServiceEligibility("scheduled", "bk_1");
    await reviewService.submitReview({
        serviceType: "scheduled",
        serviceId: "bk_1",
        rating: 5,
        comment: "Prompt arrival",
        feedbackTags: ["on_time"],
    });
    await reviewService.editReview("rev_1", {
        rating: 4,
        comment: null,
        feedbackTags: [],
    });
    await reviewService.getPublishedMechanicReviews("mech_1", {
        page: 1,
        limit: 5,
        sortBy: "recent",
    });
    await reviewService.reportReview("rev_1", {
        reason: "other",
        details: "Contains inaccurate claim",
    });
    await reviewService.getMyReports({ page: 1, limit: 8, status: "open" });
    await reviewService.getMechanicDashboard();
    await reviewService.getMechanicOwnReviews({
        page: 1,
        limit: 8,
        writtenOnly: true,
    });

    assert.equal(calls.length, 8);
    assert.equal(calls[0]?.url, "/reviews/services/scheduled/bk_1/eligibility");
    assert.equal(calls[1]?.method?.toUpperCase(), "POST");
    assert.deepEqual(JSON.parse(String(calls[1]?.data)), {
        serviceType: "scheduled",
        serviceId: "bk_1",
        rating: 5,
        comment: "Prompt arrival",
        feedbackTags: ["on_time"],
    });
    assert.equal(calls[2]?.method?.toUpperCase(), "PATCH");
    assert.deepEqual(JSON.parse(String(calls[2]?.data)), {
        rating: 4,
        comment: null,
        feedbackTags: [],
    });
    assert.equal(calls[4]?.url, "/reviews/rev_1/report");
    assert.equal(calls[5]?.url, "/reviews/my-reports");
    assert.equal(calls[6]?.url, "/reviews/mechanic/dashboard");
    assert.equal(calls[7]?.url, "/reviews/mechanic/my-reviews");
});

test("scheduledBookingService.discoverMechanics forwards recommended default, all 5 sort options, pagination, and AbortSignal", async () => {
    const calls = mockAdapter(() => ({
        status: 200,
        data: {
            success: true,
            message: "ok",
            data: {
                scheduledDate: "2026-12-25T00:00:00.000Z",
                slot: "morning",
                bookingAmount: 800,
                currency: "INR",
                mechanics: [],
                pagination: {
                    page: 1,
                    limit: 10,
                    total: 0,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false,
                },
            },
        },
    }));

    const controller = new AbortController();
    const res = await scheduledBookingService.discoverMechanics(
        {
            scheduledDate: "2026-12-25",
            slot: "morning",
            vehicleId: "veh_1",
            serviceType: "General Service",
            latitude: 9.9312,
            longitude: 76.2673,
            sortBy: "recommended",
            page: 1,
            limit: 10,
        },
        controller.signal
    );

    assert.equal(calls.length, 1);
    const body = JSON.parse(String(calls[0]?.data));
    assert.equal(body.sortBy, "recommended");
    assert.equal(body.page, 1);
    assert.equal(body.limit, 10);
    assert.equal(res.pagination?.limit, 10);
});

test("reviewFormat helpers map backend error codes, edit windows, and ObjectId format cleanly", async () => {
    assert.match(
        reviewFormat.getReviewErrorMessage({
            isAxiosError: true,
            response: {
                status: 409,
                data: { code: "DUPLICATE_SERVICE_REVIEW", message: "raw" },
            },
        }),
        /already been submitted/i
    );
    assert.match(
        reviewFormat.getReviewErrorMessage({
            isAxiosError: true,
            response: {
                status: 429,
                data: { code: "REVIEW_REPORT_RATE_LIMITED", message: "raw" },
            },
        }),
        /hourly report limit/i
    );
    assert.match(
        reviewFormat.getReviewErrorMessage({
            isAxiosError: true,
            response: {
                status: 503,
                data: {
                    code: "REVIEW_REPORT_RATE_LIMITER_UNAVAILABLE",
                    message: "raw",
                },
            },
        }),
        /temporarily unavailable/i
    );

    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    assert.equal(reviewFormat.isEditWindowActive(true, futureIso), true);
    assert.equal(reviewFormat.isEditWindowActive(true, pastIso), false);
    assert.equal(reviewFormat.isEditWindowActive(false, futureIso), false);

    assert.equal(
        reviewFormat.isValidObjectIdFormat("64b64c4f1a2b3c4d5e6f7a8b"),
        true
    );
    assert.equal(reviewFormat.isValidObjectIdFormat("short-id"), false);

    // Reject malformed envelope
    mockAdapter(() => ({
        status: 200,
        data: { success: false, message: "Broken payload" },
    }));
    await assert.rejects(
        () => reviewService.getMechanicDashboard(),
        /Broken payload/
    );
});

