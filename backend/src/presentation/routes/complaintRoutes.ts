import { Router } from "express";
import { auth, complaintController } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";
import { uploadComplaintEvidenceMiddleware } from "../middlewares/uploadComplaintEvidence.js";

const complaintRouter = Router();

complaintRouter.post(
    "/evidence",
    auth,
    authorizeRoles("user"),
    uploadComplaintEvidenceMiddleware,
    asyncHandler(complaintController.uploadCustomerEvidence)
);

complaintRouter.post(
    "/",
    auth,
    authorizeRoles("user"),
    asyncHandler(complaintController.createComplaint)
);

complaintRouter.get(
    "/my",
    auth,
    authorizeRoles("user"),
    asyncHandler(complaintController.getMyComplaints)
);

complaintRouter.get(
    "/:id",
    auth,
    authorizeRoles("user"),
    asyncHandler(complaintController.getMyComplaintDetails)
);

export default complaintRouter;

