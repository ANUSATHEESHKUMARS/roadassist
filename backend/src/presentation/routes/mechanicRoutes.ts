import { Router } from "express";
import {
  auth,
  complaintController,
  mechanicApplicationController,
  uploadMediaController,
  mechanicEmergencyController,
  emergencyWorkflowController,
  mechanicBankController,
  mechanicDashboardController,
  walletDashboardController,
} from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { uploadComplaintEvidenceMiddleware } from "../middlewares/uploadComplaintEvidence.js";
import { uploadMedia } from "../middlewares/uploadMedia.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

const mechanicRouter = Router();

mechanicRouter.get(
  "/dashboard",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(mechanicDashboardController.getDashboard)
);

mechanicRouter.patch(
  "/draft",
  auth,
  asyncHandler(mechanicApplicationController.saveDraft)
);

mechanicRouter.post(
  "/submit",
  auth,
  asyncHandler(mechanicApplicationController.submitApplication)
);

mechanicRouter.get(
  "/my-application",
  auth,
  asyncHandler(mechanicApplicationController.getMyApplication)
);

mechanicRouter.get(
  "/my-application/documents/:documentType/view",
  auth,
  asyncHandler(mechanicApplicationController.getMyDocumentViewUrl)
);

mechanicRouter.post(
  "/media/upload",
  auth,
  authorizeRoles("user", "mechanic"),
  uploadMedia.single("file"),
  asyncHandler(uploadMediaController.handleMechanicUpload)
);

// ─── Mechanic Emergency Endpoints ───────────────────────────────────────────

mechanicRouter.get(
  "/availability",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(mechanicEmergencyController.getAvailability)
);

mechanicRouter.patch(
  "/availability",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(mechanicEmergencyController.updateAvailability)
);

mechanicRouter.get(
    "/emergency-requests/nearby",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicEmergencyController.getNearbyRequests)
);

mechanicRouter.get(
    "/emergency-requests/assigned",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicEmergencyController.getAssignedRequests)
);

mechanicRouter.get(
    "/emergency-requests/:id",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicEmergencyController.getAssignedRequest)
);

mechanicRouter.post(
    "/emergency-requests/:id/accept",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicEmergencyController.acceptRequest)
);

mechanicRouter.post(
    "/emergency-requests/:id/reject",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicEmergencyController.rejectRequest)
);

mechanicRouter.patch(
  "/emergency-requests/:id/start-travel",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(mechanicEmergencyController
    .startTravel
  )
)

mechanicRouter.patch(
  "/emergency-requests/:id/confirm-arrival",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(mechanicEmergencyController.confirmArrival)
)

mechanicRouter.post(
  "/emergency-requests/:id/inspection/start",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.startInspection)
);

mechanicRouter.post(
  "/emergency-requests/:id/inspection/complete",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.completeInspection)
);

mechanicRouter.post(
  "/emergency-requests/:id/estimates",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.submitEstimate)
);

mechanicRouter.post(
  "/emergency-requests/:id/repair/start",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.startRepair)
);

mechanicRouter.post(
  "/emergency-requests/:id/repair/progress",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.logRepairProgress)
);

mechanicRouter.post(
  "/emergency-requests/:id/repair/complete",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.completeRepair)
);

mechanicRouter.get(
  "/emergency-requests/:id/service-report",
  auth,
  authorizeRoles("mechanic"),
  asyncHandler(emergencyWorkflowController.getServiceReport)
);
mechanicRouter.patch(
    "/service-location",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(
        mechanicApplicationController.updateServiceLocation
    )
);

mechanicRouter.get(
    "/bank-details",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicBankController.getMyBankDetails)
);

mechanicRouter.post(
    "/bank-details",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicBankController.upsertMyBankDetails)
);

mechanicRouter.put(
    "/bank-details",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(mechanicBankController.upsertMyBankDetails)
);

mechanicRouter.get(
    "/wallet",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(walletDashboardController.getMechanicWallet)
);

mechanicRouter.get(
    "/wallet/transactions",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(walletDashboardController.getMechanicTransactions)
)

mechanicRouter.get(
    "/disciplinary-status",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(complaintController.getMechanicDisciplinaryStatus)
)

mechanicRouter.post(
    "/complaints/evidence",
    auth,
    authorizeRoles("mechanic"),
    uploadComplaintEvidenceMiddleware,
    asyncHandler(complaintController.uploadMechanicEvidence)
)

mechanicRouter.get(
    "/complaints",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(complaintController.getMechanicComplaints)
)

mechanicRouter.get(
    "/complaints/:id",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(complaintController.getMechanicComplaintDetails)
)

mechanicRouter.post(
    "/complaints/:id/respond",
    auth,
    authorizeRoles("mechanic"),
    asyncHandler(complaintController.submitMechanicResponse)
);

export default mechanicRouter;
