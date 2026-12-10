import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: {
    defaults: {
        adapter?: AxiosAdapter;
    };
};
let API_ROUTES: typeof import("../src/services/apiRoutes.js")["default"];
let mechanicBankService: typeof import("../src/services/mechanic/mechanicBankService.js")["mechanicBankService"];
let adminBankService: typeof import("../src/services/admin/adminBankService.js")["adminBankService"];
let bankValidation: typeof import("../src/utils/mechanicBankValidation.js");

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
    const mechSvcMod = await vite.ssrLoadModule(
        "/src/services/mechanic/mechanicBankService.ts"
    );
    const adminSvcMod = await vite.ssrLoadModule(
        "/src/services/admin/adminBankService.ts"
    );
    const validationMod = await vite.ssrLoadModule(
        "/src/utils/mechanicBankValidation.ts"
    );

    apiClient = apiClientMod.default;
    API_ROUTES = routesMod.default;
    mechanicBankService = mechSvcMod.mechanicBankService;
    adminBankService = adminSvcMod.adminBankService;
    bankValidation = validationMod as typeof bankValidation;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

function mockAdapter(
    handler: (config: InternalAxiosRequestConfig) => {
        status: number;
        data: unknown;
    }
) {
    const captured: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async (config) => {
        captured.push(config);
        const result = handler(config);
        if (result.status >= 400) {
            const err = Object.assign(
                new Error(`Request failed with status ${result.status}`),
                {
                    isAxiosError: true,
                    config,
                    response: {
                        status: result.status,
                        statusText: "Error",
                        headers: {},
                        config,
                        data: result.data,
                    },
                }
            );
            throw err;
        }

        return {
            status: result.status,
            statusText: "OK",
            headers: {},
            config,
            data: result.data,
        };
    };
    return captured;
}

test("API_ROUTES exposes mechanic and admin bank verification paths cleanly", () => {
    assert.equal(API_ROUTES.MECHANIC.BANK_DETAILS, "/mechanic/bank-details");
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.BASE,
        "/admin/bank-verifications"
    );
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.BY_ID("bank-1"),
        "/admin/bank-verifications/bank-1"
    );
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.HISTORY("bank-1"),
        "/admin/bank-verifications/bank-1/history"
    );
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.APPROVE("bank-1"),
        "/admin/bank-verifications/bank-1/approve"
    );
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.REJECT("bank-1"),
        "/admin/bank-verifications/bank-1/reject"
    );
    assert.equal(
        API_ROUTES.ADMIN.BANK_VERIFICATIONS.REQUEST_CORRECTIONS("bank-1"),
        "/admin/bank-verifications/bank-1/request-corrections"
    );
});

test("validateMechanicBankForm validates fields, confirms account match, normalizes IFSC, and omits confirmAccountNumber", () => {
    const invalid = bankValidation.validateMechanicBankForm({
        accountHolderName: "A",
        bankName: "",
        accountNumber: "123",
        confirmAccountNumber: "999",
        ifscCode: "bad",
        upiId: "not-a-upi",
    });

    assert.equal(invalid.isValid, false);
    assert.ok(invalid.errors.accountHolderName);
    assert.ok(invalid.errors.bankName);
    assert.ok(invalid.errors.accountNumber);
    assert.ok(invalid.errors.confirmAccountNumber);
    assert.ok(invalid.errors.ifscCode);
    assert.ok(invalid.errors.upiId);

    const valid = bankValidation.validateMechanicBankForm({
        accountHolderName: "  Ravi   Kumar  ",
        bankName: " State Bank of India ",
        accountNumber: "1234 5678 9012",
        confirmAccountNumber: "123456789012",
        ifscCode: " sbin0001234 ",
        upiId: " ravi@oksbi ",
    });

    assert.equal(valid.isValid, true);
    assert.deepEqual(valid.errors, {});
    assert.deepEqual(valid.normalizedPayload, {
        accountHolderName: "Ravi Kumar",
        bankName: "State Bank of India",
        accountNumber: "123456789012",
        ifscCode: "SBIN0001234",
        upiId: "ravi@oksbi",
    });
    assert.equal(
        "confirmAccountNumber" in valid.normalizedPayload,
        false
    );
});

