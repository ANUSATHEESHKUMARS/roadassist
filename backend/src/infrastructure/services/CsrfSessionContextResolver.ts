import type { CsrfBindingInput } from "../../application/contracts/ICsrfTokenService.ts";
import type { ITokenService } from "../../application/contracts/ITokenService.ts";
import {
    ACCESS_TOKEN_COOKIE_NAME,
    REFRESH_TOKEN_COOKIE_NAME,
    getPreAuthCsrfCookieName,
} from "../../application/constants/cookieConfig.ts";

const PRE_AUTH_ID_REGEX = /^[A-Za-z0-9_-]{16,128}$/;

const DEV_PREAUTH_COOKIE_NAME = "roadassist_csrf_preauth";
const PROD_PREAUTH_COOKIE_NAME = "__Host-roadassist_csrf_preauth";

const SECURITY_COOKIE_NAMES: ReadonlySet<string> = new Set([
    ACCESS_TOKEN_COOKIE_NAME,
    REFRESH_TOKEN_COOKIE_NAME,
    DEV_PREAUTH_COOKIE_NAME,
    PROD_PREAUTH_COOKIE_NAME,
]);

export type InvalidAuthReason =
    | "conflicting_cookies"
    | "token_conflict"
    | "legacy_missing_sid";

export type ResolvedCsrfSessionContext =
    | {
          kind: "auth";
          userId: string;
          sessionId: string;
          binding: CsrfBindingInput;
      }
    | {
          kind: "preauth";
          preAuthId: string;
          binding: CsrfBindingInput;
      }
    | {
          kind: "none";
      }
    | {
          kind: "invalid_auth";
          reason: InvalidAuthReason;
          code: "CSRF_SESSION_MISMATCH" | "CSRF_TOKEN_INVALID";
          message: string;
          preAuthFallback?: {
              preAuthId: string;
              binding: CsrfBindingInput;
          };
      };

export function hasConflictingSecurityCookies(
    rawCookieHeader: string | string[] | undefined,
    isProduction: boolean
): boolean {
    if (!rawCookieHeader) {
        return false;
    }

    const headerLines = Array.isArray(rawCookieHeader)
        ? rawCookieHeader
        : [rawCookieHeader];

    const counts = new Map<string, number>();

    for (const line of headerLines) {
        if (typeof line !== "string") continue;
        const segments = line.split(";");
        for (const segment of segments) {
            const eqIdx = segment.indexOf("=");
            if (eqIdx <= 0) continue;
            const cookieName = segment.slice(0, eqIdx).trim();
            if (!SECURITY_COOKIE_NAMES.has(cookieName)) continue;
            const nextCount = (counts.get(cookieName) ?? 0) + 1;
            if (nextCount > 1) {
                return true;
            }
            counts.set(cookieName, nextCount);
        }
    }

    if (
        isProduction &&
        counts.has(PROD_PREAUTH_COOKIE_NAME) &&
        counts.has(DEV_PREAUTH_COOKIE_NAME)
    ) {
        return true;
    }

    return false;
}

export class CsrfSessionContextResolver {
    constructor(
        private readonly tokenService: ITokenService,
        private readonly isProduction: boolean = process.env.NODE_ENV === "production"
    ) {}

