import type { NextFunction, Request, Response } from "express";
import type { ICookieService } from "../../application/contracts/ICookieService.js";
import type { ICsrfTokenService } from "../../application/contracts/ICsrfTokenService.ts";
import {
    buildPreAuthCsrfCookieOptions,
    getPreAuthCsrfCookieName,
} from "../../application/constants/cookieConfig.ts";
import type { CsrfSessionContextResolver } from "../../infrastructure/services/CsrfSessionContextResolver.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";
import { validateRequestOrigin } from "../middlewares/originValidationMiddleware.ts";

export class CsrfController {
    constructor(
        private readonly csrfTokenService: ICsrfTokenService,
        private readonly sessionContextResolver: CsrfSessionContextResolver,
        private readonly cookieService: ICookieService,
        private readonly allowedOrigins: ReadonlySet<string>,
        private readonly preAuthCookieMaxAgeMs: number,
        private readonly isProduction: boolean = process.env.NODE_ENV === "production"
    ) {}

    issueToken = (req: Request, res: Response, next: NextFunction): void => {
        const originCheck = validateRequestOrigin(req, this.allowedOrigins, {
            requireSourceHeader: false,
        });

        if (!originCheck.valid) {
            next(
                new ForbiddenError(
                    originCheck.message ?? "Origin validation failed",
                    originCheck.code ?? "CSRF_ORIGIN_NOT_ALLOWED"
                )
            );
            return;
        }

        res.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Vary", "Origin, Cookie");
        res.setHeader("X-Content-Type-Options", "nosniff");

        const sessionContext = this.sessionContextResolver.resolveFromCookies(
            req.cookies as Record<string, unknown> | undefined,
            req.headers.cookie
        );

        if (
            sessionContext.kind === "invalid_auth" &&
            sessionContext.reason !== "legacy_missing_sid"
        ) {
            next(
                new ForbiddenError(sessionContext.message, sessionContext.code)
            );
            return;
        }

        if (sessionContext.kind === "auth") {
            const issued = this.csrfTokenService.issueToken(
                sessionContext.binding
            );
            res.status(200).json({
                success: true,
                csrfToken: issued.token,
                expiresInSeconds: issued.expiresInSeconds,
                scope: issued.scope,
            });
            return;
        }

        const existingPreAuthId =
            sessionContext.kind === "preauth"
                ? sessionContext.preAuthId
                : sessionContext.kind === "invalid_auth" &&
                    sessionContext.preAuthFallback
                  ? sessionContext.preAuthFallback.preAuthId
                  : undefined;

        const preAuthId =
            existingPreAuthId ?? this.csrfTokenService.generatePreAuthId();

        this.cookieService.setCookie(
            res,
            getPreAuthCsrfCookieName(this.isProduction),
            preAuthId,
            buildPreAuthCsrfCookieOptions(
                this.preAuthCookieMaxAgeMs,
                this.isProduction
            )
        );

        const issued = this.csrfTokenService.issueToken({
            scope: "preauth",
            preAuthId,
        });

        res.status(200).json({
            success: true,
            csrfToken: issued.token,
            expiresInSeconds: issued.expiresInSeconds,
            scope: issued.scope,
        });
    };
}