test("BANK_STATUS_META covers all 4 statuses cleanly and validateAdminBankReason enforces 5-500 chars", () => {
    for (const status of [
        "pending",
        "approved",
        "rejected",
        "changes_requested",
    ] as const) {
        const meta = bankValidation.BANK_STATUS_META[status];
        assert.ok(meta.label.length > 0);
        assert.ok(meta.mechanicMessage.length > 0);
    }

    assert.ok(
        bankValidation.BANK_STATUS_META.approved.mechanicMessage.includes(
            "internal RoadAssist review"
        )
    );

    assert.ok(bankValidation.validateAdminBankReason("abc", "reject"));
    assert.ok(
        bankValidation.validateAdminBankReason(
            "x".repeat(501),
            "request corrections"
        )
    );
    assert.equal(
        bankValidation.validateAdminBankReason(
            "IFSC code appears invalid for this bank branch",
            "reject"
        ),
        null
    );
});

test("mechanicBankService fetches null/masked data, submits, updates, and surfaces errors", async () => {
    const sampleSafeAccount = {
        id: "bank-1",
        mechanicId: "mech-1",
        accountHolderName: "Ravi Kumar",
        bankName: "SBI",
        maskedAccountNumber: "********9012",
        accountLast4: "9012",
        ifscCode: "SBIN0001234",
        status: "pending",
        verificationNotice:
            "Internal RoadAssist review validates format and submission consistency only.",
        verificationHistory: [],
    };

    const captured = mockAdapter((config) => {
        if (config.method === "get") {
            return {
                status: 200,
                data: { success: true, message: "None", data: null },
            };
        }
        return {
            status: 200,
            data: { success: true, message: "Saved", data: sampleSafeAccount },
        };
    });

    const empty = await mechanicBankService.getMyBankDetails();
    assert.equal(empty, null);

    const submitted = await mechanicBankService.submitBankDetails({
        accountHolderName: "Ravi Kumar",
        bankName: "SBI",
        accountNumber: "123456789012",
        ifscCode: "SBIN0001234",
    });
    assert.equal(submitted.maskedAccountNumber, "********9012");
    assert.equal(captured[1]?.method, "post");

    const updated = await mechanicBankService.updateBankDetails({
        accountHolderName: "Ravi Kumar",
        bankName: "SBI",
        accountNumber: "123456789012",
        ifscCode: "SBIN0001234",
    });
    assert.equal(updated.status, "pending");
    assert.equal(captured[2]?.method, "put");

    mockAdapter(() => ({
        status: 400,
        data: { success: false, message: "Invalid IFSC code" },
    }));
    await assert.rejects(() =>
        mechanicBankService.updateBankDetails({
            accountHolderName: "Ravi Kumar",
            bankName: "SBI",
            accountNumber: "123456789012",
            ifscCode: "INVALID0000",
        })
    );
});

test("adminBankService handles pagination, search, filters, server counts, details, history, and review actions", async () => {
    const sampleDetail = {
        id: "bank-1",
        mechanicId: "mech-1",
        mechanicName: "Ravi Kumar",
        mechanicEmail: "ravi@roadassist.test",
        accountHolderName: "Ravi Kumar",
        bankName: "SBI",
        maskedAccountNumber: "********9012",
        accountLast4: "9012",
        ifscCode: "SBIN0001234",
        status: "pending",
        verificationNotice:
            "Internal RoadAssist review validates format and submission consistency only.",
        verificationHistory: [
            {
                mechanicId: "mech-1",
                previousStatus: null,
                newStatus: "pending",
                timestamp: "2026-11-30T05:00:00.000Z",
            },
        ],
    };

    const captured = mockAdapter((config) => {
        const url = config.url ?? "";
        if (url.endsWith("/history")) {
            return {
                status: 200,
                data: {
                    success: true,
                    message: "History",
                    data: sampleDetail.verificationHistory,
                },
            };
        }
        if (url.endsWith("/approve")) {
            return {
                status: 200,
                data: {
                    success: true,
                    message: "Approved",
                    data: { ...sampleDetail, status: "approved" },
                },
            };
        }
        if (url.endsWith("/reject")) {
            return {
                status: 200,
                data: {
                    success: true,
                    message: "Rejected",
                    data: { ...sampleDetail, status: "rejected" },
                },
            };
        }
        if (url.endsWith("/request-corrections")) {
            return {
                status: 200,
                data: {
                    success: true,
                    message: "Corrections",
                    data: { ...sampleDetail, status: "changes_requested" },
                },
            };
        }
        if (url === "/admin/bank-verifications/bank-1") {
            return {
                status: 200,
                data: { success: true, message: "Details", data: sampleDetail },
            };
        }

        const statusParam = (config.params as Record<string, unknown> | undefined)
            ?.status;
        const countByStatus: Record<string, number> = {
            pending: 3,
            approved: 7,
            rejected: 1,
            changes_requested: 2,
        };
        const total =
            typeof statusParam === "string"
                ? (countByStatus[statusParam] ?? 0)
                : 13;

        return {
            status: 200,
            data: {
                success: true,
                message: "List",
                data: {
                    items: [sampleDetail],
                    total,
                    page: 2,
                    limit: 20,
                    totalPages: 2,
                },
            },
        };
    });

    const pageRes = await adminBankService.getSubmissions({
        page: 2,
        limit: 20,
        status: "pending",
        search: "Ravi",
    });
    assert.equal(pageRes.page, 2);
    assert.equal(pageRes.limit, 20);
    assert.equal(pageRes.items[0]?.maskedAccountNumber, "********9012");
    assert.deepEqual(captured[0]?.params, {
        page: 2,
        limit: 20,
        status: "pending",
        search: "Ravi",
    });

    const counts = await adminBankService.getVerificationCounts();
    assert.deepEqual(counts, {
        all: 13,
        pending: 3,
        approved: 7,
        rejected: 1,
        changes_requested: 2,
    });

    const detail = await adminBankService.getSubmissionDetails("bank-1");
    assert.equal(detail.mechanicName, "Ravi Kumar");

    const history = await adminBankService.getVerificationHistory("bank-1");
    assert.equal(history.length, 1);

    const approved = await adminBankService.approveSubmission(
        "bank-1",
        "Checked IFSC and holder name"
    );
    assert.equal(approved.status, "approved");

    const rejected = await adminBankService.rejectSubmission(
        "bank-1",
        "IFSC mismatch with bank name"
    );
    assert.equal(rejected.status, "rejected");

    const corrections = await adminBankService.requestCorrections(
        "bank-1",
        "Please fix account holder spelling"
    );
    assert.equal(corrections.status, "changes_requested");
});

