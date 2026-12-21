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
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: {
    defaults: {
        adapter?: AxiosAdapter;
    };
};
let authService: typeof import("../src/services/authService.js");
let RegisterPage: React.FC;
let ToastProvider: typeof import("../src/components/ui/toast/ToastProvider.js")["ToastProvider"];
let publicRoutes: typeof import("../src/routes/PublicRoutes.js")["publicRoutes"];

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
        authServiceMod,
        registerMod,
        toastMod,
        publicRoutesMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/services/apiClient.ts"),
        vite.ssrLoadModule("/src/services/authService.ts"),
        vite.ssrLoadModule("/src/pages/auth/Register.tsx"),
        vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
        vite.ssrLoadModule("/src/routes/PublicRoutes.tsx"),
    ]);

    apiClient = apiClientMod.default;
    authService = authServiceMod as typeof import("../src/services/authService.js");
    RegisterPage = registerMod.default as React.FC;
    ToastProvider = toastMod.ToastProvider;
    publicRoutes = publicRoutesMod.publicRoutes;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("Register page renders clean User registration form without User/Admin role selector", () => {
    const html = renderToStaticMarkup(
        React.createElement(GoogleOAuthProvider, {
            clientId: "test-google-client-id",
            children: React.createElement(
                MemoryRouter,
                { initialEntries: ["/register"] },
                React.createElement(
                    ToastProvider,
                    null,
                    React.createElement(RegisterPage)
                )
            ),
        })
    );

    assert.match(html, /Create Your User Account/);
    assert.match(html, /Full Name/);
    assert.match(html, /Email Address/);
    assert.match(html, /Mobile Number/);
    assert.match(html, /Confirm Password/);
    assert.match(html, /Terms &amp; Conditions/);
    assert.match(html, /Register/);
    assert.match(html, /Login/);

    assert.doesNotMatch(html, /Register as/);
    assert.doesNotMatch(html, /Manage and operate the platform/);
    assert.doesNotMatch(html, /Personal roadside assistance/);

    const registerSrc = fs.readFileSync(
        path.join(frontendRoot, "src/pages/auth/Register.tsx"),
        "utf8"
    );
    assert.doesNotMatch(registerSrc, /setRole/);
    assert.doesNotMatch(registerSrc, /"admin"\s*\)/);
    assert.match(registerSrc, /const requestData: RegisterRequest/);
    assert.match(registerSrc, /handleGoogleRegister/);
    assert.match(registerSrc, /navigate\("\/verify-otp"/);
    assert.match(registerSrc, /disabled=\{isSubmitting\}/);
});

test("authService.register sends no role property and preserves OTP, Google login, login, and public route definitions", async () => {
    const capturedCalls: Array<{
        method?: string;
        url?: string;
        body?: Record<string, unknown>;
    }> = [];

    const origAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
        if (config.url?.includes("/auth/csrf-token")) {
            return {
                data: {
                    success: true,
                    csrfToken: "mock-register-csrf-token",
                    expiresInSeconds: 3600,
                    scope: "preauth",
                },
                status: 200,
                statusText: "OK",
                headers: {},
                config,
            };
        }

        const parsedBody =
            typeof config.data === "string"
                ? (JSON.parse(config.data) as Record<string, unknown>)
                : (config.data as Record<string, unknown> | undefined);

        capturedCalls.push({
            method: config.method,
            url: config.url,
            ...(parsedBody ? { body: parsedBody } : {}),
        });

        return {
            data: { success: true, message: "ok", data: {} },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        };
    }) as AxiosAdapter;

    try {
        await authService.register({
            fullName: "Jane Doe",
            email: "jane@example.com",
            phoneNumber: "9876543210",
            password: "Password@123",
        });

        assert.equal(capturedCalls[0]?.method?.toUpperCase(), "POST");
        assert.equal(capturedCalls[0]?.url, "/auth/register");
        assert.equal("role" in (capturedCalls[0]?.body ?? {}), false);
        assert.deepEqual(capturedCalls[0]?.body, {
            fullName: "Jane Doe",
            email: "jane@example.com",
            phoneNumber: "9876543210",
            password: "Password@123",
        });

        await authService.verifyOtp({
            email: "jane@example.com",
            otp: "123456",
            purpose: "EMAIL_VERIFICATION",
        });
        assert.equal(capturedCalls[1]?.url, "/auth/verifyotp");

        await authService.googleLogin("google-id-token");
        assert.equal(capturedCalls[2]?.url, "/auth/google");
        assert.deepEqual(capturedCalls[2]?.body, { idToken: "google-id-token" });

        await authService.login({
            email: "jane@example.com",
            password: "Password@123",
        });
        assert.equal(capturedCalls[3]?.url, "/auth/login");

        const hasPublicRoot = publicRoutes.some((r) => r.path === "/");
        assert.equal(hasPublicRoot, true);

        const guestRouteGroup = publicRoutes.find((r) => Array.isArray(r.children));
        const childPaths = guestRouteGroup?.children?.map((r) => r.path) ?? [];
        assert.deepEqual(childPaths, [
            "/login",
            "/register",
            "/verify-otp",
            "/forget-password",
            "/verify-reset-otp",
            "/reset-password",
        ]);
    } finally {
        apiClient.defaults.adapter = origAdapter;
    }
});

