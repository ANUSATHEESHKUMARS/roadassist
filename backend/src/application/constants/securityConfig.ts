import crypto from "node:crypto";

export const DEFAULT_CSRF_TOKEN_TTL_SECONDS = 3600;
export const MIN_CSRF_TOKEN_TTL_SECONDS = 60;
export const MAX_CSRF_TOKEN_TTL_SECONDS = 86400;
export const MIN_CSRF_SECRET_LENGTH = 32;
export const DEFAULT_DEV_CORS_ORIGIN = "http://localhost:5173";

export const EXACT_EXEMPT_RAZORPAY_WEBHOOK_PATHS: ReadonlySet<string> = new Set([
    "/api/bookings/webhook/razorpay",
    "/api/emergency-requests/webhook/razorpay",
]);

export const EXACT_EXEMPT_SCAN_WEBHOOK_PATHS: ReadonlySet<string> = new Set([
    "/api/webhooks/guardduty/s3-scan",
]);

export interface CsrfSecurityConfig {
    secret: string | Buffer;
    ttlSeconds: number;
    isProduction: boolean;
    usingEphemeralDevSecret: boolean;
}

const WILDCARD_OR_INVALID_HOST_CHARS = /[*?\s]/;

export function parseStrictOrigin(rawOrigin: unknown): string | null {
    if (typeof rawOrigin !== "string") {
        return null;
    }

    const trimmed = rawOrigin.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") {
        return null;
    }

    if (WILDCARD_OR_INVALID_HOST_CHARS.test(trimmed)) {
        return null;
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return null;
        }
        if (parsed.username || parsed.password) {
            return null;
        }
        // Reject paths, query strings, or fragments in an Origin string
        if (
            parsed.pathname !== "/" ||
            parsed.search !== "" ||
            parsed.hash !== ""
        ) {
            return null;
        }
        // Reject inputs that had trailing slash explicitly added
        if (trimmed.endsWith("/")) {
            return null;
        }

        return parsed.origin;
    } catch {
        return null;
    }
}

export function extractOriginFromReferer(rawReferer: unknown): string | null {
    if (typeof rawReferer !== "string") {
        return null;
    }

    const trimmed = rawReferer.trim();
    if (!trimmed) {
        return null;
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return null;
        }
        if (parsed.username || parsed.password) {
            return null;
        }
        return parsed.origin;
    } catch {
        return null;
    }
}

export function resolveCorsAllowedOrigins(
    rawEnvValue: string | undefined = process.env.CORS_ALLOWED_ORIGINS,
    nodeEnv: string | undefined = process.env.NODE_ENV
): ReadonlySet<string> {
    const isProduction = nodeEnv === "production";
    const trimmed = rawEnvValue?.trim() ?? "";

    if (!trimmed) {
        if (isProduction) {
            throw new Error(
                "CORS_ALLOWED_ORIGINS must be explicitly configured in production"
            );
        }
        return new Set([DEFAULT_DEV_CORS_ORIGIN]);
    }

    const entries = trimmed
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);

    if (entries.length === 0) {
        throw new Error(
            "CORS_ALLOWED_ORIGINS cannot be empty when configured"
        );
    }

    const allowed = new Set<string>();
    for (const entry of entries) {
        const normalized = parseStrictOrigin(entry);
        if (!normalized) {
            throw new Error(
                `Invalid origin entry in CORS_ALLOWED_ORIGINS: '${entry}'`
            );
        }
        if (isProduction && !normalized.startsWith("https://")) {
            throw new Error(
                `Production CORS_ALLOWED_ORIGINS entries must use HTTPS: '${normalized}'`
            );
        }
        allowed.add(normalized);
    }

    return allowed;
}

export function resolveCsrfTokenTtlSeconds(
    rawTtl: string | undefined = process.env.CSRF_TOKEN_TTL_SECONDS
): number {
    if (rawTtl === undefined || rawTtl.trim() === "") {
        return DEFAULT_CSRF_TOKEN_TTL_SECONDS;
    }

    const parsed = Number(rawTtl.trim());
    if (
        !Number.isSafeInteger(parsed) ||
        parsed < MIN_CSRF_TOKEN_TTL_SECONDS ||
        parsed > MAX_CSRF_TOKEN_TTL_SECONDS
    ) {
        throw new Error(
            `CSRF_TOKEN_TTL_SECONDS must be a whole number between ${MIN_CSRF_TOKEN_TTL_SECONDS} and ${MAX_CSRF_TOKEN_TTL_SECONDS}`
        );
    }

    return parsed;
}

export function resolveCsrfConfig(options?: {
    csrfSecret?: string | undefined;
    csrfTtlSeconds?: string | undefined;
    accessTokenSecret?: string | undefined;
    refreshTokenSecret?: string | undefined;
    nodeEnv?: string | undefined;
}): CsrfSecurityConfig {
    const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
    const isProduction = nodeEnv === "production";
    const rawSecret = options?.csrfSecret ?? process.env.CSRF_TOKEN_SECRET;
    const accessSecret =
        options?.accessTokenSecret ?? process.env.ACCESS_TOKEN_SECRET_KEY;
    const refreshSecret =
        options?.refreshTokenSecret ?? process.env.REFRESH_TOKEN_SECRET_KEY;

    const ttlSeconds = resolveCsrfTokenTtlSeconds(
        options?.csrfTtlSeconds ?? process.env.CSRF_TOKEN_TTL_SECONDS
    );

    const trimmedSecret = rawSecret?.trim() ?? "";

    if (!trimmedSecret) {
        if (isProduction) {
            throw new Error(
                "CSRF_TOKEN_SECRET must be configured in production with at least 32 characters"
            );
        }

        // Ephemeral process-scoped CSPRNG secret for local dev/test when env var is omitted
        console.warn(
            "[security] CSRF_TOKEN_SECRET is not set; using an ephemeral random secret for this process."
        );
        return {
            secret: crypto.randomBytes(32),
            ttlSeconds,
            isProduction,
            usingEphemeralDevSecret: true,
        };
    }

    if (
        trimmedSecret.length < MIN_CSRF_SECRET_LENGTH ||
        Buffer.byteLength(trimmedSecret, "utf8") < MIN_CSRF_SECRET_LENGTH
    ) {
        throw new Error(
            `CSRF_TOKEN_SECRET must be at least ${MIN_CSRF_SECRET_LENGTH} characters long`
        );
    }

    if (
        (accessSecret && trimmedSecret === accessSecret.trim()) ||
        (refreshSecret && trimmedSecret === refreshSecret.trim())
    ) {
        throw new Error(
            "CSRF_TOKEN_SECRET must be distinct from JWT signing secrets"
        );
    }

    return {
        secret: trimmedSecret,
        ttlSeconds,
        isProduction,
        usingEphemeralDevSecret: false,
    };
}

