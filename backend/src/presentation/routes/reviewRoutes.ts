import { Router, type RequestHandler } from "express";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import type { CustomerReviewController } from "../controllers/review/CustomerReviewController.js";
import type { MechanicReviewController } from "../controllers/review/MechanicReviewController.js";
import type { ReviewReportController } from "../controllers/review/ReviewReportController.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

export function createReviewRouter(
    controller: CustomerReviewController,
    authMiddlewareHandler: RequestHandler,
    adminEntitlementHandler: RequestHandler,
    mechanicController?: MechanicReviewController,
    reportController?: ReviewReportController
): Router {
    const router = Router();

    if (mechanicController) {
        router.get(
            "/mechanic/dashboard",
            authMiddlewareHandler,
            authorizeRoles("mechanic"),
            asyncHandler(mechanicController.getDashboard)
        );

        router.get(
            "/mechanic/my-reviews",
            authMiddlewareHandler,
            authorizeRoles("mechanic"),
            asyncHandler(mechanicController.getOwnReviews)
        );
    }

    if (reportController) {
        router.get(
            "/my-reports",
            authMiddlewareHandler,
            authorizeRoles("user", "mechanic"),
            asyncHandler(reportController.getMyReports)
        );
    }

    router.get(
        "/services/:serviceType/:serviceId/eligibility",
        authMiddlewareHandler,
        authorizeRoles("user"),
        asyncHandler(controller.getServiceEligibility)
    );

    router.get(
        "/mechanics/:mechanicId",
        authMiddlewareHandler,
        authorizeRoles("user", "mechanic", "admin"),
        adminEntitlementHandler,
        asyncHandler(controller.getPublishedMechanicReviews)
    );

    router.post(
        "/",
        authMiddlewareHandler,
        authorizeRoles("user"),
        asyncHandler(controller.submitReview)
    );

    if (reportController) {
        router.post(
            "/:reviewId/report",
            authMiddlewareHandler,
            authorizeRoles("user", "mechanic"),
            asyncHandler(reportController.submitReport)
        );
    }

    router.patch(
        "/:reviewId",
        authMiddlewareHandler,
        authorizeRoles("user"),
        asyncHandler(controller.editReview)
    );

    return router;
}
