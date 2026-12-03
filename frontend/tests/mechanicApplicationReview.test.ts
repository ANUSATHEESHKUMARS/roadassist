import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let adminMechanicService: typeof import("../src/services/admin/adminMechanicService.js");
let mechanicApplicationService: typeof import("../src/services/mechanic/mechanicApplicaitonService.js");
let displayUtils: typeof import("../src/utils/mechanicApplicationDisplay.js");
let MechanicApplicationStatusPage: React.FC;
let AdminMechanicPage: React.FC;
let MechanicDocumentPreviewModal: React.FC<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    loading: boolean;
    error: string | null;
    document: {
        documentType: string;
        originalName: string;
        mimeType: string;
        verificationStatus: "pending" | "verified" | "rejected";
        rejectionReason?: string;
        uploadedAt?: string;
        previewSupported: boolean;
        url: string;
    } | null;
    onRetry?: () => void;
}>;
let ToastProvider: React.FC<{ children: React.ReactNode }>;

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
        adminSvcMod,
        mechSvcMod,
        displayMod,
        toastMod,
        statusPageMod,
        adminPageMod,
        modalMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/apiRoutes.ts"),
        vite.ssrLoadModule("/src/services/admin/adminMechanicService.ts"),
        vite.ssrLoadModule("/src/services/mechanic/mechanicApplicaitonService.ts"),
        vite.ssrLoadModule("/src/utils/mechanicApplicationDisplay.ts"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
        vite.ssrLoadModule("/src/pages/mechanic/MechanicApplicationStatusPage.tsx"),
        vite.ssrLoadModule("/src/pages/admin/AdminMechanicpage.tsx"),
        vite.ssrLoadModule("/src/components/mechanic/MechanicDocumentPreviewModal.tsx"),
    ]);

    apiClient = apiClientMod.default;
    API_ROUTES = routesMod.default;
    adminMechanicService = adminSvcMod as typeof adminMechanicService;
    mechanicApplicationService = mechSvcMod as typeof mechanicApplicationService;
    displayUtils = displayMod as typeof displayUtils;
    ToastProvider = toastMod.ToastProvider as typeof ToastProvider;
    MechanicApplicationStatusPage =
        statusPageMod.default as React.FC;
    AdminMechanicPage = adminPageMod.default as React.FC;
    MechanicDocumentPreviewModal =
        modalMod.MechanicDocumentPreviewModal as typeof MechanicDocumentPreviewModal;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("resolveSpecializationDisplayGroups renders readable names and never produces [object Object]", () => {
    const groupsFromBackend = displayUtils.resolveSpecializationDisplayGroups(
        [
            {
                categoryId: "cat_1",
                categoryName: "Engine & Drivetrain",
                subcategories: [
                    {
                        subcategoryId: "sub_1",
                        subcategoryName: "Alternator Repair",
                        verificationStatus: "approved",
                    },
                    {
                        subcategoryId: "sub_2",
                        verificationStatus: "pending",
                    },
                ],
            },
        ],
        [
            {
                id: "cat_1",
                name: "Engine & Drivetrain",
                slug: "engine",
                isActive: true,
                subcategories: [
                    { id: "sub_2", name: "Battery Replacement", slug: "battery", isActive: true },
                ],
            },
        ]
    );

    assert.equal(groupsFromBackend.length, 1);
    assert.equal(groupsFromBackend[0].categoryName, "Engine & Drivetrain");
    assert.equal(groupsFromBackend[0].subcategories[0].subcategoryName, "Alternator Repair");
    assert.equal(groupsFromBackend[0].subcategories[1].subcategoryName, "Battery Replacement");

    const serialized = JSON.stringify(groupsFromBackend);
    assert.equal(serialized.includes("[object Object]"), false);

    const legacyGroups = displayUtils.resolveSpecializationDisplayGroups(["Roadside Electrical"]);
    assert.equal(legacyGroups.length, 1);
    assert.equal(legacyGroups[0].categoryName, "Roadside Electrical");
    assert.equal(legacyGroups[0].subcategories.length, 0);

    assert.deepEqual(displayUtils.resolveSpecializationDisplayGroups([]), []);
});

test("formatters return readable document labels, MIME badges, and status metadata", () => {
    assert.equal(displayUtils.formatDocumentTypeLabel("id_proof"), "Government Identification");
    assert.equal(
        displayUtils.formatDocumentTypeLabel("custom_workshop_permit"),
        "Custom Workshop Permit"
    );
    assert.equal(displayUtils.formatMimeTypeBadge("application/pdf"), "PDF");
    assert.equal(displayUtils.formatMimeTypeBadge("image/jpeg"), "JPEG");

    assert.equal(displayUtils.getDocumentStatusMeta("verified").label, "Verified");
    assert.equal(displayUtils.getDocumentStatusMeta("rejected").label, "Rejected");
    assert.equal(displayUtils.getSpecializationStatusMeta("approved").label, "Approved");
});

