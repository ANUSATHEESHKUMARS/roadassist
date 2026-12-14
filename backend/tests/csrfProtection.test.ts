import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import multer from "multer";
import jwt from "jsonwebtoken";
import {
    parseStrictOrigin,
    extractOriginFromReferer,
    resolveCorsAllowedOrigins,
    resolveCsrfTokenTtlSeconds,
    resolveCsrfConfig,
} from "../src/application/constants/securityConfig.ts";
import {
    ACCESS_TOKEN_COOKIE_NAME,
    REFRESH_TOKEN_COOKIE_NAME,
    getPreAuthCsrfCookieName,
    resolvePositiveCookieLifetimeMs,
    buildAuthCookieOptions,
    buildClearAuthCookieOptions,
} from "../src/application/constants/cookieConfig.ts";
import { HmacCsrfTokenService } from "../src/infrastructure/services/HmacCsrfTokenService.ts";
import { CsrfSessionContextResolver } from "../src/infrastructure/services/CsrfSessionContextResolver.ts";
import { originValidationMiddleware } from "../src/presentation/middlewares/originValidationMiddleware.ts";
import { csrfProtectionMiddleware } from "../src/presentation/middlewares/csrfProtectionMiddleware.ts";
import { CsrfController } from "../src/presentation/controllers/CsrfController.ts";
import { createSocketAllowRequest } from "../src/presentation/middlewares/socketOriginValidation.ts";
import { CookieService } from "../src/infrastructure/services/CookieService.js";
import { RefreshTokenUseCase } from "../src/application/useCase/RefreshTokenUseCase.js";
import { errorHandlingMiddleware } from "../src/presentation/middlewares/ErrorHandlingMiddleware.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { TokenPayload } from "../src/application/types/TokenPayload.js";
import type { RefreshTokenPayload } from "../src/application/types/RefreshTokenPayload.js";

const TEST_CSRF_SECRET = "0123456789abcdef0123456789abcdef_test_csrf_key";
const TEST_ACCESS_SECRET = "access_secret_key_for_unit_tests_1234567890";
const TEST_REFRESH_SECRET = "refresh_secret_key_for_unit_tests_1234567890";
const TEST_RAZORPAY_WEBHOOK_SECRET = "razorpay_webhook_secret_test_only";

function createTestTokenService(): ITokenService {
    return {
        generateAccessToken(payload: TokenPayload): string {
            return jwt.sign(payload, TEST_ACCESS_SECRET, {
                algorithm: "HS256",
                expiresIn: "15m",
            });
        },
        generateRefreshToken(payload: RefreshTokenPayload): string {
            return jwt.sign(payload, TEST_REFRESH_SECRET, {
                algorithm: "HS256",
                expiresIn: "7d",
            });
        },
        verifyAccessToken(token: string): TokenPayload {
            return jwt.verify(token, TEST_ACCESS_SECRET, {
                algorithms: ["HS256"],
            }) as TokenPayload;
        },
        verifyRefreshToken(token: string): RefreshTokenPayload {
            return jwt.verify(token, TEST_REFRESH_SECRET, {
                algorithms: ["HS256"],
            }) as RefreshTokenPayload;
        },
    };
}

class CookieJar {
    private readonly cookies = new Map<string, string>();

    applySetCookieHeaders(setCookieHeaders: string[] | undefined): void {
        if (!setCookieHeaders) {
            return;
        }
        for (const raw of setCookieHeaders) {
            const firstPair = raw.split(";")[0];
            if (!firstPair) continue;
            const eqIdx = firstPair.indexOf("=");
            if (eqIdx <= 0) continue;
            const name = firstPair.slice(0, eqIdx).trim();
            const value = decodeURIComponent(firstPair.slice(eqIdx + 1).trim());
            if (!value || /Max-Age=0\b/i.test(raw)) {
                this.cookies.delete(name);
            } else {
                this.cookies.set(name, value);
            }
        }
    }

    set(name: string, value: string): void {
        this.cookies.set(name, value);
    }

    get(name: string): string | undefined {
        return this.cookies.get(name);
    }

    toHeader(): string {
        return Array.from(this.cookies.entries())
            .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
            .join("; ");
    }
}

