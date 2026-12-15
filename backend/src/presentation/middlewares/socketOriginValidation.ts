import type { IncomingMessage } from "node:http";
import {
    extractOriginFromReferer,
    parseStrictOrigin,
} from "../../application/constants/securityConfig.ts";

export type SocketAllowRequestCallback = (
    err: string | null | undefined,
    success: boolean
) => void;

export function validateSocketOriginHeader(
    headers: IncomingMessage["headers"],
    allowedOrigins: ReadonlySet<string>
): { allowed: boolean; reason?: string } {
    const secFetchSite = headers["sec-fetch-site"];
    if (
        typeof secFetchSite === "string" &&
        secFetchSite.trim().toLowerCase() === "cross-site"
    ) {
        return {
            allowed: false,
            reason: "Cross-site Socket.IO handshake rejected",
        };
    }

    const rawOrigin = headers.origin;
    if (Array.isArray(rawOrigin)) {
        return {
            allowed: false,
            reason: "Multiple Origin headers are not permitted",
        };
    }

    if (typeof rawOrigin === "string") {
        const parsedOrigin = parseStrictOrigin(rawOrigin);
        if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
            return {
                allowed: false,
                reason: "Untrusted Socket.IO Origin header",
            };
        }
        return { allowed: true };
    }

    // Per RFC 6455, browsers always send an Origin header on WebSocket upgrades.
    const upgradeHeader = headers.upgrade;
    if (
        typeof upgradeHeader === "string" &&
        upgradeHeader.trim().toLowerCase() === "websocket"
    ) {
        return {
            allowed: false,
            reason: "WebSocket handshake requires a trusted Origin header",
        };
    }

    // Browsers frequently omit Origin on same-origin GET HTTP long-polling; verify via Referer or Fetch Metadata.
    const rawReferer = headers.referer;
    if (Array.isArray(rawReferer)) {
        return {
            allowed: false,
            reason: "Multiple Referer headers are not permitted",
        };
    }

    if (typeof rawReferer === "string") {
        const parsedReferer = extractOriginFromReferer(rawReferer);
        if (!parsedReferer || !allowedOrigins.has(parsedReferer)) {
            return {
                allowed: false,
                reason: "Untrusted Socket.IO Referer origin",
            };
        }
        return { allowed: true };
    }

    if (
        typeof secFetchSite === "string" &&
        secFetchSite.trim().toLowerCase() === "same-origin"
    ) {
        return { allowed: true };
    }

    return {
        allowed: false,
        reason: "Missing Socket.IO Origin, Referer, or same-origin Fetch Metadata",
    };
}

export function createSocketAllowRequest(allowedOrigins: ReadonlySet<string>) {
    return (req: IncomingMessage, callback: SocketAllowRequestCallback): void => {
        const result = validateSocketOriginHeader(req.headers, allowedOrigins);
        if (!result.allowed) {
            callback(result.reason ?? "Origin not allowed", false);
            return;
        }
        callback(null, true);
    };
}
