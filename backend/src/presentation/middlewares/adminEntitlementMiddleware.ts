import type { NextFunction, Request, Response } from "express";
import type { IAdminSubscriptionEntitlementService } from "../../application/interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import type { ISocketSessionInvalidator } from "../../application/interfaces/ISocketSessionInvalidator.js";
import { UnauthorizedError } from "../../shared/errors/UnauthorizedError.js";

/**
 * Enforces active paid subscription or explicit grandfathering entitlement
 * strictly when the authenticated caller is acting in `activeRole === "admin"`.
 * Leaves `user`, `mechanic`, and `superadmin` active roles untouched on shared routes.
 */
export const adminEntitlementMiddleware = (
    entitlementService: IAdminSubscriptionEntitlementService,
    socketSessionInvalidator?: ISocketSessionInvalidator
) => {
    return async (
        req: Request,
        _res: Response,
        next: NextFunction
    ): Promise<void> => {
        if (!req.user?.userId) {
            next(
                new UnauthorizedError(
                    "Authentication required",
                    "AUTHENTICATION_REQUIRED"
                )
            );
            return;
        }

        if (req.user.activeRole !== "admin") {
            next();
            return;
        }

        try {
            await entitlementService.assertAdminEntitlement(req.user.userId);
            next();
        } catch (error: unknown) {
            socketSessionInvalidator?.revokeAdminAccess(req.user.userId);
            next(error);
        }
    };
};
