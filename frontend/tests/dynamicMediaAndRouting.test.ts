import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { createServer, type ViteDevServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let useAuthStore: typeof import("../src/store/authStore.js")["useAuthStore"];
let AppRoutes: typeof import("../src/routes/AppRoutes.js")["AppRoutes"];
let publicRoutes: typeof import("../src/routes/PublicRoutes.js")["publicRoutes"];
let DynamicMedia: typeof import("../src/components/landing/DynamicMedia.js")["DynamicMedia"];
let AuthPromotionalBackground: typeof import("../src/components/auth/AuthPromotionalBackground.js")["AuthPromotionalBackground"];
let HeroSection: typeof import("../src/components/landing/HeroSection.js")["HeroSection"];
let ServicesSection: typeof import("../src/components/landing/ServicesSection.js")["ServicesSection"];
let EmergencySection: typeof import("../src/components/landing/EmergencySection.js")["EmergencySection"];
let FinalCTASection: typeof import("../src/components/landing/FinalCtASection.js")["FinalCTASection"];
let LandingNavbar: typeof import("../src/components/landing/LandingNavbar.js")["LandingNavbar"];
let mockLandingData: typeof import("../src/data/landinData.js")["mockLandingData"];
let LoginPage: React.FC;
let RegisterPage: React.FC;
let ToastProvider: React.FC<{ children: React.ReactNode }>;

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
        removeEventListener: () => undefined,
        devicePixelRatio: 1,
        matchMedia: () => ({
            matches: false,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        }),
    };
    const createStubElement = () => ({
        style: {},
        setAttribute: () => undefined,
        getContext: () => null,
        appendChild: () => undefined,
        classList: { add: () => undefined, remove: () => undefined },
    });
    (globalThis as Record<string, unknown>).document = {
        documentElement: { style: {} },
        createElement: createStubElement,
        createElementNS: createStubElement,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        body: createStubElement(),
    };
    if (typeof globalThis.navigator === "undefined") {
        Object.defineProperty(globalThis, "navigator", {
            value: { userAgent: "node", platform: "linux", maxTouchPoints: 0 },
            configurable: true,
        });
    }

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: { "@": path.resolve(frontendRoot, "src") },
        },
        plugins: [
            {
                name: "ssr-zustand-live-snapshot",
                transform(code, id) {
                    if (id.includes("zustand/esm/react")) {
                        return code.replace(
                            "selector(api.getInitialState())",
                            "selector(api.getState())"
                        );
                    }
                    return null;
                },
            },
        ],
        ssr: {
            noExternal: ["zustand"],
        },
        server: { middlewareMode: true, watch: null, hmr: false, ws: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [
        authStoreMod,
        appRoutesMod,
        publicRoutesMod,
        dynMod,
        authBgMod,
        heroMod,
        servicesMod,
        emergencyMod,
        finalCtaMod,
        navMod,
        landingDataMod,
        loginMod,
        registerMod,
        toastMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/store/authStore.ts"),
        vite.ssrLoadModule("/src/routes/AppRoutes.tsx"),
        vite.ssrLoadModule("/src/routes/PublicRoutes.tsx"),
        vite.ssrLoadModule("/src/components/landing/DynamicMedia.tsx"),
        vite.ssrLoadModule("/src/components/auth/AuthPromotionalBackground.tsx"),
        vite.ssrLoadModule("/src/components/landing/HeroSection.tsx"),
        vite.ssrLoadModule("/src/components/landing/ServicesSection.tsx"),
        vite.ssrLoadModule("/src/components/landing/EmergencySection.tsx"),
        vite.ssrLoadModule("/src/components/landing/FinalCtASection.tsx"),
        vite.ssrLoadModule("/src/components/landing/LandingNavbar.tsx"),
        vite.ssrLoadModule("/src/data/landinData.ts"),
        vite.ssrLoadModule("/src/pages/auth/Login.tsx"),
        vite.ssrLoadModule("/src/pages/auth/Register.tsx"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
    ]);

    useAuthStore = authStoreMod.useAuthStore;
    const storeApi = useAuthStore as unknown as {
        getState: typeof useAuthStore.getState;
        getInitialState: typeof useAuthStore.getState;
    };
    storeApi.getInitialState = () => storeApi.getState();
    AppRoutes = appRoutesMod.AppRoutes;
    publicRoutes = publicRoutesMod.publicRoutes;
    DynamicMedia = dynMod.DynamicMedia;
    AuthPromotionalBackground = authBgMod.AuthPromotionalBackground;
    HeroSection = heroMod.HeroSection;
    ServicesSection = servicesMod.ServicesSection;
    EmergencySection = emergencyMod.EmergencySection;
    FinalCTASection = finalCtaMod.FinalCTASection;
    LandingNavbar = navMod.LandingNavbar;
    mockLandingData = landingDataMod.mockLandingData;
    LoginPage = loginMod.default as React.FC;
    RegisterPage = registerMod.default as React.FC;
    ToastProvider = toastMod.ToastProvider as typeof ToastProvider;
});

