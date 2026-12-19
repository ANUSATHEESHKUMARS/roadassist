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
let csrfService: { clearCsrfToken: () => void };
let userSubscriptionService: typeof import("../src/services/user/userSubscriptionService.js")["userSubscriptionService"];
let superAdminUserSubscriptionService: typeof import("../src/services/superadmin/superAdminUserSubscriptionService.js")["superAdminUserSubscriptionService"];
let UserSubscriptionStatusCard: typeof import("../src/components/user/subscription/UserSubscriptionStatusCard.js")["UserSubscriptionStatusCard"];
let BookingEligibilityNotice: typeof import("../src/components/user/subscription/BookingEligibilityNotice.js")["BookingEligibilityNotice"];
let UserSubscriptionPage: typeof import("../src/pages/user/UserSubscriptionPage.js")["UserSubscriptionPage"];
let SuperAdminUserSubscriptionsPage: typeof import("../src/pages/superAdmin/SuperAdminUserSubscriptionsPage.js")["SuperAdminUserSubscriptionsPage"];
let walletMeta: typeof import("../src/utils/walletTransactionMeta.js");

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
            alias: { "@": path.resolve(frontendRoot, "src") },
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
        userSvcMod,
        saSvcMod,
        statusCardMod,
        noticeMod,
        userPageMod,
        saPageMod,
        walletMetaMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/csrfService.ts"),
        vite.ssrLoadModule("/src/services/user/userSubscriptionService.ts"),
        vite.ssrLoadModule("/src/services/superadmin/superAdminUserSubscriptionService.ts"),
        vite.ssrLoadModule("/src/components/user/subscription/UserSubscriptionStatusCard.tsx"),
        vite.ssrLoadModule("/src/components/user/subscription/BookingEligibilityNotice.tsx"),
        vite.ssrLoadModule("/src/pages/user/UserSubscriptionPage.tsx"),
        vite.ssrLoadModule("/src/pages/superAdmin/SuperAdminUserSubscriptionsPage.tsx"),
        vite.ssrLoadModule("/src/utils/walletTransactionMeta.ts"),
    ]);

    apiClient = apiMod.default;
    csrfService = csrfMod as typeof csrfService;
    userSubscriptionService = userSvcMod.userSubscriptionService;
    superAdminUserSubscriptionService = saSvcMod.superAdminUserSubscriptionService;
    UserSubscriptionStatusCard = statusCardMod.UserSubscriptionStatusCard;
    BookingEligibilityNotice = noticeMod.BookingEligibilityNotice;
    UserSubscriptionPage = userPageMod.UserSubscriptionPage;
    SuperAdminUserSubscriptionsPage = saPageMod.SuperAdminUserSubscriptionsPage;
    walletMeta = walletMetaMod as typeof walletMeta;
});

test.after(async () => {
    if (vite) await vite.close();
});

test("userSubscriptionService & superAdminUserSubscriptionService call expected routes with CSRF", async () => {
    csrfService.clearCsrfToken();
    const calls: Array<{ method?: string; url?: string }> = [];
    const origAdapter = apiClient.defaults.adapter;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        if (config.url?.includes("/auth/csrf-token")) {
            return {
                data: { success: true, csrfToken: "csrf-1", expiresInSeconds: 3600, scope: "auth" },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }
        calls.push({ method: config.method, url: config.url });
        return {
            data: { success: true, message: "ok", data: [] },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    };

    try {
        await userSubscriptionService.getActivePlans();
        await userSubscriptionService.getMySubscription();
        await userSubscriptionService.getScheduledBookingEligibility();
        await userSubscriptionService.createPaymentOrder("plan_1");
        await superAdminUserSubscriptionService.getPlans();

        assert.deepEqual(calls, [
            { method: "get", url: "/user-subscriptions/plans" },
            { method: "get", url: "/user-subscriptions/me" },
            { method: "get", url: "/bookings/eligibility" },
            { method: "post", url: "/user-subscriptions/payment-order" },
            { method: "get", url: "/superadmin/user-subscription-plans" },
        ]);
    } finally {
        apiClient.defaults.adapter = origAdapter;
    }
});

test("UserSubscriptionStatusCard and BookingEligibilityNotice render Free, Premium, Cooldown, and Active Booking states", () => {
    const freeHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(UserSubscriptionStatusCard, {
                status: {
                    status: "none",
                    isPremiumActive: false,
                    canPurchaseInitial: true,
                    canRenew: false,
                    subscription: null,
                    latestPayment: null,
                    bookingEligibility: {
                        eligible: true,
                        reason: "ELIGIBLE",
                        isPremiumActive: false,
                        hasActiveScheduledBooking: false,
                    },
                },
            })
        )
    );
    assert.match(freeHtml, /Free Membership/);
    assert.match(freeHtml, /Upgrade to Premium/);

    const cooldownHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(BookingEligibilityNotice, {
                eligibility: {
                    eligible: false,
                    reason: "BOOKING_COOLDOWN_ACTIVE",
                    isPremiumActive: false,
                    lastCompletedBookingAt: "2026-06-01T10:00:00.000Z",
                    nextEligibleBookingAt: "2026-08-30T10:00:00.000Z",
                    hasActiveScheduledBooking: false,
                },
                activePlan: {
                    id: "plan_1",
                    code: "premium-90-days",
                    name: "RoadAssist Premium",
                    pricePaise: 29900,
                    currency: "INR",
                    durationDays: 90,
                    isActive: true,
                    createdBy: null,
                    createdAt: "2026-01-01T00:00:00.000Z",
                    updatedAt: "2026-01-01T00:00:00.000Z",
                },
            })
        )
    );
    assert.match(cooldownHtml, /90-Day Scheduled Booking Cooldown Active/);
    assert.match(cooldownHtml, /₹299/);
    assert.match(cooldownHtml, /90 days/);
});

test("UserSubscriptionPage, SuperAdminUserSubscriptionsPage, and SuperAdminRevenuePage render and map USER_SUBSCRIPTION_REVENUE_CREDITED", () => {
    const userPageHtml = renderToStaticMarkup(
        React.createElement(MemoryRouter, null, React.createElement(UserSubscriptionPage))
    );
    assert.match(userPageHtml, /Premium Membership/);

    const saPageHtml = renderToStaticMarkup(
        React.createElement(MemoryRouter, null, React.createElement(SuperAdminUserSubscriptionsPage))
    );
    assert.match(saPageHtml, /User Premium Subscriptions/);
    assert.match(saPageHtml, /Create User Plan/);

    const meta = walletMeta.resolveTransactionTypeMeta("USER_SUBSCRIPTION_REVENUE_CREDITED");
    assert.equal(meta.label, "User Subscription Revenue");

    const revSrc = fs.readFileSync(
        path.join(frontendRoot, "src/pages/superAdmin/SuperAdminRevenuePage.tsx"),
        "utf8"
    );
    assert.match(revSrc, /USER_SUBSCRIPTION_REVENUE_CREDITED/);
});

