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
let adminSubscriptionService: typeof import("../src/services/user/adminSubscriptionService.js")["adminSubscriptionService"];
let walletMeta: typeof import("../src/utils/walletTransactionMeta.js");
let ToastProvider: typeof import("../src/components/ui/toast/ToastProvider.js")["ToastProvider"];
let AdminSubscriptionSection: typeof import("../src/components/user/adminSubscription/AdminSubscriptionSection.js")["AdminSubscriptionSection"];
let UserAdminApplicationPage: typeof import("../src/pages/user/UserAdminApplicationPage.js")["UserAdminApplicationPage"];
let AdminLayout: typeof import("../src/layouts/AdminLayout.js")["default"];
let AdminHeader: typeof import("../src/components/admin/layout/AdminHeader.js")["AdminHeader"];
let SuperAdminRevenuePage: typeof import("../src/pages/superAdmin/SuperAdminRevenuePage.js")["SuperAdminRevenuePage"];
let WalletDashboardView: typeof import("../src/components/wallet/WalletDashboardView.js")["WalletDashboardView"];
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
        subSvcMod,
        walletMetaMod,
        toastMod,
        subSecMod,
        userAppMod,
        adminLayoutMod,
        adminHeaderMod,
        saRevMod,
        walletViewMod,
        authStoreMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/utils/adminApplicationFormat.ts"),
        vite.ssrLoadModule("/src/services/user/adminSubscriptionService.ts"),
        vite.ssrLoadModule("/src/utils/walletTransactionMeta.ts"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
        vite.ssrLoadModule(
            "/src/components/user/adminSubscription/AdminSubscriptionSection.tsx"
        ),
        vite.ssrLoadModule("/src/pages/user/UserAdminApplicationPage.tsx"),
        vite.ssrLoadModule("/src/layouts/AdminLayout.tsx"),
        vite.ssrLoadModule("/src/components/admin/layout/AdminHeader.tsx"),
        vite.ssrLoadModule("/src/pages/superAdmin/SuperAdminRevenuePage.tsx"),
        vite.ssrLoadModule("/src/components/wallet/WalletDashboardView.tsx"),
        vite.ssrLoadModule("/src/store/authStore.ts"),
    ]);

    apiClient = apiMod.default;
    csrfService = csrfMod as typeof csrfService;
    adminApplicationFormat = fmtMod as typeof adminApplicationFormat;
    adminSubscriptionService = subSvcMod.adminSubscriptionService;
    walletMeta = walletMetaMod as typeof walletMeta;
    ToastProvider = toastMod.ToastProvider;
    AdminSubscriptionSection = subSecMod.AdminSubscriptionSection;
    UserAdminApplicationPage = userAppMod.UserAdminApplicationPage;
    AdminLayout = adminLayoutMod.default;
    AdminHeader = adminHeaderMod.AdminHeader;
    SuperAdminRevenuePage = saRevMod.SuperAdminRevenuePage;
    WalletDashboardView = walletViewMod.WalletDashboardView;
    useAuthStore = authStoreMod.useAuthStore;
});

test.after(async () => {
    await vite?.close();
});

test("formatPaiseToInr formats default and custom Super Admin plan prices accurately", () => {
    assert.equal(adminApplicationFormat.formatPaiseToInr(99900, "INR"), "₹999");
    assert.equal(adminApplicationFormat.formatPaiseToInr(999900, "INR"), "₹9,999");
    assert.equal(adminApplicationFormat.formatPaiseToInr(149950, "INR"), "₹1,499.50");
});