    resolveFromCookies(
        cookies: Record<string, unknown> | undefined,
        rawCookieHeader?: string | string[]
    ): ResolvedCsrfSessionContext {
        if (hasConflictingSecurityCookies(rawCookieHeader, this.isProduction)) {
            return {
                kind: "invalid_auth",
                reason: "conflicting_cookies",
                code: "CSRF_SESSION_MISMATCH",
                message: "Conflicting authentication or CSRF cookies detected",
            };
        }

        if (!cookies || typeof cookies !== "object") {
            return { kind: "none" };
        }

        const preAuthFallback = this.extractPreAuthFallback(cookies);

        const rawAccessToken =
            typeof cookies[ACCESS_TOKEN_COOKIE_NAME] === "string"
                ? cookies[ACCESS_TOKEN_COOKIE_NAME]
                : undefined;
        const rawRefreshToken =
            typeof cookies[REFRESH_TOKEN_COOKIE_NAME] === "string"
                ? cookies[REFRESH_TOKEN_COOKIE_NAME]
                : undefined;

        const accessResult = rawAccessToken
            ? this.tryVerifyAccess(rawAccessToken)
            : null;
        const refreshResult = rawRefreshToken
            ? this.tryVerifyRefresh(rawRefreshToken)
            : null;

        if (accessResult?.status === "valid") {
            if (!accessResult.sid) {
                return {
                    kind: "invalid_auth",
                    reason: "legacy_missing_sid",
                    code: "CSRF_SESSION_MISMATCH",
                    message:
                        "Authenticated session is missing CSRF binding; please sign in again",
                    ...(preAuthFallback ? { preAuthFallback } : {}),
                };
            }

            if (refreshResult?.status === "valid") {
                if (
                    refreshResult.userId !== accessResult.userId ||
                    refreshResult.sid !== accessResult.sid
                ) {
                    return {
                        kind: "invalid_auth",
                        reason: "token_conflict",
                        code: "CSRF_SESSION_MISMATCH",
                        message:
                            "Access and refresh cookies belong to different sessions",
                    };
                }
            } else if (
                refreshResult?.status === "expired" ||
                refreshResult?.status === "invalid"
            ) {
                return {
                    kind: "invalid_auth",
                    reason: "token_conflict",
                    code: "CSRF_SESSION_MISMATCH",
                    message: "Refresh cookie does not match active session",
                };
            }

            return {
                kind: "auth",
                userId: accessResult.userId,
                sessionId: accessResult.sid,
                binding: {
                    scope: "auth",
                    userId: accessResult.userId,
                    sessionId: accessResult.sid,
                },
            };
        }

        // Only fall back to refreshToken when accessToken is absent or cleanly expired (not forged).
        if (accessResult?.status === "invalid") {
            return {
                kind: "invalid_auth",
                reason: "token_conflict",
                code: "CSRF_SESSION_MISMATCH",
                message: "Invalid access token cookie",
            };
        }

        if (refreshResult?.status === "valid") {
            if (!refreshResult.sid) {
                return {
                    kind: "invalid_auth",
                    reason: "legacy_missing_sid",
                    code: "CSRF_SESSION_MISMATCH",
                    message:
                        "Refresh session is missing CSRF binding; please sign in again",
                    ...(preAuthFallback ? { preAuthFallback } : {}),
                };
            }

            return {
                kind: "auth",
                userId: refreshResult.userId,
                sessionId: refreshResult.sid,
                binding: {
                    scope: "auth",
                    userId: refreshResult.userId,
                    sessionId: refreshResult.sid,
                },
            };
        }

        if (preAuthFallback) {
            return {
                kind: "preauth",
                preAuthId: preAuthFallback.preAuthId,
                binding: preAuthFallback.binding,
            };
        }

        return { kind: "none" };
    }

    private extractPreAuthFallback(cookies: Record<string, unknown>):
        | { preAuthId: string; binding: CsrfBindingInput }
        | undefined {
        const preAuthCookieName = getPreAuthCsrfCookieName(this.isProduction);
        const rawPreAuthId =
            typeof cookies[preAuthCookieName] === "string"
                ? cookies[preAuthCookieName]
                : !this.isProduction &&
                    typeof cookies[DEV_PREAUTH_COOKIE_NAME] === "string"
                  ? cookies[DEV_PREAUTH_COOKIE_NAME]
                  : undefined;

        if (!rawPreAuthId || !PRE_AUTH_ID_REGEX.test(rawPreAuthId)) {
            return undefined;
        }

        return {
            preAuthId: rawPreAuthId,
            binding: {
                scope: "preauth",
                preAuthId: rawPreAuthId,
            },
        };
    }

    private tryVerifyAccess(
        token: string
    ):
        | { status: "valid"; userId: string; sid?: string | undefined }
        | { status: "expired" }
        | { status: "invalid" } {
        try {
            const payload = this.tokenService.verifyAccessToken(token);
            if (!payload || typeof payload.userId !== "string" || !payload.userId) {
                return { status: "invalid" };
            }
            return {
                status: "valid",
                userId: payload.userId,
                sid:
                    typeof payload.sid === "string" && payload.sid.trim()
                        ? payload.sid.trim()
                        : undefined,
            };
        } catch (err) {
            if (err instanceof Error && err.name === "TokenExpiredError") {
                return { status: "expired" };
            }
            return { status: "invalid" };
        }
    }

    private tryVerifyRefresh(
        token: string
    ):
        | { status: "valid"; userId: string; sid?: string | undefined }
        | { status: "expired" }
        | { status: "invalid" } {
        try {
            const payload = this.tokenService.verifyRefreshToken(token);
            if (!payload || typeof payload.userId !== "string" || !payload.userId) {
                return { status: "invalid" };
            }
            return {
                status: "valid",
                userId: payload.userId,
                sid:
                    typeof payload.sid === "string" && payload.sid.trim()
                        ? payload.sid.trim()
                        : undefined,
            };
        } catch (err) {
            if (err instanceof Error && err.name === "TokenExpiredError") {
                return { status: "expired" };
            }
            return { status: "invalid" };
        }
    }
}
