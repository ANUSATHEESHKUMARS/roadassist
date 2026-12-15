import { Router } from "express";
import { auth, vehicleAssistantController } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";

const vehicleAssistantRouter = Router();

vehicleAssistantRouter.post(
    "/vehicle-assistant",
    auth,
    authorizeRoles("user"),
    asyncHandler(vehicleAssistantController.analyzeProblem)
);

export default vehicleAssistantRouter;

