import { Router } from "express";
import { createVehicleController, auth } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";
import { uploadVehicleFilesMiddleware } from "../middlewares/upload.js";

const vehilceRouter = Router()

vehilceRouter.get('/getvehicles', auth, authorizeRoles("user"), asyncHandler(createVehicleController.getVehilce))

vehilceRouter.get('/:vehicleId', auth, authorizeRoles("user"), asyncHandler(createVehicleController.getVehicleusingById))

vehilceRouter.patch('/:vehicleId', auth, authorizeRoles("user"), uploadVehicleFilesMiddleware, asyncHandler(createVehicleController.updateVehicleById))

vehilceRouter.delete('/:vehicleId', auth, authorizeRoles("user"), asyncHandler(createVehicleController.removeVehicleById))
vehilceRouter.post(
    "/create",
    auth,
    authorizeRoles("user"),
    uploadVehicleFilesMiddleware,
    asyncHandler(createVehicleController.createVehilce)
);
export default vehilceRouter