test("adminSubscriptionService calls expected backend endpoints and sends X-CSRF-Token on unsafe POST calls", async () => {
    const requests: Array<{
        method: string;
        url: string;
        csrfHeader: string | undefined;
        data: unknown;
    }> = [];

    const originalAdapter = apiClient.defaults.adapter;
    csrfService.clearCsrfToken();

    // Fallback: if setCsrfTokenForTesting is unavailable, set via axios mock response header/data
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        const method = (config.method ?? "GET").toUpperCase();
        const url = config.url ?? "";
        const headers = config.headers as Record<string, string | undefined>;

        if (url.endsWith("/auth/csrf-token")) {
            return {
                data: { success: true, csrfToken: "csrf_sub_token_123" },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        requests.push({
            method,
            url,
            csrfHeader: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
            data: config.data ? JSON.parse(String(config.data)) : undefined,
        });

        if (url === "/admin-subscriptions/plans") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: [
                        {
                            id: "plan_1",
                            code: "monthly",
                            name: "Monthly Plan",
                            pricePaise: 99900,
                            currency: "INR",
                            durationDays: 30,
                        },
                    ],
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (url === "/admin-subscriptions/me") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        status: "none",
                        remainingDays: 0,
                        isGrandfatheredAdmin: false,
                        adminSuspended: false,
                        canAccessAdmin: false,
                        subscription: null,
                        eligibility: { canPurchaseInitial: true },
                        latestPayment: null,
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (url === "/admin-subscriptions/payments") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        payments: [],
                        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        if (url === "/admin-subscriptions/payment-order") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        paymentId: "payrec_1",
                        orderId: "payrec_1",
                        razorpayOrderId: "order_rzp_1",
                        amount: 99900,
                        amountInPaise: 99900,
                        currency: "INR",
                        keyId: "rzp_test_key",
                        planId: "plan_1",
                        planCode: "monthly",
                        planName: "Monthly Plan",
                        durationDays: 30,
                        purchaseType: "initial",
                        checkoutExpiresAt: "2026-12-10T10:15:00.000Z",
                        reusedExistingOrder: false,
                    },
                },
                status: 201,
                statusText: "Created",
                headers: {},
                config,
            };
        }

        if (url === "/admin-subscriptions/verify-payment") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        alreadyProcessed: false,
                        status: "active",
                        planName: "Monthly Plan",
                        startsAt: "2026-12-10T10:00:00.000Z",
                        expiresAt: "2027-01-09T10:00:00.000Z",
                        canAccessAdmin: true,
                        roles: ["user", "admin"],
                        activeRole: "user",
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        throw new Error(`Unexpected request: ${method} ${url}`);
    }) as AxiosAdapter;

    try {
        const plans = await adminSubscriptionService.getActivePlans();
        assert.equal(plans.length, 1);
        assert.equal(plans[0]?.code, "monthly");

        const myStatus = await adminSubscriptionService.getMySubscriptionStatus();
        assert.equal(myStatus.eligibility.canPurchaseInitial, true);

        const hist = await adminSubscriptionService.getPaymentHistory(2, 5);
        assert.equal(hist.payments.length, 0);

        const order = await adminSubscriptionService.createPaymentOrder({ planId: "plan_1" });
        assert.equal(order.razorpayOrderId, "order_rzp_1");

        const verify = await adminSubscriptionService.verifyPayment({
            razorpayOrderId: "order_rzp_1",
            razorpayPaymentId: "pay_rzp_1",
            razorpaySignature: "sig_1",
        });
        assert.equal(verify.status, "active");
        assert.equal(verify.activeRole, "user");
        assert.deepEqual(verify.roles, ["user", "admin"]);

        const postOrderReq = requests.find((r) => r.url === "/admin-subscriptions/payment-order");
        const postVerifyReq = requests.find((r) => r.url === "/admin-subscriptions/verify-payment");
        assert.ok(postOrderReq?.csrfHeader);
        assert.ok(postVerifyReq?.csrfHeader);
    } finally {
        apiClient.defaults.adapter = originalAdapter;
    }
});

