import { Router } from "express";
import { auth, userDashboardController } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

const userDashboardRouter = Router();

userDashboardRouter.get(
    "/dashboard",
    auth,
    authorizeRoles("user"),
    asyncHandler(userDashboardController.getDashboard)
);

export default userDashboardRouter;

