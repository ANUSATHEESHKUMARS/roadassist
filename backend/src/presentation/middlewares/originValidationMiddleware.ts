import type { NextFunction, Request, Response } from "express";
import {
    EXACT_EXEMPT_RAZORPAY_WEBHOOK_PATHS,
    EXACT_EXEMPT_SCAN_WEBHOOK_PATHS,
    extractOriginFromReferer,
    parseStrictOrigin,
} from "../../application/constants/securityConfig.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";

export const SAFE_HTTP_METHODS: ReadonlySet<string> = new Set([
    "GET",
    "HEAD",
    "OPTIONS",
]);

export interface OriginValidationResult {
    valid: boolean;
    origin?: string;
    code?: "CSRF_ORIGIN_NOT_ALLOWED";
    message?: string;
}

export function getNormalizedRequestPath(req: Request): string {
    const rawUrl = req.originalUrl || req.url || req.path || "/";
    const queryIndex = rawUrl.indexOf("?");
    const withoutQuery = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
    return withoutQuery;
}

export function isExemptRazorpayWebhookRequest(req: Request): boolean {
    if (req.method.toUpperCase() !== "POST") {
        return false;
    }

    const requestPath = getNormalizedRequestPath(req);
    return (
        EXACT_EXEMPT_RAZORPAY_WEBHOOK_PATHS.has(requestPath) ||
        EXACT_EXEMPT_SCAN_WEBHOOK_PATHS.has(requestPath)
    );
}

export function validateRequestOrigin(
    req: Request,
    allowedOrigins: ReadonlySet<string>,
    options: { requireSourceHeader?: boolean } = {}
): OriginValidationResult {
    const secFetchSite = req.headers["sec-fetch-site"];
    if (typeof secFetchSite === "string" && secFetchSite.trim().toLowerCase() === "cross-site") {
        return {
            valid: false,
            code: "CSRF_ORIGIN_NOT_ALLOWED",
            message: "Cross-site request rejected by Fetch Metadata policy",
        };
    }

    const rawOriginHeader = req.headers.origin;
    if (Array.isArray(rawOriginHeader)) {
        return {
            valid: false,
            code: "CSRF_ORIGIN_NOT_ALLOWED",
            message: "Multiple Origin headers are not permitted",
        };
    }

    if (typeof rawOriginHeader === "string") {
        const parsedOrigin = parseStrictOrigin(rawOriginHeader);
        if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
            return {
                valid: false,
                code: "CSRF_ORIGIN_NOT_ALLOWED",
                message: "Request origin is not allowed",
            };
        }
        return { valid: true, origin: parsedOrigin };
    }

    const rawRefererHeader = req.headers.referer;
    if (Array.isArray(rawRefererHeader)) {
        return {
            valid: false,
            code: "CSRF_ORIGIN_NOT_ALLOWED",
            message: "Multiple Referer headers are not permitted",
        };
    }

    if (typeof rawRefererHeader === "string") {
        const parsedRefererOrigin = extractOriginFromReferer(rawRefererHeader);
        if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
            return {
                valid: false,
                code: "CSRF_ORIGIN_NOT_ALLOWED",
                message: "Request referer origin is not allowed",
            };
        }
        return { valid: true, origin: parsedRefererOrigin };
    }

    if (options.requireSourceHeader) {
        return {
            valid: false,
            code: "CSRF_ORIGIN_NOT_ALLOWED",
            message: "Origin or Referer header is required",
        };
    }

    return { valid: true };
}

export function originValidationMiddleware(allowedOrigins: ReadonlySet<string>) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        if (SAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
            next();
            return;
        }

        if (isExemptRazorpayWebhookRequest(req)) {
            next();
            return;
        }

        const validation = validateRequestOrigin(req, allowedOrigins, {
            requireSourceHeader: true,
        });

        if (!validation.valid) {
            next(
                new ForbiddenError(
                    validation.message ?? "Origin validation failed",
                    validation.code ?? "CSRF_ORIGIN_NOT_ALLOWED"
                )
            );
            return;
        }

        next();
    };
}