test("WALLET_TRANSACTION_TYPE_META & SuperAdminRevenuePage safely handle ADMIN_SUBSCRIPTION_REVENUE_CREDITED", () => {
    const meta = walletMeta.WALLET_TRANSACTION_TYPE_META.ADMIN_SUBSCRIPTION_REVENUE_CREDITED;
    assert.ok(meta);
    assert.equal(meta.label, "Admin Subscription Revenue");
    assert.ok(meta.badgeClassName.length > 0);

    const html = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(WalletDashboardView, {
                    title: "Platform Revenue",
                    subtitle: "Platform Revenue Ledger",
                    accountBadgeLabel: "SYSTEM:PLATFORM_REVENUE",
                    summary: {
                        walletId: "w_rev",
                        ownerType: "system",
                        ownerRole: "platform_revenue",
                        ownerKey: "SYSTEM:PLATFORM_REVENUE",
                        currency: "INR",
                        isWithdrawable: false,
                        availableBalancePaise: 99900,
                        availableBalanceInr: 999,
                        pendingBalancePaise: 0,
                        pendingBalanceInr: 0,
                        reservedBalancePaise: 0,
                        reservedBalanceInr: 0,
                        totalEarningsPaise: 99900,
                        totalEarningsInr: 999,
                        totalWithdrawnPaise: 0,
                        totalWithdrawnInr: 0,
                        updatedAt: "2026-12-10T10:00:00Z",
                    },
                    transactions: [
                        {
                            id: "tx_sub_1",
                            type: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
                            direction: "credit",
                            balanceBucket: "available",
                            amountPaise: 99900,
                            amountInr: 999,
                            currency: "INR",
                            previousBalancePaise: 0,
                            previousBalanceInr: 0,
                            newBalancePaise: 99900,
                            newBalanceInr: 999,
                            status: "posted",
                            referenceType: "admin_subscription_payment",
                            referenceId: "payrec_1",
                            description: "Admin subscription revenue (Monthly Plan)",
                            createdAt: "2026-12-10T10:00:00Z",
                        },
                    ],
                    totalRecords: 1,
                    currentPage: 1,
                    pageSize: 10,
                    totalPages: 1,
                    filters: {},
                    transactionTypeOptions: [
                        {
                            value: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
                            label: "Admin Subscription Revenue",
                        },
                    ],
                    loading: false,
                    transactionsLoading: false,
                    error: null,
                    emptyMessage: "Empty",
                    onRefresh: () => undefined,
                    onFilterChange: () => undefined,
                    onResetFilters: () => undefined,
                    onPageChange: () => undefined,
                    onPageSizeChange: () => undefined,
                })
            )
        )
    );
    assert.match(html, /Admin Subscription Revenue/);
    assert.match(html, /SYSTEM:PLATFORM_REVENUE/);

    const pageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(SuperAdminRevenuePage)
            )
        )
    );
    assert.match(pageHtml, /Admin Subscription Revenue/);
});

test("SSR components render cleanly and reuse RoleSwitchButton, global CSS tokens, and fail-closed AdminLayout guard", () => {
    useAuthStore.getState().setUser({
        userId: "u_1",
        fullName: "Admin Candidate",
        email: "candidate@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "admin",
    });

    const sectionHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(AdminSubscriptionSection)
            )
        )
    );
    assert.match(sectionHtml, /Loading Admin subscription status/);

    const pageHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(UserAdminApplicationPage)
            )
        )
    );
    assert.ok(pageHtml.length > 0);

    const adminLayoutHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(AdminLayout)
            )
        )
    );
    assert.match(adminLayoutHtml, /Admin Portal Access Unavailable/);

    const adminHeaderHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(
                ToastProvider,
                null,
                React.createElement(AdminHeader, { onMenuClick: () => undefined })
            )
        )
    );
    assert.match(adminHeaderHtml, /Administrator/);

    const adminHeaderSource = fs.readFileSync(
        path.join(frontendRoot, "src/components/admin/layout/AdminHeader.tsx"),
        "utf8"
    );
    assert.ok(adminHeaderSource.includes('<RoleSwitchButton targetRole="user" label="User Portal" />'));

    // Verify source structure invariants: no disabled Phase 3 checkout placeholder remains,
    // AdminSubscriptionSection reuses RoleSwitchButton + loadRazorpayScript and semantic CSS tokens
    const userPageSource = fs.readFileSync(
        path.join(frontendRoot, "src/pages/user/UserAdminApplicationPage.tsx"),
        "utf8"
    );
    assert.equal(
        userPageSource.includes("Unavailable Until Checkout Integration"),
        false
    );
    assert.ok(userPageSource.includes("<AdminSubscriptionSection"));

    const sectionSource = fs.readFileSync(
        path.join(
            frontendRoot,
            "src/components/user/adminSubscription/AdminSubscriptionSection.tsx"
        ),
        "utf8"
    );
    assert.ok(sectionSource.includes("loadRazorpayScript"));
    assert.ok(sectionSource.includes("getRazorpayConstructor"));
    assert.ok(sectionSource.includes("Check Payment Status"));
    assert.ok(sectionSource.includes('<RoleSwitchButton'));
    assert.ok(sectionSource.includes("Switch to Admin"));
    assert.ok(sectionSource.includes("border-border"));
    assert.ok(sectionSource.includes("bg-card"));

    const adminLayoutSource = fs.readFileSync(
        path.join(frontendRoot, "src/layouts/AdminLayout.tsx"),
        "utf8"
    );
    assert.ok(adminLayoutSource.includes("Admin Portal Access Unavailable"));
    assert.ok(adminLayoutSource.includes("Switch to User Portal"));
});

