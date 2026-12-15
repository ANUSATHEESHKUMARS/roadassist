import type { NextFunction, Request, Response } from "express";
import type { ICsrfTokenService } from "../../application/contracts/ICsrfTokenService.ts";
import type { CsrfSessionContextResolver } from "../../infrastructure/services/CsrfSessionContextResolver.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";
import {
    SAFE_HTTP_METHODS,
    getNormalizedRequestPath,
    isExemptRazorpayWebhookRequest,
} from "./originValidationMiddleware.ts";

export const CSRF_HEADER_NAME = "x-csrf-token";

/**
 * Exact unsafe endpoints that are legitimately reachable before an authenticated session exists.
 * Every other state-changing endpoint strictly requires an authenticated `sid`-bound CSRF token.
 */
export const PRE_AUTH_ALLOWED_CSRF_ROUTES: ReadonlySet<string> = new Set([
    "POST /api/auth/register",
    "POST /api/auth/verifyotp",
    "POST /api/auth/login",
    "POST /api/auth/google",
    "POST /api/auth/resend",
    "POST /api/auth/forget-password",
    "POST /api/auth/verify-reset-otp",
    "POST /api/auth/reset-password",
    "POST /api/auth/logout",
]);

export function csrfProtectionMiddleware(
    csrfTokenService: ICsrfTokenService,
    sessionContextResolver: CsrfSessionContextResolver
) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const method = req.method.toUpperCase();
        if (SAFE_HTTP_METHODS.has(method)) {
            next();
            return;
        }

        if (isExemptRazorpayWebhookRequest(req)) {
            next();
            return;
        }

        const headerValue = req.headers[CSRF_HEADER_NAME];
        if (Array.isArray(headerValue)) {
            next(
                new ForbiddenError(
                    "Multiple X-CSRF-Token headers are not permitted",
                    "CSRF_TOKEN_INVALID"
                )
            );
            return;
        }

        if (typeof headerValue !== "string" || headerValue.trim().length === 0) {
            next(
                new ForbiddenError(
                    "CSRF token header is missing",
                    "CSRF_TOKEN_MISSING"
                )
            );
            return;
        }

        const sessionContext = sessionContextResolver.resolveFromCookies(
            req.cookies as Record<string, unknown> | undefined,
            req.headers.cookie
        );

        const normalizedRouteKey = `${method} ${getNormalizedRequestPath(req)}`;
        const allowsPreAuth = PRE_AUTH_ALLOWED_CSRF_ROUTES.has(normalizedRouteKey);

        let verificationBinding = sessionContext.kind === "auth" || sessionContext.kind === "preauth"
            ? sessionContext.binding
            : undefined;

        if (sessionContext.kind === "invalid_auth") {
            // Allow pre-auth endpoints (/login, /logout, /google, /verifyotp) to recover from legacy tokens lacking sid.
            if (
                allowsPreAuth &&
                sessionContext.reason === "legacy_missing_sid" &&
                sessionContext.preAuthFallback
            ) {
                verificationBinding = sessionContext.preAuthFallback.binding;
            } else {
                next(
                    new ForbiddenError(sessionContext.message, sessionContext.code)
                );
                return;
            }
        }

        if (sessionContext.kind === "none" || !verificationBinding) {
            next(
                new ForbiddenError(
                    "CSRF session context is missing; request a fresh CSRF token",
                    "CSRF_SESSION_MISMATCH"
                )
            );
            return;
        }

        if (!allowsPreAuth && sessionContext.kind !== "auth") {
            next(
                new ForbiddenError(
                    "Authenticated session binding is required for this endpoint",
                    "CSRF_SESSION_MISMATCH"
                )
            );
            return;
        }

        const verification = csrfTokenService.verifyToken(
            headerValue,
            verificationBinding
        );

        if (!verification.valid) {
            next(new ForbiddenError(verification.message, verification.code));
            return;
        }

        next();
    };
}