test.after(async () => {
    if (vite) await vite.close();
});

test("Public root route '/' renders LandingPage for guests AND all authenticated roles without dashboard redirect", () => {
    assert.equal(publicRoutes.some((r) => r.path === "/"), true);

    const renderAt = (initialEntry: string) =>
        renderToStaticMarkup(
            React.createElement(
                GoogleOAuthProvider,
                {
                    clientId: "test-client",
                    children: React.createElement(
                        ToastProvider,
                        null,
                        React.createElement(
                            MemoryRouter,
                            { initialEntries: [initialEntry] },
                            React.createElement(AppRoutes)
                        )
                    ),
                }
            )
        );

    // 1. Unauthenticated visitor sees LandingPage
    useAuthStore.getState().logout();
    const guestRootHtml = renderAt("/");
    assert.match(guestRootHtml, /When the road stops/);

    // 2. Authenticated user, admin, mechanic, superadmin at '/' render LandingPage (no redirect)
    for (const activeRole of ["user", "admin", "mechanic", "superadmin"] as const) {
        useAuthStore.getState().setUser({
            userId: "u_1",
            fullName: "Test User",
            email: "u@test.com",
            roles: [activeRole],
            activeRole,
            status: "active",
        });

        const authedRootHtml = renderAt("/");
        assert.match(authedRootHtml, /When the road stops/, `Role ${activeRole} must view LandingPage at /`);
        assert.match(authedRootHtml, /Go to Dashboard/);

        // Guest-only /login still redirects away for authenticated session (empty HTML from <Navigate />)
        const authedLoginHtml = renderAt("/login");
        assert.doesNotMatch(authedLoginHtml, /Welcome Back/);
    }

    // 3. Unauthenticated visitor opening protected route redirects away from dashboard
    useAuthStore.getState().logout();
    const guestProtectedHtml = renderAt("/user/dashboard");
    assert.doesNotMatch(guestProtectedHtml, /Unable to load your dashboard/);
});

test("LandingNavbar routes Go to Dashboard to the active role dashboard", () => {
    const cases: Array<{ activeRole: "user" | "admin" | "mechanic" | "superadmin"; expectedHref: string }> = [
        { activeRole: "user", expectedHref: "/user/dashboard" },
        { activeRole: "admin", expectedHref: "/admin/users" },
        { activeRole: "mechanic", expectedHref: "/mechanic/dashboard" },
        { activeRole: "superadmin", expectedHref: "/superadmin/admins" },
    ];

    for (const { activeRole, expectedHref } of cases) {
        useAuthStore.getState().setUser({
            userId: "u_1",
            fullName: "Test",
            email: "u@test.com",
            roles: [activeRole],
            activeRole,
            status: "active",
        });

        const html = renderToStaticMarkup(
            React.createElement(
                MemoryRouter,
                null,
                React.createElement(LandingNavbar, { data: mockLandingData.nav })
            )
        );
        assert.ok(html.includes(`href="${expectedHref}"`), `Expected dashboard link ${expectedHref} for ${activeRole}`);
    }

    useAuthStore.getState().logout();
});

