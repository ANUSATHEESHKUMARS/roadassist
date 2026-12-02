import { Router } from "express";
import {
    auth,
    superAdminController,
    walletDashboardController,
} from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

const superadminRouter = Router();

superadminRouter.get(
    "/admins",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getAdmins)
);

superadminRouter.get(
    "/platform-revenue/wallet",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(walletDashboardController.getSuperAdminRevenueWallet)
);

superadminRouter.get(
    "/platform-revenue/wallet/transactions",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(walletDashboardController.getSuperAdminRevenueTransactions)
);

export default superadminRouter;


