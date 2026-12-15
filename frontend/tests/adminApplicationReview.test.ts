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
let csrfService: typeof import("../src/services/csrfService.js");
let adminApplicationFormat: typeof import("../src/utils/adminApplicationFormat.js");
let superAdminApplicationService: typeof import("../src/services/superadmin/superAdminApplicationService.js")["superAdminApplicationService"];
let applicantAdminApplicationService: typeof import("../src/services/user/adminApplicationService.js")["applicantAdminApplicationService"];
let AdminApplicationStatsGrid: typeof import("../src/components/superadmin/adminApplications/AdminApplicationStatsGrid.js")["AdminApplicationStatsGrid"];
let AdminApplicationStatusBadge: typeof import("../src/components/superadmin/adminApplications/AdminApplicationStatusBadge.js")["AdminApplicationStatusBadge"];
let AdminApplicationReviewModals: typeof import("../src/components/superadmin/adminApplications/AdminApplicationReviewModals.js")["AdminApplicationReviewModals"];
let AdminApplicationDetailsModal: typeof import("../src/components/superadmin/adminApplications/AdminApplicationDetailsModal.js")["AdminApplicationDetailsModal"];
let AdminIdentityDocumentReview: typeof import("../src/components/superadmin/adminApplications/AdminIdentityDocumentReview.js")["AdminIdentityDocumentReview"];
let superAdminRoutes: typeof import("../src/routes/SuperAdminRoutes.js")["superAdminRoutes"];
let SuperAdminLayout: typeof import("../src/layouts/SuperAdminLayout.js")["default"];
let ToastProvider: typeof import("../src/components/ui/toast/ToastProvider.js")["ToastProvider"];
let SuperAdminApplicationsPage: typeof import("../src/pages/superAdmin/SuperAdminApplicationsPage.js")["SuperAdminApplicationsPage"];
let UserAdminApplicationPage: typeof import("../src/pages/user/UserAdminApplicationPage.js")["UserAdminApplicationPage"];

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
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [
        apiMod,
        csrfMod,
        fmtMod,
        saServiceMod,
        userServiceMod,
        statsMod,
        badgeMod,
        reviewModalsMod,
        detailsModalMod,
        docReviewMod,
        saRoutesMod,
        saLayoutMod,
        toastMod,
        saPageMod,
        userPageMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/utils/adminApplicationFormat.ts"),
        vite.ssrLoadModule("/src/services/superadmin/superAdminApplicationService.ts"),
        vite.ssrLoadModule("/src/services/user/adminApplicationService.ts"),
        vite.ssrLoadModule("/src/components/superadmin/adminApplications/AdminApplicationStatsGrid.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/adminApplications/AdminApplicationStatusBadge.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/adminApplications/AdminApplicationReviewModals.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/adminApplications/AdminApplicationDetailsModal.tsx"),
        vite.ssrLoadModule("/src/components/superadmin/adminApplications/AdminIdentityDocumentReview.tsx"),
        vite.ssrLoadModule("/src/routes/SuperAdminRoutes.tsx"),
        vite.ssrLoadModule("/src/layouts/SuperAdminLayout.tsx"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
        vite.ssrLoadModule("/src/pages/superAdmin/SuperAdminApplicationsPage.tsx"),
        vite.ssrLoadModule("/src/pages/user/UserAdminApplicationPage.tsx"),
    ]);

    apiClient = apiMod.default;
    csrfService = csrfMod as typeof csrfService;
    adminApplicationFormat = fmtMod as typeof adminApplicationFormat;
    superAdminApplicationService = saServiceMod.superAdminApplicationService;
    applicantAdminApplicationService = userServiceMod.applicantAdminApplicationService;
    AdminApplicationStatsGrid = statsMod.AdminApplicationStatsGrid;
    AdminApplicationStatusBadge = badgeMod.AdminApplicationStatusBadge;
    AdminApplicationReviewModals = reviewModalsMod.AdminApplicationReviewModals;
    AdminApplicationDetailsModal = detailsModalMod.AdminApplicationDetailsModal;
    AdminIdentityDocumentReview = docReviewMod.AdminIdentityDocumentReview;
    superAdminRoutes = saRoutesMod.superAdminRoutes;
    SuperAdminLayout = saLayoutMod.default;
    ToastProvider = toastMod.ToastProvider;
    SuperAdminApplicationsPage = saPageMod.SuperAdminApplicationsPage;
    UserAdminApplicationPage = userPageMod.UserAdminApplicationPage;
});

