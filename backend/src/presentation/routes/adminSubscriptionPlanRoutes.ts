import { Router } from "express";
import {
    adminSubscriptionController,
    adminSubscriptionPlanController,
    auth,
} from "../../di/container.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";

const adminSubscriptionPlanRouter = Router();

adminSubscriptionPlanRouter.get(
    "/plans",
    auth,
    asyncHandler(adminSubscriptionPlanController.getActivePlans)
);

adminSubscriptionPlanRouter.get(
    "/me",
    auth,
    asyncHandler(adminSubscriptionController.getMySubscription)
);

adminSubscriptionPlanRouter.get(
    "/payments",
    auth,
    asyncHandler(adminSubscriptionController.getPaymentHistory)
);

adminSubscriptionPlanRouter.post(
    "/payment-order",
    auth,
    authorizeRoles("user"),
    asyncHandler(adminSubscriptionController.createPaymentOrder)
);

adminSubscriptionPlanRouter.post(
    "/renewal-order",
    auth,
    authorizeRoles("user", "admin"),
    asyncHandler(adminSubscriptionController.createRenewalOrder)
);

adminSubscriptionPlanRouter.post(
    "/verify-payment",
    auth,
    authorizeRoles("user", "admin"),
    asyncHandler(adminSubscriptionController.verifyPayment)
);

adminSubscriptionPlanRouter.post(
    "/check-payment-status",
    auth,
    authorizeRoles("user", "admin"),
    asyncHandler(adminSubscriptionController.checkPaymentStatus)
);

export default adminSubscriptionPlanRouter;

