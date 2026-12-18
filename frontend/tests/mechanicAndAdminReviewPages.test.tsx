import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let UserReviewReportsPage: typeof import("../src/pages/user/UserReviewReportsPage.js")["default"];
let MechanicReviewsPage: typeof import("../src/pages/mechanic/MechanicReviewsPage.js")["default"];
let AdminReviewsPage: typeof import("../src/pages/admin/AdminReviewsPage.js")["default"];
let AdminReviewStatsCards: typeof import("../src/components/admin/reviews/AdminReviewStatsCards.js")["AdminReviewStatsCards"];
let AdminReviewsTableSection: typeof import("../src/components/admin/reviews/AdminReviewsTableSection.js")["AdminReviewsTableSection"];
let AdminReviewReportsTableSection: typeof import("../src/components/admin/reviews/AdminReviewReportsTableSection.js")["AdminReviewReportsTableSection"];
let MechanicSidebar: typeof import("../src/components/mechanic/MechanicSidebar.js")["MechanicSidebar"];
let AdminSidebar: typeof import("../src/components/admin/layout/AdminSidebar.js")["AdminSidebar"];
let useAuthStore: typeof import("../src/store/authStore.js")["useAuthStore"];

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
        location: { href: "http://localhost:5173", origin: "http://localhost:5173" },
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
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
        ssr: {
            external: [
                "react",
                "react-dom",
                "react-dom/server",
                "react-router-dom",
                "lucide-react",
                "zustand",
            ],
        },
    });

    const [
        userRepMod,
        mechRevMod,
        adminRevMod,
        statsMod,
        revTableMod,
        repTableMod,
        mechSideMod,
        adminSideMod,
        authMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/pages/user/UserReviewReportsPage.tsx"),
        vite.ssrLoadModule("/src/pages/mechanic/MechanicReviewsPage.tsx"),
        vite.ssrLoadModule("/src/pages/admin/AdminReviewsPage.tsx"),
        vite.ssrLoadModule(
            "/src/components/admin/reviews/AdminReviewStatsCards.tsx"
        ),
        vite.ssrLoadModule(
            "/src/components/admin/reviews/AdminReviewsTableSection.tsx"
        ),
        vite.ssrLoadModule(
            "/src/components/admin/reviews/AdminReviewReportsTableSection.tsx"
        ),
        vite.ssrLoadModule("/src/components/mechanic/MechanicSidebar.tsx"),
        vite.ssrLoadModule("/src/components/admin/layout/AdminSidebar.tsx"),
        vite.ssrLoadModule("/src/store/authStore.ts"),
    ]);

    UserReviewReportsPage = userRepMod.default;
    MechanicReviewsPage = mechRevMod.default;
    AdminReviewsPage = adminRevMod.default;
    AdminReviewStatsCards = statsMod.AdminReviewStatsCards;
    AdminReviewsTableSection = revTableMod.AdminReviewsTableSection;
    AdminReviewReportsTableSection = repTableMod.AdminReviewReportsTableSection;
    MechanicSidebar = mechSideMod.MechanicSidebar;
    AdminSidebar = adminSideMod.AdminSidebar;
    useAuthStore = authMod.useAuthStore;
});

test.after(async () => {
    await vite?.close();
});