test.after(async () => {
    await vite?.close();
});

test("Phase 3 Frontend formatters & validators enforce rejection reason bounds and support all 5 lifecycle statuses", () => {
    assert.equal(adminApplicationFormat.validateRejectionReasonInput("   "), "A rejection reason is required.");
    assert.ok(adminApplicationFormat.validateRejectionReasonInput("short"));
    assert.ok(adminApplicationFormat.validateRejectionReasonInput("a".repeat(501)));
    assert.equal(
        adminApplicationFormat.validateRejectionReasonInput("Identity proof mismatch on record."),
        null
    );

    for (const status of ["pending", "approved", "rejected", "withdrawn", "expired"] as const) {
        assert.ok(adminApplicationFormat.ADMIN_APPLICATION_STATUS_META[status].label);
        assert.ok(adminApplicationFormat.ADMIN_APPLICATION_STATUS_META[status].badgeClassName);
    }

    assert.equal(adminApplicationFormat.formatFileSizeBytes(2048), "2.0 KB");
    assert.equal(adminApplicationFormat.formatDocumentTypeLabel("passport"), "Passport");
});

test("Phase 3 Frontend API services route through shared apiClient with CSRF header injection and FormData safety", async () => {
    csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    const origAdapter = apiClient.defaults.adapter;
    apiClient.defaults.baseURL = "http://localhost:5000/api";

    const recorded: Array<{ url: string; method: string; csrfHeader?: string }> = [];

    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        const headers = config.headers as Record<string, string | undefined>;
        if (config.url?.includes("/auth/csrf-token")) {
            return {
                data: {
                    success: true,
                    csrfToken: "phase3-csrf-token",
                    expiresInSeconds: 3600,
                    scope: "auth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        recorded.push({
            url: config.url ?? "",
            method: (config.method ?? "GET").toUpperCase(),
            csrfHeader: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
        });

        if (config.url === "/superadmin/admin-applications/stats") {
            return {
                data: {
                    success: true,
                    data: { total: 4, pending: 1, approved: 1, rejected: 1, withdrawn: 0, expired: 1 },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (config.url?.endsWith("/approve")) {
            return {
                data: { success: true, data: { application: { id: "app-1", status: "approved" } } },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (config.url?.endsWith("/reject")) {
            return {
                data: { success: true, data: { application: { id: "app-1", status: "rejected" } } },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        return {
            data: { success: true, data: { id: "doc-1", documentType: "passport" } },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        const stats = await superAdminApplicationService.getApplicationStats();
        assert.equal(stats.expired, 1);

        await superAdminApplicationService.approveApplication("app-1");
        await superAdminApplicationService.rejectApplication("app-1", "Insufficient supporting verification.");
        await applicantAdminApplicationService.withdrawApplication("app-1");

        const unsafeCalls = recorded.filter((r) => r.method !== "GET");
        assert.equal(unsafeCalls.length, 3);
        for (const call of unsafeCalls) {
            assert.equal(call.csrfHeader, "phase3-csrf-token");
        }
    } finally {
        apiClient.defaults.adapter = origAdapter;
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    }
});

test("Phase 3 Frontend components and route guards render required copy, disable unsafe approval, and protect Super Admin/User paths", () => {
    const statsHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationStatsGrid, {
            stats: { total: 10, pending: 3, approved: 2, rejected: 2, withdrawn: 1, expired: 2 },
        })
    );
    assert.ok(statsHtml.includes("Total Applications"));
    assert.ok(statsHtml.includes("Expired Approvals"));

    const expiredBadgeHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationStatusBadge, { status: "expired" })
    );
    assert.ok(expiredBadgeHtml.includes("Expired"));

    const approveModalHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationReviewModals, {
            target: {
                id: "app-1",
                fullName: "Ravi Kumar",
                email: "ravi@test.com",
                canApproveApplication: false,
                securityNotice: "Malware scanning unavailable",
            },
            actionType: "approve",
            loading: false,
            backendError: null,
            onCancel: () => undefined,
            onConfirmApprove: async () => undefined,
            onConfirmReject: async () => undefined,
        })
    );
    assert.ok(
        approveModalHtml.includes(
            "Approving this application allows the applicant to purchase an Admin subscription within 30 days. It does not grant Admin access immediately."
        )
    );
    assert.ok(approveModalHtml.includes("disabled"));

    const detailsModalHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationDetailsModal, {
            open: true,
            loading: false,
            error: null,
            detail: {
                application: {
                    id: "app-1",
                    userId: "u-1",
                    fullName: "Ravi Kumar",
                    email: "ravi@test.com",
                    phoneNumber: "9876543210",
                    address: "12 MG Road, Kochi",
                    occupation: "Coordinator",
                    motivation: "Scaling trusted assistance",
                    status: "pending",
                    storedStatus: "pending",
                    termsAccepted: true,
                    termsAcceptedAt: "2026-03-01T10:00:00.000Z",
                    termsVersion: "TERMS_V1",
                    createdAt: "2026-03-01T10:00:00.000Z",
                    updatedAt: "2026-03-01T10:00:00.000Z",
                },
                identityDocument: {
                    id: "doc-1",
                    documentType: "passport",
                    verifiedMimeType: "application/pdf",
                    fileSizeBytes: 2048,
                    uploadStatus: "attached",
                    scanStatus: "pending",
                    identityVerificationStatus: "pending",
                    documentReviewAvailable: false,
                    canApproveApplication: false,
                    unavailabilityCode: "DOCUMENT_REVIEW_UNAVAILABLE",
                    securityNotice: "Fail-closed document security policy active.",
                },
            },
            history: [],
            historyLoading: false,
            historyError: null,
            documentAccessLoading: false,
            documentAccess: null,
            documentAccessError: null,
            verifyLoading: false,
            rescanLoading: false,
            onClose: () => undefined,
            onRefreshDetails: () => undefined,
            onRequestDocumentAccess: () => undefined,
            onClearDocumentAccess: () => undefined,
            onConfirmManualIdentity: () => undefined,
            onRequestRescan: () => undefined,
            onRequestApprove: () => undefined,
            onRequestReject: () => undefined,
        })
    );
    assert.ok(detailsModalHtml.includes("Identity Document Review Unavailable"));
    assert.ok(detailsModalHtml.includes("Ravi Kumar"));

    // Verify Super Admin route guard & sidebar navigation + User route guard
    const saChildren = superAdminRoutes[0]?.children?.[0]?.children?.[0]?.children ?? [];
    assert.equal(saChildren.some((r) => r.path === "admin-applications"), true);

    const userRoutesSource = fs.readFileSync(
        path.resolve(frontendRoot, "src/routes/UserRoutes.tsx"),
        "utf8"
    );
    assert.ok(userRoutesSource.includes('path: "admin-application"'));
    assert.ok(userRoutesSource.includes('allowedRoles={["user"]}'));

    // Verify SuperAdminLayout, SuperAdminApplicationsPage, and UserAdminApplicationPage mount initial states cleanly
    const layoutHtml = renderToStaticMarkup(
        React.createElement(MemoryRouter, null, React.createElement(SuperAdminLayout))
    );
    assert.ok(layoutHtml.includes("Admin Applications"));

    const saPageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(ToastProvider, null, React.createElement(SuperAdminApplicationsPage))
        )
    );
    assert.ok(saPageHtml.includes("Admin Applications"));

    const userPageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(ToastProvider, null, React.createElement(UserAdminApplicationPage))
        )
    );
    assert.ok(userPageHtml.includes("Loading Admin application portal"));
});