async function sendHttpRequest(
    baseUrl: string,
    path: string,
    options: {
        method?: string;
        headers?: Record<string, string>;
        body?: string | Buffer;
        jar?: CookieJar;
    } = {}
): Promise<{
    status: number;
    headers: http.IncomingHttpHeaders;
    setCookies: string[];
    json: Record<string, unknown>;
    rawBody: string;
}> {
    const targetUrl = new URL(path, baseUrl);
    const method = options.method ?? "GET";
    const headers: Record<string, string> = { ...(options.headers ?? {}) };

    if (options.jar) {
        const cookieStr = options.jar.toHeader();
        if (cookieStr) {
            headers["Cookie"] = cookieStr;
        }
    }

    const bodyBuf =
        typeof options.body === "string"
            ? Buffer.from(options.body, "utf8")
            : options.body;

    if (bodyBuf && !headers["Content-Length"]) {
        headers["Content-Length"] = String(bodyBuf.byteLength);
    }

    return new Promise((resolve, reject) => {
        const req = http.request(
            targetUrl,
            { method, headers },
            (res) => {
                const chunks: Buffer[] = [];
                res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
                res.on("end", () => {
                    const rawBody = Buffer.concat(chunks).toString("utf8");
                    const setCookies = Array.isArray(res.headers["set-cookie"])
                        ? res.headers["set-cookie"]
                        : res.headers["set-cookie"]
                          ? [res.headers["set-cookie"]]
                          : [];
                    if (options.jar) {
                        options.jar.applySetCookieHeaders(setCookies);
                    }
                    let json: Record<string, unknown>;
                    try {
                        json = JSON.parse(rawBody) as Record<string, unknown>;
                    } catch {
                        json = {};
                    }
                    resolve({
                        status: res.statusCode ?? 0,
                        headers: res.headers,
                        setCookies,
                        json,
                        rawBody,
                    });
                });
            }
        );

        req.on("error", reject);
        if (bodyBuf) {
            req.write(bodyBuf);
        }
        req.end();
    });
}

test("securityConfig parses strict origins, referers, and enforces production fail-closed checks", () => {
    assert.equal(parseStrictOrigin("http://localhost:5173"), "http://localhost:5173");
    assert.equal(parseStrictOrigin("https://app.roadassist.com"), "https://app.roadassist.com");
    assert.equal(parseStrictOrigin("null"), null);
    assert.equal(parseStrictOrigin("http://localhost:5173/"), null);
    assert.equal(parseStrictOrigin("https://*.roadassist.com"), null);
    assert.equal(parseStrictOrigin("https://user:pass@app.roadassist.com"), null);
    assert.equal(parseStrictOrigin("https://app.roadassist.com/path?x=1"), null);

    assert.equal(
        extractOriginFromReferer("https://app.roadassist.com/admin/plans?tab=1"),
        "https://app.roadassist.com"
    );
    assert.equal(extractOriginFromReferer("javascript:alert(1)"), null);

    const devOrigins = resolveCorsAllowedOrigins(undefined, "development");
    assert.equal(devOrigins.has("http://localhost:5173"), true);

    assert.throws(
        () => resolveCorsAllowedOrigins(undefined, "production"),
        /CORS_ALLOWED_ORIGINS/
    );
    assert.throws(
        () => resolveCorsAllowedOrigins("http://app.roadassist.com", "production"),
        /HTTPS/
    );

    const prodOrigins = resolveCorsAllowedOrigins(
        "https://app.roadassist.com, https://admin.roadassist.com",
        "production"
    );
    assert.equal(prodOrigins.has("https://app.roadassist.com"), true);
    assert.equal(prodOrigins.has("https://admin.roadassist.com"), true);
    assert.equal(prodOrigins.has("https://evil.roadassist.com"), false);
    assert.equal(prodOrigins.has("https://app.roadassist.com.evil.com"), false);

    assert.equal(resolveCsrfTokenTtlSeconds(undefined), 3600);
    assert.throws(() => resolveCsrfTokenTtlSeconds("10"), /between 60 and 86400/);

    assert.throws(
        () => resolveCsrfConfig({ csrfSecret: "", nodeEnv: "production" }),
        /CSRF_TOKEN_SECRET/
    );
    assert.throws(
        () => resolveCsrfConfig({ csrfSecret: "short", nodeEnv: "development" }),
        /at least 32/
    );
    assert.throws(
        () =>
            resolveCsrfConfig({
                csrfSecret: TEST_ACCESS_SECRET,
                accessTokenSecret: TEST_ACCESS_SECRET,
                nodeEnv: "production",
            }),
        /distinct/
    );

    const ephemeralDevConfig = resolveCsrfConfig({
        csrfSecret: undefined,
        nodeEnv: "development",
    });
    assert.equal(ephemeralDevConfig.usingEphemeralDevSecret, true);
    assert.equal(Buffer.isBuffer(ephemeralDevConfig.secret), true);
});

test("cookieConfig enforces production security attributes and positive lifetimes", () => {
    assert.equal(getPreAuthCsrfCookieName(false), "roadassist_csrf_preauth");
    assert.equal(getPreAuthCsrfCookieName(true), "__Host-roadassist_csrf_preauth");

    const prodOpts = buildAuthCookieOptions(900_000, true);
    assert.equal(prodOpts.httpOnly, true);
    assert.equal(prodOpts.secure, true);
    assert.equal(prodOpts.sameSite, "strict");
    assert.equal(prodOpts.path, "/");

    const clearOpts = buildClearAuthCookieOptions(false);
    assert.equal(clearOpts.httpOnly, true);
    assert.equal(clearOpts.sameSite, "strict");
    assert.equal(clearOpts.path, "/");

    assert.throws(
        () => resolvePositiveCookieLifetimeMs(undefined, 900_000, "ACCESS_TOKEN_MAX_AGE", true),
        /ACCESS_TOKEN_MAX_AGE/
    );
    assert.equal(
        resolvePositiveCookieLifetimeMs(undefined, 900_000, "ACCESS_TOKEN_MAX_AGE", false),
        900_000
    );
});

