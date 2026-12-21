import { Router } from "express";
import { adminBankController, adminController, adminDashboardController, adminEntitlement, adminJobController, adminReviewController, auth, complaintController, mechaniccategoryController, reviewMechanicDocumentController, reviewMechanicSpecializationController, uploadMediaController, walletDashboardController } from "../../di/container.js";
import { createAdminReviewRouter } from "./adminReviewRoutes.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { uploadPublicMediaMiddleware } from "../middlewares/uploadPublicMedia.js";

const adminRouter = Router()

adminRouter.get("/dashboard", auth, authorizeRoles("admin"), adminEntitlement, asyncHandler(adminDashboardController.getDashboard))

adminRouter.get("/users", auth, authorizeRoles("admin"), adminEntitlement, asyncHandler(adminController.getUsers))

adminRouter.patch('/user/:userId/block', auth, authorizeRoles('admin'), adminEntitlement, asyncHandler(adminController.blockUser))

adminRouter.patch("/user/:userId/unblock", auth, authorizeRoles('admin'), adminEntitlement, asyncHandler(adminController.unblockUser))

adminRouter.get('/media/placements', auth, authorizeRoles('admin'), adminEntitlement, asyncHandler(uploadMediaController.handleGetPlacements))

adminRouter.post('/media/upload', auth, authorizeRoles('admin'), adminEntitlement, uploadPublicMediaMiddleware, asyncHandler(uploadMediaController.handle))

adminRouter.get('/media', auth, authorizeRoles('admin'), adminEntitlement, asyncHandler(uploadMediaController.handleGet))

adminRouter.patch('/media/:id', auth, authorizeRoles('admin'), adminEntitlement, asyncHandler(uploadMediaController.handleUpdate))

adminRouter.put('/media/:id/replace', auth, authorizeRoles('admin'), adminEntitlement, uploadPublicMediaMiddleware, asyncHandler(uploadMediaController.handleReplace))

adminRouter.delete('/media/:id', auth, authorizeRoles("admin"), adminEntitlement, asyncHandler(uploadMediaController.handleDelete))

adminRouter.get('/mechanic-applications', auth, authorizeRoles("admin"), adminEntitlement, asyncHandler(adminController.getMechanicApplication))

adminRouter.patch(
    "/mechanic-applications/:applicationId/approve",
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminController.approveMechanicApplication)
);

adminRouter.patch(
    "/mechanic-applications/:applicationId/reject",
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminController.rejectMechanicApplication)
);

adminRouter.patch("/mechanic-applications/:applicationId/categories/:categoryId/subcategories/:subcategoryId/review",
    auth,
    authorizeRoles('admin'),
    adminEntitlement,
    asyncHandler(reviewMechanicSpecializationController.execute)
)

adminRouter.get(
    "/mechanic-applications/:applicationId/documents/:documentType/view",
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(reviewMechanicDocumentController.getDocumentViewUrl)
)

adminRouter.patch(
    "/mechanic-applications/:applicationId/documents/:documentType/review",
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(reviewMechanicDocumentController.reviewDocument)
)

adminRouter.post("/mechanic-categories", auth , authorizeRoles('admin'), adminEntitlement, asyncHandler(mechaniccategoryController.execute))

adminRouter.get('/mechanic-categories',auth, asyncHandler(mechaniccategoryController.getAll))

adminRouter.put('/mechanic-categories/:id', auth , authorizeRoles("admin"), adminEntitlement, asyncHandler(mechaniccategoryController.update))

adminRouter.patch('/mechanic-categories/:id/status', auth, authorizeRoles("admin"), adminEntitlement, asyncHandler(mechaniccategoryController.updateStatus))

adminRouter.get(
    '/bank-verifications',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.listSubmissions)
)

adminRouter.get(
    '/bank-verifications/:bankAccountId',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.getSubmissionDetails)
)

adminRouter.get(
    '/bank-verifications/:bankAccountId/history',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.getVerificationHistory)
)

adminRouter.patch(
    '/bank-verifications/:bankAccountId/approve',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.approveSubmission)
)

adminRouter.patch(
    '/bank-verifications/:bankAccountId/reject',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.rejectSubmission)
)

adminRouter.patch(
    '/bank-verifications/:bankAccountId/request-corrections',
    auth,
    authorizeRoles("admin", "superadmin"),
    adminEntitlement,
    asyncHandler(adminBankController.requestCorrections)
)

adminRouter.get(
    '/commissions/wallet',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(walletDashboardController.getAdminCommissionWallet)
)

adminRouter.get(
    '/commissions/wallet/transactions',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(walletDashboardController.getAdminCommissionTransactions)
)

adminRouter.get(
    '/jobs/stats',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminJobController.getStats)
)

adminRouter.get(
    '/jobs/emergency/:requestId/service-report',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminJobController.getEmergencyServiceReport)
)

adminRouter.get(
    '/jobs/emergency/:requestId/live-location',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminJobController.getEmergencyLiveLocation)
)

adminRouter.get(
    '/jobs/:jobType/:jobId',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminJobController.getJobDetails)
)

adminRouter.get(
    '/jobs',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(adminJobController.listJobs)
)

adminRouter.use(
    '/reviews',
    createAdminReviewRouter(adminReviewController, auth, adminEntitlement)
);

adminRouter.get(
    '/complaints',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(complaintController.getAdminComplaints)
);

adminRouter.get(
    '/complaints/:id',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(complaintController.getAdminComplaintDetails)
);

adminRouter.patch(
    '/complaints/:id/review',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(complaintController.claimComplaintInvestigation)
);

adminRouter.patch(
    '/complaints/:id/request-response',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(complaintController.requestMechanicResponse)
);

adminRouter.patch(
    '/complaints/:id/resolve',
    auth,
    authorizeRoles("admin"),
    adminEntitlement,
    asyncHandler(complaintController.resolveComplaint)
);

export default adminRouter