test("Portal routes, sidebars, and service pages preserve RBAC boundaries and exclude SuperAdmin from review moderation", () => {
    const userRoutes = fs.readFileSync(
        path.join(frontendRoot, "src/routes/UserRoutes.tsx"),
        "utf8"
    );
    const mechanicRoutes = fs.readFileSync(
        path.join(frontendRoot, "src/routes/MechanicRoutes.tsx"),
        "utf8"
    );
    const adminRoutes = fs.readFileSync(
        path.join(frontendRoot, "src/routes/AdminRoutes.tsx"),
        "utf8"
    );
    const superAdminRoutes = fs.readFileSync(
        path.join(frontendRoot, "src/routes/SuperAdminRoutes.tsx"),
        "utf8"
    );
    const bookingDetails = fs.readFileSync(
        path.join(frontendRoot, "src/pages/user/BookingDetailsPage.tsx"),
        "utf8"
    );
    const emergencyStatus = fs.readFileSync(
        path.join(frontendRoot, "src/pages/user/EmergencyRequestStatusPage.tsx"),
        "utf8"
    );
    const emergencyReport = fs.readFileSync(
        path.join(frontendRoot, "src/pages/common/EmergencyServiceReportPage.tsx"),
        "utf8"
    );

    assert.match(userRoutes, /path:\s*["']review-reports["']/);
    assert.match(mechanicRoutes, /path:\s*["']\/mechanic\/reviews["']/);
    assert.match(adminRoutes, /path:\s*["']reviews["']/);
    assert.doesNotMatch(superAdminRoutes, /review/i);

    assert.match(bookingDetails, /ServiceReviewSection/);
    assert.match(emergencyStatus, /ServiceReviewSection/);
    assert.match(emergencyReport, /ServiceReviewSection/);

    const mechSidebarHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(MechanicSidebar, {
                newRequestCount: 0,
                isOpen: false,
                onClose: () => undefined,
            })
        )
    );
    assert.match(mechSidebarHtml, /Ratings &amp; Reviews/);
    assert.match(mechSidebarHtml, /\/mechanic\/reviews/);

    const adminSidebarHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(AdminSidebar, {
                isOpen: false,
                onClose: () => undefined,
            })
        )
    );
    assert.match(adminSidebarHtml, /Reviews &amp; Moderation/);
    assert.match(adminSidebarHtml, /\/admin\/reviews/);
});

test("UserReviewReportsPage and MechanicReviewsPage SSR render cleanly without moderation controls", () => {
    useAuthStore.setState({
        user: {
            userId: "mech_1",
            fullName: "Arjun Motors",
            email: "mech@test.com",
            roles: ["user", "mechanic"],
            activeRole: "mechanic",
        },
        isAuthenticated: true,
    });

    const userReportsHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(UserReviewReportsPage)
        )
    );
    assert.match(userReportsHtml, /My Review Reports/);
    assert.match(userReportsHtml, /does not guarantee permanent removal/i);

    const mechPageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(MechanicReviewsPage)
        )
    );
    assert.match(mechPageHtml, /Ratings &amp; Reviews/);
    assert.match(mechPageHtml, /Rating Distribution/);
    assert.match(mechPageHtml, /Customer Reviews/);
    assert.match(mechPageHtml, /My Reports/);
    // Verify no moderation action buttons exist for mechanics
    assert.doesNotMatch(mechPageHtml, /Hide Review/i);
    assert.doesNotMatch(mechPageHtml, /Restore Review/i);
    assert.doesNotMatch(mechPageHtml, /Delete Review/i);
});

