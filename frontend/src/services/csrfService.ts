import API_ROUTES from "./apiRoutes";

export const CSRF_HEADER_NAME = "X-CSRF-Token";
const EXPIRY_SKEW_BUFFER_MS = 30_000;

interface CsrfTokenResponsePayload {
    success?: boolean;
    csrfToken?: string;
    expiresInSeconds?: number;
    scope?: "preauth" | "auth";
}

type CsrfGetExecutor = (url: string) => Promise<{ data: CsrfTokenResponsePayload }>;

let registeredExecutor: CsrfGetExecutor | null = null;
let inMemoryCsrfToken: string | null = null;
let inMemoryCsrfScope: "preauth" | "auth" | null = null;
let tokenExpiresAtMs = 0;
let csrfEpoch = 0;
let authSessionEpoch = 0;
let inFlightFetch: { epoch: number; promise: Promise<string> } | null = null;
let storageListenerRegistered = false;

export const AUTH_STORAGE_KEY = "roadassist-auth";

export function registerCrossTabAuthSyncListener(): void {
    if (
        storageListenerRegistered ||
        typeof window === "undefined" ||
        typeof window.addEventListener !== "function"
    ) {
        return;
    }

    window.addEventListener("storage", (event: StorageEvent) => {
        if (event.key === AUTH_STORAGE_KEY) {
            clearCsrfToken({ bumpAuthEpoch: true });
        }
    });
    storageListenerRegistered = true;
}

registerCrossTabAuthSyncListener();

export function registerCsrfRequestExecutor(executor: CsrfGetExecutor): void {
    registeredExecutor = executor;
}

export function getCsrfEpoch(): number {
    return csrfEpoch;
}

export function getAuthSessionEpoch(): number {
    return authSessionEpoch;
}

export function bumpAuthSessionEpoch(): void {
    authSessionEpoch += 1;
}

export function getInMemoryCsrfToken(): string | null {
    return inMemoryCsrfToken;
}

export function getInMemoryCsrfScope(): "preauth" | "auth" | null {
    return inMemoryCsrfScope;
}

export function clearCsrfToken(options?: { bumpAuthEpoch?: boolean }): void {
    csrfEpoch += 1;
    if (options?.bumpAuthEpoch) {
        authSessionEpoch += 1;
    }
    inMemoryCsrfToken = null;
    inMemoryCsrfScope = null;
    tokenExpiresAtMs = 0;
    inFlightFetch = null;
}

export function isUnsafeHttpMethod(method: string | undefined): boolean {
    const normalized = (method ?? "GET").trim().toUpperCase();
    return (
        normalized !== "GET" &&
        normalized !== "HEAD" &&
        normalized !== "OPTIONS"
    );
}

function resolveBaseOrigin(baseURL: string | undefined): string | null {
    const candidate = baseURL?.trim();
    if (candidate) {
        try {
            if (/^https?:\/\//i.test(candidate)) {
                return new URL(candidate).origin;
            }
        } catch {
            return null;
        }
    }

    if (typeof window !== "undefined" && window.location?.origin) {
        try {
            return new URL(window.location.origin).origin;
        } catch {
            return null;
        }
    }

    return null;
}

export function isTrustedApiUrl(
    url: string | undefined,
    baseURL?: string
): boolean {
    if (!url || typeof url !== "string") {
        return true;
    }

    const trimmed = url.trim();
    if (!trimmed) {
        return true;
    }

    // Protocol-relative URLs (//evil.com) are external; relative paths (/auth/login) stay on baseURL.
    if (trimmed.startsWith("//")) {
        const expectedOrigin = resolveBaseOrigin(baseURL);
        if (!expectedOrigin) {
            return false;
        }
        try {
            const protocol = expectedOrigin.startsWith("https:")
                ? "https:"
                : "http:";
            return new URL(`${protocol}${trimmed}`).origin === expectedOrigin;
        } catch {
            return false;
        }
    }

    if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
        return true;
    }

    const expectedOrigin = resolveBaseOrigin(baseURL);
    if (!expectedOrigin) {
        return false;
    }

    try {
        return new URL(trimmed).origin === expectedOrigin;
    } catch {
        return false;
    }
}

export function isCsrfEndpointUrl(url: string | undefined): boolean {
    if (!url) {
        return false;
    }
    const withoutQuery = url.split("?")[0] ?? url;
    return (
        withoutQuery === API_ROUTES.AUTH.CSRF_TOKEN ||
        withoutQuery.endsWith(API_ROUTES.AUTH.CSRF_TOKEN)
    );
}

function hasFreshToken(nowMs = Date.now()): boolean {
    return Boolean(
        inMemoryCsrfToken && nowMs + EXPIRY_SKEW_BUFFER_MS < tokenExpiresAtMs
    );
}

async function fetchCsrfTokenForEpoch(requestEpoch: number): Promise<string> {
    if (!registeredExecutor) {
        throw new Error("CSRF HTTP client executor has not been registered");
    }

    const response = await registeredExecutor(API_ROUTES.AUTH.CSRF_TOKEN);
    const token = response?.data?.csrfToken;
    const rawTtl = Number(response?.data?.expiresInSeconds ?? 3600);
    const ttlSeconds = Number.isFinite(rawTtl) && rawTtl > 0 ? rawTtl : 3600;

    if (typeof token !== "string" || token.trim().length === 0) {
        throw new Error("Server returned an empty CSRF token");
    }

    // Discard stale responses if session/logout/explicit refresh incremented csrfEpoch while in-flight.
    if (requestEpoch !== csrfEpoch) {
        if (hasFreshToken()) {
            return inMemoryCsrfToken as string;
        }
        return ensureCsrfToken();
    }

    inMemoryCsrfToken = token;
    inMemoryCsrfScope =
        response?.data?.scope === "auth" || response?.data?.scope === "preauth"
            ? response.data.scope
            : null;
    tokenExpiresAtMs = Date.now() + ttlSeconds * 1000;
    return token;
}

export async function ensureCsrfToken(): Promise<string> {
    if (hasFreshToken()) {
        return inMemoryCsrfToken as string;
    }

    const activeEpoch = csrfEpoch;
    if (inFlightFetch && inFlightFetch.epoch === activeEpoch) {
        return inFlightFetch.promise;
    }

    const fetchPromise = fetchCsrfTokenForEpoch(activeEpoch).finally(() => {
        if (inFlightFetch && inFlightFetch.epoch === activeEpoch) {
            inFlightFetch = null;
        }
    });

    inFlightFetch = { epoch: activeEpoch, promise: fetchPromise };
    return fetchPromise;
}

export async function refreshCsrfToken(options?: {
    bumpAuthEpoch?: boolean;
}): Promise<string> {
    clearCsrfToken(options);
    return ensureCsrfToken();
}

