import { Router } from "express";
import {
    adminSubscriptionPlanController,
    auth,
    superAdminApplicationController,
    superAdminController,
    superAdminUserSubscriptionController,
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
    "/admins/stats",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getAdminStats)
);

superadminRouter.get(
    "/admins/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getAdminDetails)
);

superadminRouter.get(
    "/admins/:id/payments",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getAdminPayments)
);

superadminRouter.patch(
    "/admins/:id/suspend",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.suspendAdmin)
);

superadminRouter.patch(
    "/admins/:id/restore",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.restoreAdmin)
);

superadminRouter.get(
    "/subscription-payments",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getSubscriptionPayments)
);

superadminRouter.get(
    "/subscription-payments/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminController.getSubscriptionPaymentDetails)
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

superadminRouter.post(
    "/subscription-plans",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(adminSubscriptionPlanController.createPlan)
);

superadminRouter.get(
    "/subscription-plans",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(adminSubscriptionPlanController.getAllPlans)
);

superadminRouter.get(
    "/subscription-plans/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(adminSubscriptionPlanController.getPlanById)
);

superadminRouter.patch(
    "/subscription-plans/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(adminSubscriptionPlanController.updatePlan)
);

superadminRouter.patch(
    "/subscription-plans/:id/status",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(adminSubscriptionPlanController.updatePlanStatus)
);

// User Premium Subscription management routes
superadminRouter.post(
    "/user-subscription-plans",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.createPlan)
);

superadminRouter.get(
    "/user-subscription-plans",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.getAllPlans)
);

superadminRouter.patch(
    "/user-subscription-plans/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.updatePlan)
);

superadminRouter.patch(
    "/user-subscription-plans/:id/status",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.updatePlanStatus)
);

superadminRouter.get(
    "/user-subscriptions",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.getSubscribers)
);

superadminRouter.get(
    "/user-subscription-payments",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminUserSubscriptionController.getPayments)
);

superadminRouter.get(
    "/admin-applications",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.getApplications)
);

superadminRouter.get(
    "/admin-applications/stats",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.getStats)
);

superadminRouter.get(
    "/admin-applications/:id",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.getApplicationDetails)
);

superadminRouter.get(
    "/admin-applications/:id/history",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.getApplicationHistory)
);

superadminRouter.get(
    "/admin-applications/:id/document",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.getDocumentAccess)
);

superadminRouter.patch(
    "/admin-applications/:id/approve",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.approveApplication)
);

superadminRouter.patch(
    "/admin-applications/:id/reject",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.rejectApplication)
);

superadminRouter.patch(
    "/admin-applications/:id/identity-verification",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.verifyIdentityDocument)
);

superadminRouter.post(
    "/admin-applications/:id/document/rescan",
    auth,
    authorizeRoles("superadmin"),
    asyncHandler(superAdminApplicationController.rescanIdentityDocument)
);

export default superadminRouter;