test("HmacCsrfTokenService issues, verifies, and rejects tampered, expired, and mismatched tokens", () => {
    let nowMs = 1_700_000_000_000;
    const service = new HmacCsrfTokenService(
        TEST_CSRF_SECRET,
        3600,
        () => new Date(nowMs)
    );

    const authIssued = service.issueToken({
        scope: "auth",
        userId: "user-1",
        sessionId: "sid-abc",
    });

    assert.equal(authIssued.scope, "auth");
    assert.equal(authIssued.expiresInSeconds, 3600);
    assert.equal(authIssued.token.startsWith("v1.auth."), true);

    assert.equal(
        service.verifyToken(authIssued.token, {
            scope: "auth",
            userId: "user-1",
            sessionId: "sid-abc",
        }).valid,
        true
    );

    // Different user fails
    const otherUserRes = service.verifyToken(authIssued.token, {
        scope: "auth",
        userId: "user-2",
        sessionId: "sid-abc",
    });
    assert.equal(otherUserRes.valid, false);
    if (!otherUserRes.valid) {
        assert.equal(otherUserRes.code, "CSRF_TOKEN_INVALID");
    }

    // Different session id (same user) fails
    const otherSidRes = service.verifyToken(authIssued.token, {
        scope: "auth",
        userId: "user-1",
        sessionId: "sid-xyz",
    });
    assert.equal(otherSidRes.valid, false);

    // Preauth scope mismatch fails cleanly
    const scopeMismatch = service.verifyToken(authIssued.token, {
        scope: "preauth",
        preAuthId: "preauth-1234567890abcdef",
    });
    assert.equal(scopeMismatch.valid, false);
    if (!scopeMismatch.valid) {
        assert.equal(scopeMismatch.code, "CSRF_SESSION_MISMATCH");
    }

    // Tampered token fails
    const parts = authIssued.token.split(".");
    const tamperedSig = `${parts[4]?.slice(0, -2)}AA`;
    const tampered = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3]}.${tamperedSig}`;
    const tamperedRes = service.verifyToken(tampered, {
        scope: "auth",
        userId: "user-1",
        sessionId: "sid-abc",
    });
    assert.equal(tamperedRes.valid, false);
    if (!tamperedRes.valid) {
        assert.equal(tamperedRes.code, "CSRF_TOKEN_INVALID");
    }

    // Oversized / empty tokens
    assert.equal(
        service.verifyToken("", { scope: "auth", userId: "user-1", sessionId: "sid-abc" }).valid,
        false
    );
    assert.equal(
        service.verifyToken("a".repeat(600), { scope: "auth", userId: "user-1", sessionId: "sid-abc" })
            .valid,
        false
    );

    // Expired token fails with CSRF_TOKEN_EXPIRED
    nowMs += 3601 * 1000;
    const expiredRes = service.verifyToken(authIssued.token, {
        scope: "auth",
        userId: "user-1",
        sessionId: "sid-abc",
    });
    assert.equal(expiredRes.valid, false);
    if (!expiredRes.valid) {
        assert.equal(expiredRes.code, "CSRF_TOKEN_EXPIRED");
    }
});

test("CsrfSessionContextResolver handles access+refresh consistency, expired access fallback, and legacy token rejection", () => {
    const tokenService = createTestTokenService();
    const resolver = new CsrfSessionContextResolver(tokenService, false);

    const access1 = tokenService.generateAccessToken({
        userId: "u1",
        email: "u1@test.com",
        roles: ["user"],
        activeRole: "user",
        sid: "sid-1",
    });
    const refresh1 = tokenService.generateRefreshToken({
        userId: "u1",
        sid: "sid-1",
    });

    const authCtx = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: access1,
        [REFRESH_TOKEN_COOKIE_NAME]: refresh1,
    });
    assert.equal(authCtx.kind, "auth");
    if (authCtx.kind === "auth") {
        assert.equal(authCtx.userId, "u1");
        assert.equal(authCtx.sessionId, "sid-1");
    }

    // Cross-user spliced refresh token rejected
    const refreshOtherUser = tokenService.generateRefreshToken({
        userId: "u2",
        sid: "sid-2",
    });
    const splicedCtx = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: access1,
        [REFRESH_TOKEN_COOKIE_NAME]: refreshOtherUser,
    });
    assert.equal(splicedCtx.kind, "invalid_auth");

    // Expired access token falls back to valid refresh token with sid
    const expiredAccess = jwt.sign(
        { userId: "u1", email: "u1@test.com", roles: ["user"], activeRole: "user", sid: "sid-1" },
        TEST_ACCESS_SECRET,
        { algorithm: "HS256", expiresIn: -10 }
    );
    const refreshFallback = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: expiredAccess,
        [REFRESH_TOKEN_COOKIE_NAME]: refresh1,
    });
    assert.equal(refreshFallback.kind, "auth");
    if (refreshFallback.kind === "auth") {
        assert.equal(refreshFallback.sessionId, "sid-1");
    }

    // Legacy token missing sid rejected cleanly
    const legacyAccess = jwt.sign(
        { userId: "u1", email: "u1@test.com", roles: ["user"], activeRole: "user" },
        TEST_ACCESS_SECRET,
        { algorithm: "HS256", expiresIn: "15m" }
    );
    const legacyCtx = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: legacyAccess,
    });
    assert.equal(legacyCtx.kind, "invalid_auth");

    // When both JWTs expired and preauth cookie exists, falls back to preauth cleanly
    const expiredRefresh = jwt.sign(
        { userId: "u1", sid: "sid-1" },
        TEST_REFRESH_SECRET,
        { algorithm: "HS256", expiresIn: -10 }
    );
    const staleRecoveryCtx = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: expiredAccess,
        [REFRESH_TOKEN_COOKIE_NAME]: expiredRefresh,
        roadassist_csrf_preauth: "preauth_id_1234567890abcdef",
    });
    assert.equal(staleRecoveryCtx.kind, "preauth");

    // Duplicate/conflicting security cookies in raw Cookie header rejected cleanly
    const duplicateCookieCtx = resolver.resolveFromCookies(
        { [ACCESS_TOKEN_COOKIE_NAME]: access1 },
        `${ACCESS_TOKEN_COOKIE_NAME}=${access1}; ${ACCESS_TOKEN_COOKIE_NAME}=forged`
    );
    assert.equal(duplicateCookieCtx.kind, "invalid_auth");
    if (duplicateCookieCtx.kind === "invalid_auth") {
        assert.equal(duplicateCookieCtx.reason, "conflicting_cookies");
    }

    // Forged/invalid-signature accessToken must NOT fall back to refreshToken
    const forgedAccessCtx = resolver.resolveFromCookies({
        [ACCESS_TOKEN_COOKIE_NAME]: "tampered.jwt.value",
        [REFRESH_TOKEN_COOKIE_NAME]: refresh1,
    });
    assert.equal(forgedAccessCtx.kind, "invalid_auth");
    if (forgedAccessCtx.kind === "invalid_auth") {
        assert.equal(forgedAccessCtx.reason, "token_conflict");
    }
});

test("RefreshTokenUseCase rejects legacy refresh tokens missing sid", async () => {
    const tokenService = createTestTokenService();
    const fakeUserRepo = {
        findById: async () => null,
    } as unknown as IUserRepository;
    const useCase = new RefreshTokenUseCase(fakeUserRepo, tokenService);

    const legacyRefresh = tokenService.generateRefreshToken({
        userId: "legacy-user-1",
    });

    await assert.rejects(
        () => useCase.execute(legacyRefresh),
        (err: Error & { code?: string; statusCode?: number }) =>
            err.statusCode === 401 && err.code === "SESSION_REAUTH_REQUIRED"
    );
});

test("Socket.IO allowRequest validates WebSocket Origin and same-origin HTTP polling safely", () => {
    const allowedOrigins = new Set(["http://localhost:5173", "https://app.roadassist.com"]);
    const allowRequest = createSocketAllowRequest(allowedOrigins);

    const check = (headers: Record<string, string>) =>
        new Promise<{ err: string | null | undefined; success: boolean }>((resolve) => {
            allowRequest({ headers } as http.IncomingMessage, (err, success) => {
                resolve({ err, success });
            });
        });

    return (async () => {
        assert.deepEqual(
            await check({ origin: "http://localhost:5173" }),
            { err: null, success: true }
        );
        assert.deepEqual(
            await check({ origin: "https://app.roadassist.com" }),
            { err: null, success: true }
        );
        // Same-origin HTTP long-polling (browsers omit Origin on GET polling)
        assert.deepEqual(
            await check({ "sec-fetch-site": "same-origin" }),
            { err: null, success: true }
        );
        assert.deepEqual(
            await check({ referer: "https://app.roadassist.com/user/dashboard" }),
            { err: null, success: true }
        );
        // WebSocket upgrade strictly requires trusted Origin
        assert.equal(
            (await check({ upgrade: "websocket", "sec-fetch-site": "same-origin" })).success,
            false
        );
        assert.equal((await check({ origin: "https://evil.com" })).success, false);
        assert.equal((await check({ origin: "null" })).success, false);
        assert.equal((await check({})).success, false);
        assert.equal(
            (await check({ origin: "http://localhost:5173", "sec-fetch-site": "cross-site" })).success,
            false
        );
        assert.equal(
            (await check({ "x-forwarded-host": "app.roadassist.com" })).success,
            false
        );
    })();
});

test("Real Express HTTP integration verifies end-to-end CSRF protection across preauth, all roles, Multer, refresh, and webhooks", async (t) => {
    const tokenService = createTestTokenService();
    const allowedOrigins = new Set(["http://localhost:5173"]);
    const cookieService = new CookieService();
    const csrfTokenService = new HmacCsrfTokenService(TEST_CSRF_SECRET, 3600);
    const sessionResolver = new CsrfSessionContextResolver(tokenService, false);
    const csrfController = new CsrfController(
        csrfTokenService,
        sessionResolver,
        cookieService,
        allowedOrigins,
        3600 * 1000,
        false
    );

    const counters = {
        loginCalls: 0,
        vehicleCreateCalls: 0,
        mechanicAvailabilityCalls: 0,
        adminApproveCalls: 0,
        superadminPlanCalls: 0,
        multerStorageCalls: 0,
        webhookCalls: 0,
        refreshCalls: 0,
    };

    const app = express();
    app.use(
        express.json({
            verify: (req, _res, buf) => {
                (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
            },
        })
    );
    app.use(cookieParser());
    app.use(
        cors({
            origin: (origin, callback) => {
                if (!origin) return callback(null, false);
                const parsed = parseStrictOrigin(origin);
                callback(null, Boolean(parsed && allowedOrigins.has(parsed)));
            },
            credentials: true,
        })
    );
    app.use(originValidationMiddleware(allowedOrigins));
    app.use(csrfProtectionMiddleware(csrfTokenService, sessionResolver));

    // Auth endpoints
    app.get("/api/auth/csrf-token", csrfController.issueToken);

    app.post("/api/auth/login", (req, res) => {
        counters.loginCalls += 1;
        const userId = String(req.body?.userId ?? "user-1");
        const activeRole = (req.body?.role as TokenPayload["activeRole"]) ?? "user";
        const sid = crypto.randomBytes(32).toString("base64url");

        const access = tokenService.generateAccessToken({
            userId,
            email: `${userId}@roadassist.test`,
            roles: [activeRole],
            activeRole,
            sid,
        });
        const refresh = tokenService.generateRefreshToken({
            userId,
            sid,
        });

        res.cookie(ACCESS_TOKEN_COOKIE_NAME, access, buildAuthCookieOptions(900_000, false));
        res.cookie(REFRESH_TOKEN_COOKIE_NAME, refresh, buildAuthCookieOptions(604_800_000, false));
        res.clearCookie(getPreAuthCsrfCookieName(false), buildClearAuthCookieOptions(false));
        res.status(200).json({ success: true, sid, userId });
    });

    app.post("/api/auth/refresh", (req, res) => {
        counters.refreshCalls += 1;
        const refresh = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as string | undefined;
        if (!refresh) {
            res.status(401).json({ success: false });
            return;
        }
        const payload = tokenService.verifyRefreshToken(refresh);
        const newAccess = tokenService.generateAccessToken({
            userId: payload.userId,
            email: `${payload.userId}@roadassist.test`,
            roles: ["user"],
            activeRole: "user",
            ...(payload.sid ? { sid: payload.sid } : {}),
        });
        res.cookie(ACCESS_TOKEN_COOKIE_NAME, newAccess, buildAuthCookieOptions(900_000, false));
        res.status(200).json({ success: true, sid: payload.sid });
    });

    app.post("/api/auth/logout", (_req, res) => {
        res.clearCookie(ACCESS_TOKEN_COOKIE_NAME, buildClearAuthCookieOptions(false));
        res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, buildClearAuthCookieOptions(false));
        res.clearCookie(getPreAuthCsrfCookieName(false), buildClearAuthCookieOptions(false));
        res.status(200).json({ success: true });
    });

    // Role endpoints (protected by auth cookies in this HTTP harness)
    const requireAuthRole =
        (expectedRole: TokenPayload["activeRole"]) =>
        (req: express.Request, res: express.Response, next: express.NextFunction) => {
            const token = req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as string | undefined;
            if (!token) {
                res.status(401).json({ success: false, code: "UNAUTHORIZED" });
                return;
            }
            const payload = tokenService.verifyAccessToken(token);
            if (payload.activeRole !== expectedRole) {
                res.status(403).json({ success: false, code: "FORBIDDEN_ROLE" });
                return;
            }
            next();
        };

    app.post("/api/vehicle/create", requireAuthRole("user"), (_req, res) => {
        counters.vehicleCreateCalls += 1;
        res.status(200).json({ success: true });
    });

    app.patch("/api/mechanic/availability", requireAuthRole("mechanic"), (_req, res) => {
        counters.mechanicAvailabilityCalls += 1;
        res.status(200).json({ success: true });
    });

    app.patch("/api/admin/mechanic-applications/1/approve", requireAuthRole("admin"), (_req, res) => {
        counters.adminApproveCalls += 1;
        res.status(200).json({ success: true });
    });

    app.post("/api/superadmin/admin-subscriptions/plans", requireAuthRole("superadmin"), (_req, res) => {
        counters.superadminPlanCalls += 1;
        res.status(200).json({ success: true });
    });

    // Multipart upload route using real Multer memory storage wrapped to detect invocation
    const upload = multer({
        storage: {
            _handleFile(_req, file, cb) {
                counters.multerStorageCalls += 1;
                const chunks: Buffer[] = [];
                file.stream.on("data", (d) => chunks.push(Buffer.from(d)));
                file.stream.on("end", () => cb(null, { size: Buffer.concat(chunks).length }));
            },
            _removeFile(_req, _file, cb) {
                cb(null);
            },
        },
    });

    app.post(
        "/api/admin-applications/identity-document",
        requireAuthRole("user"),
        upload.single("document"),
        (_req, res) => {
            res.status(200).json({ success: true });
        }
    );

    // Razorpay webhook route & non-exempt lookalike route
    app.post("/api/bookings/webhook/razorpay", (req, res) => {
        const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
        const signature = req.get("x-razorpay-signature");
        const expected = crypto
            .createHmac("sha256", TEST_RAZORPAY_WEBHOOK_SECRET)
            .update(rawBody ?? Buffer.alloc(0))
            .digest("hex");

        if (!signature || signature !== expected) {
            res.status(400).json({ success: false, message: "Invalid webhook signature" });
            return;
        }
        counters.webhookCalls += 1;
        res.status(200).json({ success: true });
    });

    app.post("/api/bookings/webhook/razorpay-fake", (_req, res) => {
        res.status(200).json({ success: true });
    });

    app.use(errorHandlingMiddleware);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());

    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    const originHeader = { Origin: "http://localhost:5173" };

    // 1. Pre-auth token issuance & security headers
    const jar = new CookieJar();
    const untrustedCsrfInit = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: { Origin: "https://evil.com" },
    });
    assert.equal(untrustedCsrfInit.status, 403);
    assert.equal(untrustedCsrfInit.json.code, "CSRF_ORIGIN_NOT_ALLOWED");

    const preAuthRes = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: originHeader,
        jar,
    });
    assert.equal(preAuthRes.status, 200);
    assert.equal(preAuthRes.json.scope, "preauth");
    assert.equal(String(preAuthRes.headers["cache-control"]).includes("no-store"), true);
    assert.equal(preAuthRes.setCookies.some((c) => c.includes("HttpOnly") && c.includes("SameSite=Strict")), true);
    const preAuthToken = String(preAuthRes.json.csrfToken);

    // 2. Pre-auth mutation blocked without CSRF token before controller executes
    const missingLogin = await sendHttpRequest(baseUrl, "/api/auth/login", {
        method: "POST",
        headers: { ...originHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "u1", role: "user" }),
        jar,
    });
    assert.equal(missingLogin.status, 403);
    assert.equal(missingLogin.json.code, "CSRF_TOKEN_MISSING");
    assert.equal(counters.loginCalls, 0);

    // 3. Pre-auth token rejected on authenticated-only route
    const preAuthOnProtected = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": preAuthToken,
        },
        body: JSON.stringify({}),
        jar,
    });
    assert.equal(preAuthOnProtected.status, 403);
    assert.equal(preAuthOnProtected.json.code, "CSRF_SESSION_MISMATCH");

    // 4. Login succeeds with preauth CSRF token, issues auth cookies + clears preauth cookie
    const loginRes = await sendHttpRequest(baseUrl, "/api/auth/login", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": preAuthToken,
        },
        body: JSON.stringify({ userId: "user-100", role: "user" }),
        jar,
    });
    assert.equal(loginRes.status, 200);
    assert.equal(counters.loginCalls, 1);
    assert.equal(jar.get("roadassist_csrf_preauth"), undefined);

    // 5. Reusing old preauth token after login fails cleanly
    const stalePreAuthVehicle = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": preAuthToken,
        },
        body: JSON.stringify({ model: "Civic" }),
        jar,
    });
    assert.equal(stalePreAuthVehicle.status, 403);
    assert.equal(stalePreAuthVehicle.json.code, "CSRF_SESSION_MISMATCH");
    assert.equal(counters.vehicleCreateCalls, 0);

    // 6. Refresh auth-scoped CSRF token -> succeeds across user route
    const authCsrfRes = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: originHeader,
        jar,
    });
    assert.equal(authCsrfRes.status, 200);
    assert.equal(authCsrfRes.json.scope, "auth");
    const userAuthCsrfToken = String(authCsrfRes.json.csrfToken);

    const createVehicleOk = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": userAuthCsrfToken,
        },
        body: JSON.stringify({ model: "Civic" }),
        jar,
    });
    assert.equal(createVehicleOk.status, 200);
    assert.equal(counters.vehicleCreateCalls, 1);

    // 7. Untrusted Origin & spoofed X-Forwarded-Host rejected even with valid CSRF token
    const spoofedOriginRes = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            Origin: "https://attacker.example",
            "X-Forwarded-Host": "localhost:5173",
            "Content-Type": "application/json",
            "X-CSRF-Token": userAuthCsrfToken,
        },
        body: JSON.stringify({}),
        jar,
    });
    assert.equal(spoofedOriginRes.status, 403);
    assert.equal(spoofedOriginRes.json.code, "CSRF_ORIGIN_NOT_ALLOWED");
    assert.equal(counters.vehicleCreateCalls, 1);

    // 8. Multipart upload fails BEFORE Multer buffers file when CSRF missing/invalid
    const boundary = "----RoadAssistBoundary123";
    const multipartBody = Buffer.from(
        `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="document"; filename="id.png"\r\n` +
            `Content-Type: image/png\r\n\r\n` +
            `PNG_BYTES\r\n` +
            `--${boundary}--\r\n`,
        "utf8"
    );
    const blockedUpload = await sendHttpRequest(baseUrl, "/api/admin-applications/identity-document", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
        },
        body: multipartBody,
        jar,
    });
    assert.equal(blockedUpload.status, 403);
    assert.equal(blockedUpload.json.code, "CSRF_TOKEN_MISSING");
    assert.equal(counters.multerStorageCalls, 0);

    const allowedUpload = await sendHttpRequest(baseUrl, "/api/admin-applications/identity-document", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
            "X-CSRF-Token": userAuthCsrfToken,
        },
        body: multipartBody,
        jar,
    });
    assert.equal(allowedUpload.status, 200);
    assert.equal(counters.multerStorageCalls, 1);

    // 9. Expired accessToken + valid refreshToken still refreshes using same sid-bound auth CSRF token
    const expiredAccess = jwt.sign(
        {
            userId: "user-100",
            email: "user-100@roadassist.test",
            roles: ["user"],
            activeRole: "user",
            sid: loginRes.json.sid,
        },
        TEST_ACCESS_SECRET,
        { algorithm: "HS256", expiresIn: -10 }
    );
    jar.set(ACCESS_TOKEN_COOKIE_NAME, expiredAccess);

    const refreshRes = await sendHttpRequest(baseUrl, "/api/auth/refresh", {
        method: "POST",
        headers: {
            ...originHeader,
            "X-CSRF-Token": userAuthCsrfToken,
        },
        jar,
    });
    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.json.sid, loginRes.json.sid);
    assert.equal(counters.refreshCalls, 1);

    // Existing CSRF token STILL works after /auth/refresh because sid is preserved!
    const postRefreshVehicle = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": userAuthCsrfToken,
        },
        body: JSON.stringify({ model: "Jazz" }),
        jar,
    });
    assert.equal(postRefreshVehicle.status, 200);
    assert.equal(counters.vehicleCreateCalls, 2);

    // 10. All 4 roles protected and cross-user CSRF token cannot be reused
    const loginRoleAndTest = async (
        userId: string,
        role: TokenPayload["activeRole"],
        method: string,
        endpoint: string
    ) => {
        const roleJar = new CookieJar();
        const pRes = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
            headers: originHeader,
            jar: roleJar,
        });
        await sendHttpRequest(baseUrl, "/api/auth/login", {
            method: "POST",
            headers: {
                ...originHeader,
                "Content-Type": "application/json",
                "X-CSRF-Token": String(pRes.json.csrfToken),
            },
            body: JSON.stringify({ userId, role }),
            jar: roleJar,
        });
        const aRes = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
            headers: originHeader,
            jar: roleJar,
        });
        const okRes = await sendHttpRequest(baseUrl, endpoint, {
            method,
            headers: {
                ...originHeader,
                "X-CSRF-Token": String(aRes.json.csrfToken),
            },
            jar: roleJar,
        });
        assert.equal(okRes.status, 200);

        // Using user-100's CSRF token against this user's jar must fail
        const crossUserRes = await sendHttpRequest(baseUrl, endpoint, {
            method,
            headers: {
                ...originHeader,
                "X-CSRF-Token": userAuthCsrfToken,
            },
            jar: roleJar,
        });
        assert.equal(crossUserRes.status, 403);
        assert.equal(crossUserRes.json.code, "CSRF_TOKEN_INVALID");
    };

    await loginRoleAndTest("mech-1", "mechanic", "PATCH", "/api/mechanic/availability");
    await loginRoleAndTest("admin-1", "admin", "PATCH", "/api/admin/mechanic-applications/1/approve");
    await loginRoleAndTest("super-1", "superadmin", "POST", "/api/superadmin/admin-subscriptions/plans");
    assert.equal(counters.mechanicAvailabilityCalls, 1);
    assert.equal(counters.adminApproveCalls, 1);
    assert.equal(counters.superadminPlanCalls, 1);

    // 11. Exact Razorpay webhook exemption preserves raw body signature check while rejecting lookalike paths
    const webhookBody = JSON.stringify({ event: "payment.captured", payload: { id: "pay_123" } });
    const validSig = crypto
        .createHmac("sha256", TEST_RAZORPAY_WEBHOOK_SECRET)
        .update(webhookBody)
        .digest("hex");

    const webhookValid = await sendHttpRequest(baseUrl, "/api/bookings/webhook/razorpay", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-razorpay-signature": validSig,
        },
        body: webhookBody,
    });
    assert.equal(webhookValid.status, 200);
    assert.equal(counters.webhookCalls, 1);

    const webhookInvalidSig = await sendHttpRequest(baseUrl, "/api/bookings/webhook/razorpay", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-razorpay-signature": "bad_sig",
        },
        body: webhookBody,
    });
    assert.equal(webhookInvalidSig.status, 400);

    const lookalikeWebhook = await sendHttpRequest(baseUrl, "/api/bookings/webhook/razorpay-fake", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: webhookBody,
    });
    assert.equal(lookalikeWebhook.status, 403);
    assert.equal(lookalikeWebhook.json.code, "CSRF_ORIGIN_NOT_ALLOWED");

    // 12. Same-origin GET /api/auth/csrf-token without Origin header (with Sec-Fetch-Site: same-origin) succeeds
    const sameOriginNoOriginRes = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: { "Sec-Fetch-Site": "same-origin" },
    });
    assert.equal(sameOriginNoOriginRes.status, 200);
    assert.equal(sameOriginNoOriginRes.headers["x-content-type-options"], "nosniff");

    // Same-origin spoofed X-Forwarded-Host without Origin still fails unsafe request, and cross-site GET fails
    const crossSiteCsrfGet = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: { "Sec-Fetch-Site": "cross-site", "X-Forwarded-Host": "localhost:5173" },
    });
    assert.equal(crossSiteCsrfGet.status, 403);
    assert.equal(crossSiteCsrfGet.json.code, "CSRF_ORIGIN_NOT_ALLOWED");

    // 13. Legacy JWT compatibility: cannot bypass protected routes, yet login & logout recover cleanly
    const legacyJar = new CookieJar();
    const legacyAccess = jwt.sign(
        { userId: "legacy-1", email: "legacy@roadassist.test", roles: ["user"], activeRole: "user" },
        TEST_ACCESS_SECRET,
        { algorithm: "HS256", expiresIn: "15m" }
    );
    const legacyRefresh = jwt.sign(
        { userId: "legacy-1" },
        TEST_REFRESH_SECRET,
        { algorithm: "HS256", expiresIn: "7d" }
    );
    legacyJar.set(ACCESS_TOKEN_COOKIE_NAME, legacyAccess);
    legacyJar.set(REFRESH_TOKEN_COOKIE_NAME, legacyRefresh);

    // Bootstrap still returns preauth CSRF token so user is never permanently locked out
    const legacyBootstrap = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: originHeader,
        jar: legacyJar,
    });
    assert.equal(legacyBootstrap.status, 200);
    assert.equal(legacyBootstrap.json.scope, "preauth");
    const legacyPreAuthToken = String(legacyBootstrap.json.csrfToken);

    // Protected route still rejects legacy session cleanly
    const legacyBlockedMutation = await sendHttpRequest(baseUrl, "/api/vehicle/create", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": legacyPreAuthToken,
        },
        body: JSON.stringify({ model: "City" }),
        jar: legacyJar,
    });
    assert.equal(legacyBlockedMutation.status, 403);
    assert.equal(legacyBlockedMutation.json.code, "CSRF_SESSION_MISMATCH");

    // Logout recovers and clears legacy cookies cleanly
    const legacyLogoutRes = await sendHttpRequest(baseUrl, "/api/auth/logout", {
        method: "POST",
        headers: {
            ...originHeader,
            "X-CSRF-Token": legacyPreAuthToken,
        },
        jar: legacyJar,
    });
    assert.equal(legacyLogoutRes.status, 200);
    assert.equal(legacyJar.get(ACCESS_TOKEN_COOKIE_NAME), undefined);
    assert.equal(legacyJar.get(REFRESH_TOKEN_COOKIE_NAME), undefined);

    // Re-login with legacy cookies also recovers into fresh sid-bound session
    legacyJar.set(ACCESS_TOKEN_COOKIE_NAME, legacyAccess);
    legacyJar.set(REFRESH_TOKEN_COOKIE_NAME, legacyRefresh);
    const legacyReBootstrap = await sendHttpRequest(baseUrl, "/api/auth/csrf-token", {
        headers: originHeader,
        jar: legacyJar,
    });
    const legacyReloginRes = await sendHttpRequest(baseUrl, "/api/auth/login", {
        method: "POST",
        headers: {
            ...originHeader,
            "Content-Type": "application/json",
            "X-CSRF-Token": String(legacyReBootstrap.json.csrfToken),
        },
        body: JSON.stringify({ userId: "legacy-1", role: "user" }),
        jar: legacyJar,
    });
    assert.equal(legacyReloginRes.status, 200);
    assert.equal(typeof legacyReloginRes.json.sid, "string");
});
