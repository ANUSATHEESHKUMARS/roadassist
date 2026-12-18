import { Router, type RequestHandler } from "express";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import type { AdminReviewController } from "../controllers/review/AdminReviewController.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

export function createAdminReviewRouter(
    controller: AdminReviewController,
    authMiddlewareHandler: RequestHandler,
    adminEntitlementHandler: RequestHandler
): Router {
    const router = Router();

    const adminOnly = [
        authMiddlewareHandler,
        authorizeRoles("admin"),
        adminEntitlementHandler,
    ];

    // Static / prefixed routes must come before /:reviewId
    router.get(
        "/statistics",
        ...adminOnly,
        asyncHandler(controller.getStatistics)
    );

    router.get("/reports", ...adminOnly, asyncHandler(controller.listReports));

    router.patch(
        "/reports/:reportId/dismiss",
        ...adminOnly,
        asyncHandler(controller.dismissReport)
    );

    router.patch(
        "/reports/:reportId/resolve",
        ...adminOnly,
        asyncHandler(controller.resolveReport)
    );

    router.get(
        "/:reviewId/moderation-history",
        ...adminOnly,
        asyncHandler(controller.getModerationHistory)
    );

    router.patch(
        "/:reviewId/hide",
        ...adminOnly,
        asyncHandler(controller.hideReview)
    );

    router.patch(
        "/:reviewId/restore",
        ...adminOnly,
        asyncHandler(controller.restoreReview)
    );

    router.get(
        "/:reviewId",
        ...adminOnly,
        asyncHandler(controller.getReviewDetails)
    );

    router.get("/", ...adminOnly, asyncHandler(controller.listReviews));

    return router;
}