test("adminSubscriptionService calls renewal-order and check-payment-status endpoints with X-CSRF-Token", async () => {
    const requests: Array<{
        method: string;
        url: string;
        csrfHeader: string | undefined;
        data: unknown;
    }> = [];

    const originalAdapter = apiClient.defaults.adapter;
    csrfService.clearCsrfToken();

    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        const method = (config.method ?? "GET").toUpperCase();
        const url = config.url ?? "";
        const headers = config.headers as Record<string, string | undefined>;

        if (url.endsWith("/auth/csrf-token")) {
            return {
                data: { success: true, csrfToken: "csrf_renew_token_456" },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        requests.push({
            method,
            url,
            csrfHeader: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
            data: config.data ? JSON.parse(String(config.data)) : undefined,
        });

        if (url === "/admin-subscriptions/renewal-order") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        paymentId: "payrec_renew_1",
                        orderId: "payrec_renew_1",
                        razorpayOrderId: "order_rzp_renew_1",
                        amount: 999900,
                        amountInPaise: 999900,
                        currency: "INR",
                        keyId: "rzp_test_key",
                        planId: "plan_yearly",
                        planCode: "yearly",
                        planName: "Yearly Plan",
                        durationDays: 365,
                        purchaseType: "renewal",
                        checkoutExpiresAt: "2026-12-20T10:15:00.000Z",
                        reusedExistingOrder: false,
                    },
                },
                status: 201,
                statusText: "Created",
                headers: {},
                config,
            };
        }

        if (url === "/admin-subscriptions/check-payment-status") {
            return {
                data: {
                    success: true,
                    message: "ok",
                    data: {
                        outcome: "settled",
                        message: "Admin subscription renewal payment verified and extended.",
                        payment: {
                            id: "payrec_renew_1",
                            planId: "plan_yearly",
                            planCode: "yearly",
                            planName: "Yearly Plan",
                            durationDays: 365,
                            purchaseType: "renewal",
                            amountInPaise: 999900,
                            currency: "INR",
                            razorpayOrderId: "order_rzp_renew_1",
                            razorpayPaymentId: "pay_rzp_renew_1",
                            status: "captured",
                            checkoutExpiresAt: "2026-12-20T10:15:00.000Z",
                        },
                    },
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        throw new Error(`Unexpected request URL: ${url}`);
    }) as AxiosAdapter;

    try {
        const renewOrder = await adminSubscriptionService.createRenewalOrder({
            planId: "plan_yearly",
        });
        assert.equal(renewOrder.razorpayOrderId, "order_rzp_renew_1");
        assert.equal(renewOrder.purchaseType, "renewal");

        const recovered = await adminSubscriptionService.checkPaymentStatus({
            paymentId: "payrec_renew_1",
        });
        assert.equal(recovered.outcome, "settled");
        assert.equal(recovered.payment?.status, "captured");

        assert.deepEqual(
            requests.map((r) => ({ method: r.method, url: r.url })),
            [
                { method: "POST", url: "/admin-subscriptions/renewal-order" },
                { method: "POST", url: "/admin-subscriptions/check-payment-status" },
            ]
        );
        assert.equal(requests[0]?.csrfHeader, "csrf_renew_token_456");
        assert.deepEqual(requests[0]?.data, { planId: "plan_yearly" });
        assert.equal(requests[1]?.csrfHeader, "csrf_renew_token_456");
        assert.deepEqual(requests[1]?.data, { paymentId: "payrec_renew_1" });
    } finally {
        apiClient.defaults.adapter = originalAdapter;
        csrfService.clearCsrfToken();
    }
});

