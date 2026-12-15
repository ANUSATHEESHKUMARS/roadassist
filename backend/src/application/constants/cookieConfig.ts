import type { CookieOptions } from "../contracts/ICookieService.ts";

export const ACCESS_TOKEN_COOKIE_NAME = "accessToken";
export const REFRESH_TOKEN_COOKIE_NAME = "refreshToken";

export const DEFAULT_ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;
export const DEFAULT_REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function getPreAuthCsrfCookieName(
    isProduction = process.env.NODE_ENV === "production"
): string {
    return isProduction
        ? "__Host-roadassist_csrf_preauth"
        : "roadassist_csrf_preauth";
}

export function resolvePositiveCookieLifetimeMs(
    rawEnvValue: string | undefined,
    fallbackMs: number,
    variableName: string,
    isProduction = process.env.NODE_ENV === "production"
): number {
    if (rawEnvValue === undefined || rawEnvValue.trim() === "") {
        if (isProduction) {
            throw new Error(`${variableName} must be configured in production`);
        }
        return fallbackMs;
    }

    const parsed = Number(rawEnvValue.trim());
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid ${variableName} configuration`);
    }

    return parsed;
}

export function buildAuthCookieOptions(
    maxAgeMs: number,
    isProduction = process.env.NODE_ENV === "production"
): CookieOptions {
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict",
        path: "/",
        maxAge: maxAgeMs,
    };
}

export function buildClearAuthCookieOptions(
    isProduction = process.env.NODE_ENV === "production"
): CookieOptions {
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict",
        path: "/",
    };
}

export function buildPreAuthCsrfCookieOptions(
    maxAgeMs: number,
    isProduction = process.env.NODE_ENV === "production"
): CookieOptions {
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: "strict",
        path: "/",
        maxAge: maxAgeMs,
    };
}

