import { Router } from "express";
import { auth, userSubscriptionController } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

const userSubscriptionRouter = Router();

userSubscriptionRouter.get(
    "/plans",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.getActivePlans)
);

userSubscriptionRouter.get(
    "/me",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.getMySubscription)
);

userSubscriptionRouter.get(
    "/payments",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.getPaymentHistory)
);

userSubscriptionRouter.post(
    "/payment-order",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.createPaymentOrder)
);

userSubscriptionRouter.post(
    "/verify-payment",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.verifyPayment)
);

userSubscriptionRouter.post(
    "/check-payment-status",
    auth,
    authorizeRoles("user"),
    asyncHandler(userSubscriptionController.checkPaymentStatus)
);

export default userSubscriptionRouter;