test("AdminSubscriptionPage, AdminSidebar, User Sidebar, AdminRoutes, and renewal/recovery UI copy wire cleanly without unsafe casts", async () => {
    const [subPageMod, adminSidebarMod, userSidebarMod] = await Promise.all([
        vite.ssrLoadModule("/src/pages/admin/AdminSubscriptionPage.tsx"),
        vite.ssrLoadModule("/src/components/admin/layout/AdminSidebar.tsx"),
        vite.ssrLoadModule("/src/components/layout/user/Sidebar.tsx"),
    ]);

    assert.equal(typeof subPageMod.AdminSubscriptionPage, "function");
    assert.equal(typeof adminSidebarMod.AdminSidebar, "function");
    assert.equal(typeof userSidebarMod.Sidebar, "function");

    const LoadedAdminSubscriptionPage: typeof import("../src/pages/admin/AdminSubscriptionPage.js")["AdminSubscriptionPage"] =
        subPageMod.AdminSubscriptionPage;
    const LoadedAdminSidebar: typeof import("../src/components/admin/layout/AdminSidebar.js")["AdminSidebar"] =
        adminSidebarMod.AdminSidebar;
    const LoadedUserSidebar: typeof import("../src/components/layout/user/Sidebar.js")["Sidebar"] =
        userSidebarMod.Sidebar;

    useAuthStore.getState().setUser({
        userId: "u_admin_renew",
        fullName: "Admin Renewal User",
        email: "admin-renew@roadassist.test",
        roles: ["user", "admin"],
        activeRole: "admin",
    });

    const subPageMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/admin/subscription"] },
            React.createElement(
                ToastProvider,
                null,
                React.createElement(LoadedAdminSubscriptionPage)
            )
        )
    );
    assert.match(subPageMarkup, /Admin Subscription/);

    const adminSidebarMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/admin/subscription"] },
            React.createElement(LoadedAdminSidebar, {
                isOpen: true,
                onClose: () => undefined,
            })
        )
    );
    assert.match(adminSidebarMarkup, /Subscription/);
    assert.match(adminSidebarMarkup, /\/admin\/subscription/);

    const userSidebarMarkup = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            { initialEntries: ["/user/admin-application"] },
            React.createElement(LoadedUserSidebar)
        )
    );
    assert.match(userSidebarMarkup, /Admin Access &amp; Subscription/);
    assert.match(userSidebarMarkup, /\/user\/admin-application/);

    const adminRoutesSource = fs.readFileSync(
        path.join(frontendRoot, "src/routes/AdminRoutes.tsx"),
        "utf8"
    );
    assert.ok(adminRoutesSource.includes('allowedRoles={["admin"]}'));
    assert.ok(adminRoutesSource.includes('path: "subscription"'));
    assert.ok(adminRoutesSource.includes("<AdminSubscriptionPage />"));

    const subscriptionSectionSource = fs.readFileSync(
        path.join(frontendRoot, "src/components/user/adminSubscription/AdminSubscriptionSection.tsx"),
        "utf8"
    );
    assert.ok(subscriptionSectionSource.includes("Renew Expired Admin Subscription"));
    assert.ok(subscriptionSectionSource.includes("Renew Subscription Early"));
    assert.ok(subscriptionSectionSource.includes("Confirm Subscription Renewal?"));
    assert.ok(subscriptionSectionSource.includes("Estimated Renewed Expiry"));
    assert.ok(subscriptionSectionSource.includes("Check Payment Status"));
    assert.ok(subscriptionSectionSource.includes("Legacy Admin Access (Grandfathered)"));

    const userAppSource = fs.readFileSync(
        path.join(frontendRoot, "src/pages/user/UserAdminApplicationPage.tsx"),
        "utf8"
    );
    assert.ok(userAppSource.includes("Account Not Currently Eligible to Apply"));
    assert.ok(userAppSource.includes("!hasAdminRole"));

    const adminLayoutSource = fs.readFileSync(
        path.join(frontendRoot, "src/layouts/AdminLayout.tsx"),
        "utf8"
    );
    assert.ok(adminLayoutSource.includes("User Portal"));
});
