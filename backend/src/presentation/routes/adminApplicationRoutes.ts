import { Router } from "express";
import { adminApplicationController, auth } from "../../di/container.ts";
import { asyncHandler } from "../../shared/helper/asyncHandler.ts";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.ts";
import { uploadAdminIdentityDocumentMiddleware } from "../middlewares/uploadAdminIdentityDocument.ts";

const adminApplicationRouter = Router();

adminApplicationRouter.post(
    "/documents",
    auth,
    authorizeRoles("user"),
    uploadAdminIdentityDocumentMiddleware,
    asyncHandler(adminApplicationController.uploadDocument)
);

adminApplicationRouter.get(
    "/documents/:id/access",
    auth,
    asyncHandler(adminApplicationController.getDocumentAccessUrl)
);

adminApplicationRouter.post(
    "/",
    auth,
    authorizeRoles("user"),
    asyncHandler(adminApplicationController.submitApplication)
);

adminApplicationRouter.get(
    "/config",
    auth,
    asyncHandler(adminApplicationController.getApplicationConfig)
);

adminApplicationRouter.get(
    "/me",
    auth,
    asyncHandler(adminApplicationController.getMyApplication)
);

adminApplicationRouter.get(
    "/history",
    auth,
    asyncHandler(adminApplicationController.getApplicationHistory)
);

adminApplicationRouter.patch(
    "/:id/withdraw",
    auth,
    asyncHandler(adminApplicationController.withdrawApplication)
);

export default adminApplicationRouter;