test("AuthPromotionalBackground and DynamicMedia render both Admin-uploaded images and MP4/WebM videos cleanly", () => {
    const imageBgHtml = renderToStaticMarkup(
        React.createElement(AuthPromotionalBackground, {
            overlayVariant: "login",
            media: {
                id: "m1",
                page: "login",
                section: "login",
                slotKey: "login-hero-background",
                mediaType: "image",
                mimeType: "image/jpeg",
                url: "https://s3.example.com/landing/login/bg.jpg",
                urlExpiresAt: "2099-01-01T00:00:00.000Z",
                urlExpiresInSeconds: 3600,
                altText: "Night highway backdrop",
            },
        })
    );
    assert.match(imageBgHtml, /<img[^>]+src="https:\/\/s3\.example\.com\/landing\/login\/bg\.jpg"/);
    assert.match(imageBgHtml, /alt="Night highway backdrop"/);

    const videoBgHtml = renderToStaticMarkup(
        React.createElement(AuthPromotionalBackground, {
            overlayVariant: "login",
            media: {
                id: "m2",
                page: "login",
                section: "login",
                slotKey: "login-hero-background",
                mediaType: "video",
                mimeType: "video/mp4",
                url: "https://s3.example.com/landing/login/hero.mp4",
                urlExpiresAt: "2099-01-01T00:00:00.000Z",
                urlExpiresInSeconds: 3600,
                altText: "",
            },
        })
    );
    assert.match(videoBgHtml, /<video/);
    assert.match(videoBgHtml, /autoPlay=""/);
    assert.match(videoBgHtml, /loop=""/);
    assert.match(videoBgHtml, /playsInline=""/);
    assert.match(videoBgHtml, /<source src="https:\/\/s3\.example\.com\/landing\/login\/hero\.mp4" type="video\/mp4"\/>/);

    // Missing media renders neutral gradient fallback without broken images or /asset/ paths
    const emptyBgHtml = renderToStaticMarkup(
        React.createElement(AuthPromotionalBackground, { overlayVariant: "login" })
    );
    assert.doesNotMatch(emptyBgHtml, /<img/);
    assert.doesNotMatch(emptyBgHtml, /\/asset\//);
    assert.doesNotMatch(emptyBgHtml, /unsplash|mixkit/);

    // DynamicMedia missing src renders fallback cleanly
    const dynFallback = renderToStaticMarkup(
        React.createElement(DynamicMedia, {
            type: "video",
            src: undefined,
            fallback: React.createElement("div", { "data-fallback": "true" }),
        })
    );
    assert.match(dynFallback, /data-fallback="true"/);
});

test("Login, Register, HeroSection, ServicesSection, EmergencySection, and FinalCTASection use slot media with zero hardcoded stock URLs", () => {
    useAuthStore.getState().logout();

    const loginHtml = renderToStaticMarkup(
        React.createElement(
            GoogleOAuthProvider,
            {
                clientId: "test-client",
                children: React.createElement(
                    ToastProvider,
                    null,
                    React.createElement(MemoryRouter, { initialEntries: ["/login"] }, React.createElement(LoginPage))
                ),
            }
        )
    );
    assert.match(loginHtml, /Welcome Back/);
    assert.doesNotMatch(loginHtml, /\/asset\/loginpage\.jpg/);

    const registerHtml = renderToStaticMarkup(
        React.createElement(
            GoogleOAuthProvider,
            {
                clientId: "test-client",
                children: React.createElement(
                    ToastProvider,
                    null,
                    React.createElement(MemoryRouter, { initialEntries: ["/register"] }, React.createElement(RegisterPage))
                ),
            }
        )
    );
    assert.match(registerHtml, /Create Your User Account/);
    assert.doesNotMatch(registerHtml, /\/asset\/repair\.jpg/);

    const heroHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(HeroSection, {
                data: mockLandingData.hero,
                media: {
                    page: "landing",
                    section: "hero",
                    slotKey: "landing-hero-background",
                    mediaType: "video",
                    mimeType: "video/mp4",
                    url: "https://s3.example.com/landing/hero/clip.mp4",
                    urlExpiresAt: "2099-01-01T00:00:00.000Z",
                    urlExpiresInSeconds: 3600,
                    altText: "",
                },
                posterMedia: {
                    page: "landing",
                    section: "hero",
                    slotKey: "landing-hero-poster",
                    mediaType: "image",
                    mimeType: "image/webp",
                    url: "https://s3.example.com/landing/hero/poster.webp",
                    urlExpiresAt: "2099-01-01T00:00:00.000Z",
                    urlExpiresInSeconds: 3600,
                    altText: "",
                },
            })
        )
    );
    assert.match(heroHtml, /poster="https:\/\/s3\.example\.com\/landing\/hero\/poster\.webp"/);
    assert.match(heroHtml, /https:\/\/s3\.example\.com\/landing\/hero\/clip\.mp4/);

    // Independent service cards receive independent slot media
    const servicesHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(ServicesSection, {
                data: mockLandingData.services,
                getSlotMedia: (slotKey) =>
                    slotKey === "landing-service-ev-support"
                        ? {
                              page: "landing",
                              section: "services",
                              slotKey,
                              mediaType: "image",
                              mimeType: "image/png",
                              url: "https://s3.example.com/landing/services/ev.png",
                              urlExpiresAt: "2099-01-01T00:00:00.000Z",
                              urlExpiresInSeconds: 3600,
                              altText: "EV Diagnostics",
                          }
                        : undefined,
                onMediaError: () => undefined,
            })
        )
    );
    assert.match(servicesHtml, /https:\/\/s3\.example\.com\/landing\/services\/ev\.png/);

    const emergencyHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(EmergencySection, { data: mockLandingData.emergency })
        )
    );
    assert.match(emergencyHtml, /Request Emergency Assist/);
    assert.doesNotMatch(emergencyHtml, /unsplash|mixkit/);

    const ctaHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(FinalCTASection, { data: mockLandingData.finalCta })
        )
    );
    assert.match(ctaHtml, /Ready when you need/);
    assert.doesNotMatch(ctaHtml, /unsplash|mixkit/);

    const landinDataSrc = fs.readFileSync(
        path.join(frontendRoot, "src/data/landinData.ts"),
        "utf8"
    );
    assert.doesNotMatch(landinDataSrc, /unsplash|mixkit|\/asset\//i);
});