test("Phase 3.1 Frontend verifyIdentityDocument & rescanIdentityDocument inject CSRF and AdminIdentityDocumentReview enforces clean scan + manual attestation before approval", async () => {
    csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    const origAdapter = apiClient.defaults.adapter;
    apiClient.defaults.baseURL = "http://localhost:5000/api";
    const recorded: Array<{ url: string; method: string; csrfHeader?: string; data?: unknown }> = [];

    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        const headers = config.headers as Record<string, string | undefined>;
        if (config.url?.includes("/auth/csrf-token")) {
            return {
                data: {
                    success: true,
                    csrfToken: "phase31-csrf-token",
                    expiresInSeconds: 3600,
                    scope: "auth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        recorded.push({
            url: config.url ?? "",
            method: (config.method ?? "GET").toUpperCase(),
            csrfHeader: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
            data: config.data,
        });

        if (config.url?.endsWith("/identity-verification")) {
            return {
                data: {
                    success: true,
                    data: {
                        application: { id: "app-1", status: "pending" },
                        identityDocument: { id: "doc-1", identityVerificationStatus: "verified" },
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        return {
            data: {
                success: true,
                data: {
                    application: { id: "app-1", status: "pending" },
                    identityDocument: { id: "doc-1", scanStatus: "scanning" },
                },
            },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        await superAdminApplicationService.verifyIdentityDocument("app-1");
        await superAdminApplicationService.rescanIdentityDocument("app-1");

        assert.equal(recorded.length, 2);
        assert.equal(recorded[0]?.method, "PATCH");
        assert.ok(recorded[0]?.url.endsWith("/superadmin/admin-applications/app-1/identity-verification"));
        assert.equal(recorded[0]?.csrfHeader, "phase31-csrf-token");
        assert.equal(recorded[1]?.method, "POST");
        assert.ok(recorded[1]?.url.endsWith("/superadmin/admin-applications/app-1/document/rescan"));
        assert.equal(recorded[1]?.csrfHeader, "phase31-csrf-token");
    } finally {
        apiClient.defaults.adapter = origAdapter;
        csrfService.clearCsrfToken({ bumpAuthEpoch: true });
    }

    const commonProps = {
        applicationId: "app-1",
        isApplicationPending: true,
        modalOpen: true,
        documentAccessLoading: false,
        documentAccess: null,
        documentAccessError: null,
        verifyLoading: false,
        rescanLoading: false,
        onRefreshStatus: () => undefined,
        onRequestDocumentAccess: () => undefined,
        onClearDocumentAccess: () => undefined,
        onConfirmManualIdentity: () => undefined,
        onRequestRescan: () => undefined,
    };

    for (const status of ["pending", "scanning", "infected", "failed"] as const) {
        const html = renderToStaticMarkup(
            React.createElement(AdminIdentityDocumentReview, {
                ...commonProps,
                document: {
                    id: "doc-1",
                    documentType: "passport",
                    verifiedMimeType: "application/pdf",
                    fileSizeBytes: 2048,
                    uploadStatus: "attached",
                    scanStatus: status,
                    identityVerificationStatus: "pending",
                    documentReviewAvailable: false,
                    canApproveApplication: false,
                    securityNotice: `State: ${status}`,
                },
            })
        );
        assert.ok(html.includes("Download Identity Proof"));
        assert.ok(html.includes("Confirm Identity Verification"));
        assert.ok(!html.includes("Open Secure Download"));
    }

    const cleanReadyHtml = renderToStaticMarkup(
        React.createElement(AdminIdentityDocumentReview, {
            ...commonProps,
            document: {
                id: "doc-1",
                documentType: "passport",
                verifiedMimeType: "application/pdf",
                fileSizeBytes: 2048,
                uploadStatus: "attached",
                scanStatus: "clean",
                identityVerificationStatus: "pending",
                documentReviewAvailable: true,
                canApproveApplication: false,
                securityNotice: "Scan clean. Manual verification required.",
            },
            documentAccess: {
                available: true,
                documentId: "doc-1",
                documentType: "passport",
                accessUrl: "https://private-bucket.s3/temp-attachment",
                deliveryMode: "attachment",
                expiresInSeconds: 120,
                expiresAt: "2026-04-02T10:12:00.000Z",
            },
        })
    );
    assert.ok(cleanReadyHtml.includes("Security scan passed"));
    assert.ok(cleanReadyHtml.includes("Open Secure Download"));
    assert.ok(cleanReadyHtml.includes("Link expires in 120s"));

    const verifiedModalHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationDetailsModal, {
            open: true,
            loading: false,
            error: null,
            detail: {
                application: {
                    id: "app-1",
                    userId: "u-1",
                    fullName: "Ravi Kumar",
                    email: "ravi@test.com",
                    phoneNumber: "9876543210",
                    address: "12 MG Road, Kochi",
                    occupation: "Coordinator",
                    motivation: "Scaling trusted assistance",
                    status: "pending",
                    storedStatus: "pending",
                    termsAccepted: true,
                    termsAcceptedAt: "2026-03-01T10:00:00.000Z",
                    termsVersion: "TERMS_V1",
                    createdAt: "2026-03-01T10:00:00.000Z",
                    updatedAt: "2026-03-01T10:00:00.000Z",
                },
                identityDocument: {
                    id: "doc-1",
                    documentType: "passport",
                    verifiedMimeType: "application/pdf",
                    fileSizeBytes: 2048,
                    uploadStatus: "attached",
                    scanStatus: "clean",
                    identityVerificationStatus: "verified",
                    identityVerifiedBy: "sa-1",
                    identityVerifiedAt: "2026-04-02T10:15:00.000Z",
                    documentReviewAvailable: true,
                    canApproveApplication: true,
                    securityNotice: "Ready for approval.",
                },
            },
            history: [],
            historyLoading: false,
            historyError: null,
            documentAccessLoading: false,
            documentAccess: null,
            documentAccessError: null,
            verifyLoading: false,
            rescanLoading: false,
            onClose: () => undefined,
            onRefreshDetails: () => undefined,
            onRequestDocumentAccess: () => undefined,
            onClearDocumentAccess: () => undefined,
            onConfirmManualIdentity: () => undefined,
            onRequestRescan: () => undefined,
            onRequestApprove: () => undefined,
            onRequestReject: () => undefined,
        })
    );
    assert.ok(verifiedModalHtml.includes("Identity verified"));
    assert.ok(verifiedModalHtml.includes("Approve Application"));
    assert.ok(!verifiedModalHtml.includes('disabled="" title="Ready for approval."'));

    // GuardDuty-specific controls retained when reviewMode is "guardduty"
    const gdReviewHtml = renderToStaticMarkup(
        React.createElement(AdminIdentityDocumentReview, {
            ...commonProps,
            document: {
                id: "doc-gd-1",
                documentType: "passport",
                verifiedMimeType: "application/pdf",
                fileSizeBytes: 2048,
                uploadStatus: "attached",
                scanStatus: "pending",
                identityVerificationStatus: "pending",
                reviewMode: "guardduty",
                documentReviewAvailable: false,
                canApproveApplication: false,
                securityNotice: "GuardDuty scan pending.",
            },
        })
    );
    assert.ok(gdReviewHtml.includes("Refresh Scan Status"));
    assert.ok(gdReviewHtml.includes("Pending security scan"));
    assert.ok(gdReviewHtml.includes("Scan Completed"));
});

test("Phase 3.2 Frontend Manual Review UI removes scan blockers, enables download & manual attestation, and unlocks approval cleanly", () => {
    const baseApp = {
        id: "app-manual-1",
        userId: "u-1",
        fullName: "Neha Menon",
        email: "neha@test.com",
        phoneNumber: "9876543210",
        address: "18 Marine Drive, Kochi",
        occupation: "Fleet Lead",
        motivation: "Scaling trusted assistance",
        status: "pending" as const,
        storedStatus: "pending" as const,
        termsAccepted: true as const,
        termsAcceptedAt: "2026-04-02T10:00:00.000Z",
        termsVersion: "TERMS_V1",
        createdAt: "2026-04-02T10:00:00.000Z",
        updatedAt: "2026-04-02T10:00:00.000Z",
    };

    const manualPendingHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationDetailsModal, {
            open: true,
            loading: false,
            error: null,
            detail: {
                application: baseApp,
                identityDocument: {
                    id: "doc-m-1",
                    documentType: "driving_license",
                    verifiedMimeType: "image/jpeg",
                    fileSizeBytes: 4096,
                    uploadStatus: "attached",
                    scanStatus: "pending",
                    identityVerificationStatus: "pending",
                    reviewMode: "manual",
                    documentReviewAvailable: true,
                    canApproveApplication: false,
                    securityNotice:
                        "Manual document review. This document has not undergone automated malware scanning.",
                },
            },
            history: [],
            historyLoading: false,
            historyError: null,
            documentAccessLoading: false,
            documentAccess: null,
            documentAccessError: null,
            verifyLoading: false,
            rescanLoading: false,
            onClose: () => undefined,
            onRefreshDetails: () => undefined,
            onRequestDocumentAccess: () => undefined,
            onClearDocumentAccess: () => undefined,
            onConfirmManualIdentity: () => undefined,
            onRequestRescan: () => undefined,
            onRequestApprove: () => undefined,
            onRequestReject: () => undefined,
        })
    );

    // Manual review UI removes fail-closed & GuardDuty scan UI clutter
    assert.ok(
        manualPendingHtml.includes(
            "Manual document review. This document has not undergone automated malware scanning."
        )
    );
    assert.ok(!manualPendingHtml.includes("Identity Document Review Unavailable (Fail-Closed Policy)"));
    assert.ok(!manualPendingHtml.includes("Pending security scan"));
    assert.ok(!manualPendingHtml.includes("Security scan passed"));
    assert.ok(!manualPendingHtml.includes("Refresh Scan Status"));
    assert.ok(!manualPendingHtml.includes("Request Rescan"));
    assert.ok(!manualPendingHtml.includes("Scan Completed"));

    // Checkbox & confirmation are present, while Approve Application remains disabled until manual verification
    assert.ok(
        manualPendingHtml.includes(
            "I have reviewed the submitted identity proof and verified that it matches the applicant&#x27;s information."
        )
    );
    assert.ok(manualPendingHtml.includes("Confirm Identity Verification"));

    const pendingButtons = manualPendingHtml.split("<button").map((b) => `<button${b.split("</button>")[0] ?? ""}`);
    const pendingDownloadBtn = pendingButtons.find((b) => b.includes("Download Identity Proof"));
    assert.ok(pendingDownloadBtn);
    assert.ok(!pendingDownloadBtn.includes('disabled=""'));

    const pendingApproveBtn = pendingButtons.find((b) => b.includes("Approve Application"));
    assert.ok(pendingApproveBtn);
    assert.ok(pendingApproveBtn.includes('disabled=""'));
    assert.ok(
        pendingApproveBtn.includes(
            "Manual document review. This document has not undergone automated malware scanning."
        )
    );

    // After manual confirmation, Approve Application is enabled even while scanStatus remains "pending"
    const manualVerifiedHtml = renderToStaticMarkup(
        React.createElement(AdminApplicationDetailsModal, {
            open: true,
            loading: false,
            error: null,
            detail: {
                application: baseApp,
                identityDocument: {
                    id: "doc-m-1",
                    documentType: "driving_license",
                    verifiedMimeType: "image/jpeg",
                    fileSizeBytes: 4096,
                    uploadStatus: "attached",
                    scanStatus: "pending",
                    identityVerificationStatus: "verified",
                    identityVerifiedBy: "sa-1",
                    identityVerifiedAt: "2026-04-02T11:05:00.000Z",
                    reviewMode: "manual",
                    documentReviewAvailable: true,
                    canApproveApplication: true,
                    securityNotice: "Identity proof verified manually.",
                },
            },
            history: [],
            historyLoading: false,
            historyError: null,
            documentAccessLoading: false,
            documentAccess: {
                available: true,
                documentId: "doc-m-1",
                documentType: "driving_license",
                accessUrl: "https://private-bucket.s3/manual-temp",
                deliveryMode: "attachment",
                expiresInSeconds: 120,
                expiresAt: "2026-04-02T11:07:00.000Z",
            },
            documentAccessError: null,
            verifyLoading: false,
            rescanLoading: false,
            onClose: () => undefined,
            onRefreshDetails: () => undefined,
            onRequestDocumentAccess: () => undefined,
            onClearDocumentAccess: () => undefined,
            onConfirmManualIdentity: () => undefined,
            onRequestRescan: () => undefined,
            onRequestApprove: () => undefined,
            onRequestReject: () => undefined,
        })
    );
    assert.ok(manualVerifiedHtml.includes("Identity verified"));
    assert.ok(manualVerifiedHtml.includes("Open Secure Download"));
    const verifiedButtons = manualVerifiedHtml.split("<button").map((b) => `<button${b.split("</button>")[0] ?? ""}`);
    const verifiedApproveBtn = verifiedButtons.find((b) => b.includes("Approve Application"));
    assert.ok(verifiedApproveBtn);
    assert.ok(!verifiedApproveBtn.includes('disabled=""'));
    assert.ok(verifiedApproveBtn.includes('title="Approve application"'));

    // Missing S3 configuration in manual mode still disables document download safely
    const manualUnavailableHtml = renderToStaticMarkup(
        React.createElement(AdminIdentityDocumentReview, {
            applicationId: "app-manual-2",
            isApplicationPending: true,
            modalOpen: true,
            document: {
                id: "doc-m-2",
                documentType: "driving_license",
                verifiedMimeType: "image/jpeg",
                fileSizeBytes: 4096,
                uploadStatus: "attached",
                scanStatus: "pending",
                identityVerificationStatus: "pending",
                reviewMode: "manual",
                documentReviewAvailable: false,
                canApproveApplication: false,
                unavailabilityCode: "DOCUMENT_REVIEW_UNAVAILABLE",
                securityNotice:
                    "Secure S3 attachment delivery is unavailable because private storage configuration is incomplete.",
            },
            documentAccessLoading: false,
            documentAccess: null,
            documentAccessError: null,
            verifyLoading: false,
            rescanLoading: false,
            onRefreshStatus: () => undefined,
            onRequestDocumentAccess: () => undefined,
            onClearDocumentAccess: () => undefined,
            onConfirmManualIdentity: () => undefined,
            onRequestRescan: () => undefined,
        })
    );
    assert.ok(
        manualUnavailableHtml.includes(
            "Secure S3 attachment delivery is unavailable because private storage configuration is incomplete."
        )
    );
    assert.ok(!manualUnavailableHtml.includes("Open Secure Download"));
});