test("Route, sidebar, and page wiring uses shared components without leaking sensitive data to storage", () => {
    const readSrc = (rel: string) =>
        fs.readFileSync(path.join(frontendRoot, rel), "utf8");

    const mechRoutes = readSrc("src/routes/MechanicRoutes.tsx");
    assert.ok(mechRoutes.includes('"/mechanic/profile"'));
    assert.ok(mechRoutes.includes("MechanicProfilePage"));
    assert.ok(mechRoutes.includes('"/mechanic/bank-details"'));
    assert.ok(mechRoutes.includes("MechanicBankDetailsPage"));
    assert.equal(mechRoutes.split('"/mechanic/bank-details"').length - 1, 1);

    const mechSidebar = readSrc("src/components/mechanic/MechanicSidebar.tsx");
    assert.ok(mechSidebar.includes('"Bank Details"'));
    assert.ok(mechSidebar.includes('"/mechanic/bank-details"'));
    assert.ok(mechSidebar.includes('"/mechanic/profile"'));
    assert.ok(mechSidebar.includes("Landmark"));
    assert.ok(mechSidebar.includes("bg-primary text-primary-foreground"));
    assert.equal(mechSidebar.split('"/mechanic/bank-details"').length - 1, 1);

    const mechHeader = readSrc("src/components/mechanic/MechanicHeader.tsx");
    assert.ok(mechHeader.includes("onOpenMenu"));

    const mechLayout = readSrc("src/components/mechanic/MechanicLayout.tsx");
    assert.ok(mechLayout.includes("sidebarOpen"));

    const mechBankPage = readSrc("src/pages/mechanic/MechanicBankDetailsPage.tsx");
    assert.ok(mechBankPage.includes("MechanicBankDetailsSection"));

    const adminRoutes = readSrc("src/routes/AdminRoutes.tsx");
    assert.ok(adminRoutes.includes('"bank-verifications"'));
    assert.ok(adminRoutes.includes("AdminBankVerificationPage"));

    const adminSidebar = readSrc("src/components/admin/layout/AdminSidebar.tsx");
    assert.ok(adminSidebar.includes('"/admin/bank-verifications"'));

    const bankSection = readSrc(
        "src/components/mechanic/MechanicBankDetailsSection.tsx"
    );
    assert.ok(!bankSection.includes("localStorage"));
    assert.ok(!bankSection.includes("sessionStorage"));
    assert.ok(bankSection.includes("ConfirmActionModal"));

    const adminPage = readSrc("src/pages/admin/AdminBankVerificationPage.tsx");
    assert.ok(adminPage.includes("UserPagination"));
    assert.ok(adminPage.includes("AdminBankVerificationDialog"));
    assert.ok(adminPage.includes("AdminBankActionModals"));
});