test("AdminReviewsPage, stats, review table filters, and report table render publication and report statuses separately with XSS escaping", () => {
    useAuthStore.setState({
        user: {
            userId: "admin_1",
            fullName: "Portal Admin",
            email: "admin@test.com",
            roles: ["admin"],
            activeRole: "admin",
        },
        isAuthenticated: true,
    });

    const pageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(AdminReviewsPage)
        )
    );
    assert.match(pageHtml, /Reviews &amp; Moderation/);
    assert.match(pageHtml, /All Reviews/);
    assert.match(pageHtml, /Review Reports/);

    const statsHtml = renderToStaticMarkup(
        React.createElement(AdminReviewStatsCards, {
            loading: false,
            stats: {
                totalReviews: 12,
                publishedReviews: 10,
                hiddenReviews: 2,
                totalReports: 5,
                openReports: 2,
                dismissedReports: 1,
                actionTakenReports: 2,
            },
        })
    );
    assert.match(statsHtml, /10 published/);
    assert.match(statsHtml, /2 hidden/);
    assert.match(statsHtml, /1 dismissed/);
    assert.match(statsHtml, /2 action taken/);

    const reviewsTableHtml = renderToStaticMarkup(
        React.createElement(AdminReviewsTableSection, {
            filters: {
                searchInput: "",
                mechanicIdInput: "",
                customerIdInput: "",
                rating: "",
                serviceType: "all",
                status: "all",
                hasOpenReports: "all",
                fromDate: "",
                toDate: "",
                sortBy: "newest",
            },
            page: 1,
            limit: 10,
            loading: false,
            error: null,
            data: {
                reviews: [
                    {
                        id: "64b64c4f1a2b3c4d5e6f7a8b",
                        mechanic: {
                            userId: "mech_1",
                            fullName: "Ravi",
                            workshopName: "Ravi Garage",
                        },
                        customer: {
                            userId: "cust_1",
                            fullName: "Anu",
                        },
                        serviceType: "scheduled",
                        serviceId: "64b64c4f1a2b3c4d5e6f7a8c",
                        rating: 2,
                        comment: '<img src=x onerror="alert(1)"> Delayed',
                        feedbackTags: ["delayed_service"],
                        status: "published",
                        openReportsCount: 1,
                        isEdited: false,
                        createdAt: "2026-12-10T10:00:00.000Z",
                        updatedAt: "2026-12-10T10:00:00.000Z",
                    },
                ],
                pagination: {
                    page: 1,
                    limit: 10,
                    total: 1,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false,
                },
            },
            onFilterChange: () => undefined,
            onResetFilters: () => undefined,
            onPageChange: () => undefined,
            onLimitChange: () => undefined,
            onRetry: () => undefined,
            onOpenDetails: () => undefined,
            onRequestAction: () => undefined,
        })
    );

    assert.match(reviewsTableHtml, /Filter by mechanic ID/);
    assert.match(reviewsTableHtml, /Filter by customer ID/);
    assert.match(reviewsTableHtml, /Published/);
    assert.match(reviewsTableHtml, /1 Open/);
    assert.match(reviewsTableHtml, /Details/);
    assert.match(reviewsTableHtml, /Hide/);

    const reportsTableHtml = renderToStaticMarkup(
        React.createElement(AdminReviewReportsTableSection, {
            filters: {
                status: "all",
                reason: "all",
                reporterRole: "all",
                mechanicIdInput: "",
                reviewIdInput: "",
                fromDate: "",
                toDate: "",
            },
            limit: 10,
            loading: false,
            error: null,
            data: {
                reports: [
                    {
                        reportId: "64b64c4f1a2b3c4d5e6f7a99",
                        reviewId: "64b64c4f1a2b3c4d5e6f7a8b",
                        reviewStatus: "hidden",
                        reviewRating: 1,
                        reviewComment: '<script>bad()</script> Spam link',
                        reporter: {
                            userId: "mech_1",
                            fullName: "Ravi",
                            role: "mechanic",
                        },
                        mechanic: {
                            userId: "mech_1",
                            fullName: "Ravi",
                        },
                        reason: "spam",
                        details: "Contains promotional spam URL",
                        status: "open",
                        submittedAt: "2026-12-11T10:00:00.000Z",
                    },
                ],
                pagination: {
                    page: 1,
                    limit: 10,
                    total: 1,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false,
                },
            },
            onFilterChange: () => undefined,
            onResetFilters: () => undefined,
            onPageChange: () => undefined,
            onLimitChange: () => undefined,
            onRetry: () => undefined,
            onInspectReview: () => undefined,
            onRequestAction: () => undefined,
        })
    );

    assert.match(reportsTableHtml, /Filter reports by mechanic ID/);
    assert.match(reportsTableHtml, /Filter reports by review ID/);
    assert.match(reportsTableHtml, /Inspect/);
    assert.match(reportsTableHtml, /Dismiss/);
    // When reviewStatus is already hidden, Admin sees Resolve (not Hide Review again)
    assert.match(reportsTableHtml, /Resolve/);
    assert.doesNotMatch(reportsTableHtml, /Hide Review/);
    assert.doesNotMatch(reportsTableHtml, /<script>bad/);
    assert.match(reportsTableHtml, /&lt;script&gt;bad/);
});
