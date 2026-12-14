import { Router } from "express";
import { createVehicleController } from "../../di/container.js";
import { auth } from "../../di/container.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { authorizeRoles } from "../middlewares/authorizationMiddleware.js";
import { upload } from "../middlewares/upload.js";

const vehilceRouter = Router()

vehilceRouter.get('/getvehicles', auth, authorizeRoles("user"), asyncHandler(createVehicleController.getVehilce))

vehilceRouter.get('/:vehicleId', auth, authorizeRoles("user"), asyncHandler(createVehicleController.getVehicleusingById))

vehilceRouter.patch('/:vehicleId', auth, authorizeRoles("user"), upload.fields([
        { name: "vehicleImage", maxCount: 1 },
        { name: "insuranceCertificateImage", maxCount: 1 },
        { name: "pucCertificateImage", maxCount: 1 }
    ]), asyncHandler(createVehicleController.updateVehicleById))

vehilceRouter.delete('/:vehicleId', auth, authorizeRoles("user"), asyncHandler(createVehicleController.removeVehicleById))
vehilceRouter.post(
    "/create",
    auth,
    authorizeRoles("user"),
    upload.fields([
        { name: "vehicleImage", maxCount: 1 },
        { name: "insuranceCertificateImage", maxCount: 1 },
        { name: "pucCertificateImage", maxCount: 1 }
    ]),
    asyncHandler(createVehicleController.createVehilce)
);
export default vehilceRouter