test("admin and applicant document services hit secure signed-URL and review endpoints and propagate failures", async () => {
    const requests: Array<{ method?: string; url?: string; data?: unknown }> = [];
    const originalAdapter = apiClient.defaults.adapter;

    try {
        apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
            requests.push({
                method: config.method,
                url: config.url,
                data: config.data ? JSON.parse(String(config.data)) : undefined,
            });

            if (config.url?.includes("missing_doc")) {
                throw new Error("Document not found");
            }

            return {
                status: 200,
                statusText: "OK",
                headers: {},
                config,
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        applicationId: "app_1",
                        documentType: "id_proof",
                        originalName: "id.pdf",
                        mimeType: "application/pdf",
                        verificationStatus: "verified",
                        previewSupported: true,
                        url: "https://signed.s3.example.com/id.pdf?X-Amz-Expires=300",
                        expiresInSeconds: 300,
                    },
                },
            };
        };

        const adminView = await adminMechanicService.getMechanicDocumentViewUrl("app_1", "id_proof");
        assert.equal(adminView.data.expiresInSeconds, 300);
        assert.equal(
            requests[0].url,
            API_ROUTES.ADMIN.MECHANIC_APPLICATION_DOCUMENT_VIEW("app_1", "id_proof")
        );
        assert.equal(requests[0].method, "get");

        const myView = await mechanicApplicationService.getMyMechanicApplicationDocumentUrl("id_proof");
        assert.equal(myView.data.previewSupported, true);
        assert.equal(
            requests[1].url,
            API_ROUTES.MECHANIC.MY_APPLICATION_DOCUMENT_VIEW("id_proof")
        );
        assert.equal(requests[1].method, "get");

        await adminMechanicService.reviewMechanicDocument("app_1", "id_proof", {
            decision: "rejected",
            rejectionReason: "Blurry scan",
        });
        assert.equal(
            requests[2].url,
            API_ROUTES.ADMIN.REVIEW_MECHANIC_DOCUMENT("app_1", "id_proof")
        );
        assert.equal(requests[2].method, "patch");
        assert.deepEqual(requests[2].data, {
            decision: "rejected",
            rejectionReason: "Blurry scan",
        });

        await assert.rejects(
            () => adminMechanicService.getMechanicDocumentViewUrl("app_1", "missing_doc")
        );
    } finally {
        apiClient.defaults.adapter = originalAdapter;
    }
});

test("User status page, Admin review page, and Preview modal render cleanly and maintain role separation", () => {
    const statusMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(MechanicApplicationStatusPage)
            )
        )
    );
    assert.equal(statusMarkup.includes("[object Object]"), false);

    const adminMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(AdminMechanicPage)
            )
        )
    );
    assert.ok(adminMarkup.includes("Mechanic Applications"));

    const modalMarkup = renderToStaticMarkup(
        React.createElement(MechanicDocumentPreviewModal, {
            open: false,
            onOpenChange: () => undefined,
            loading: false,
            error: null,
            document: null,
        })
    );
    assert.equal(typeof modalMarkup, "string");

    const userPageSource = fs.readFileSync(
        path.resolve(frontendRoot, "src/pages/mechanic/MechanicApplicationStatusPage.tsx"),
        "utf8"
    );
    assert.equal(userPageSource.includes("application.specializations ?? []).join"), false);
    assert.equal(userPageSource.includes("reviewMechanicDocument"), false);
    assert.equal(userPageSource.includes("approveMechanicApplication"), false);
    assert.equal(userPageSource.includes("View Document"), true);
    assert.equal(userPageSource.includes("MechanicDocumentPreviewModal"), true);

    const adminPageSource = fs.readFileSync(
        path.resolve(frontendRoot, "src/pages/admin/AdminMechanicpage.tsx"),
        "utf8"
    );
    assert.equal(
        adminPageSource.includes("Secure file viewing requires a backend endpoint"),
        false
    );
    assert.equal(adminPageSource.includes("reviewMechanicDocument"), true);
    assert.equal(adminPageSource.includes("getMechanicDocumentViewUrl"), true);
    assert.equal(adminPageSource.includes("pendingDocuments > 0"), true);
    assert.equal(adminPageSource.includes("rejectedDocuments > 0"), true);
});
