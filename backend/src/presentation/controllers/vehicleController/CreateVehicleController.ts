import { Request, Response } from "express";
import { ICreateVehicleController } from "../../interfaces/ICreateVehicleController.js";
import { VehicleDto } from "../../../application/dtos/vehicle.js";
import { ICreateVehicleUseCase } from "../../../application/interfaces/vehicle/ICreateVehicle.js";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import { IGetVehicleUseCase } from "../../../application/interfaces/vehicle/IGetVehicle.js";
import { IGetVehicleBYIdUseCase } from "../../../application/interfaces/vehicle/IGetvehicleByid.js";
import { UpdateVehicleDto } from "../../../application/dtos/updateVehicleDto.js";
import { IUpdateVehicelUseCase } from "../../../application/interfaces/vehicle/IUpdateVehicleUsecase.js";
import { IRemoveVehicleUseCase } from "../../../application/interfaces/vehicle/IRemoveVehicle.js";
import { CommonResponse } from "../../../shared/types/CommonResponse.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";

export class CreateVehicleController implements ICreateVehicleController {

   constructor(private createVehicleUseCase: ICreateVehicleUseCase,
      private getVehicleUseCase: IGetVehicleUseCase,
      private getvehiclebyIdUseCase: IGetVehicleBYIdUseCase,
      private updateVehicleUseCase: IUpdateVehicelUseCase,
      private removeVehicleUseCase: IRemoveVehicleUseCase) { }

   createVehilce = async (req: Request, res: Response): Promise<void> => {

      console.log("CONTROLLER REACHED");
      console.log("FILES:", req.files);
      const vehilceDto: VehicleDto = req.body;

      const userId = req.user?.userId;
      if (!userId) {
         throw new UnauthorizedError("Authentication required", "AUTHENTICATION_REQUIRED");
      }

      const files = req.files as {
         vehicleImage?: Express.Multer.File[];
         insuranceCertificateImage?: Express.Multer.File[];
         pucCertificateImage?: Express.Multer.File[];
      };

      const vehicle = await this.createVehicleUseCase.execute(
         vehilceDto,
         userId,
         {
            vehicleImage: files.vehicleImage?.[0],
            insuranceCertificateImage: files.insuranceCertificateImage?.[0],
            pucCertificateImage: files.pucCertificateImage?.[0]
         }
      );

      const response: CommonResponse<typeof vehicle> = {
         success: true,
         message: "Vehicle create succesfully",
         data: vehicle
      }
      res.status(HttpStatusCode.CREATED).json(response)
   };
   getVehilce = async (req: Request, res: Response): Promise<void> => {
      const userId = req.user?.userId;
      if (!userId) {
         throw new UnauthorizedError("Authentication required", "AUTHENTICATION_REQUIRED");
      }


      const findvehicle = await this.getVehicleUseCase.getVehicle(userId)
      res.status(HttpStatusCode.OK).json({
         succes: true,
         message: "your vehicles",
         vehicles: findvehicle
      })

   }

   getVehicleusingById = async (req: Request, res: Response): Promise<void> => {
      const userId = req.user?.userId;
      if (!userId) {
         throw new UnauthorizedError("Authentication required", "AUTHENTICATION_REQUIRED");
      }

      const vehicleId = String(req.params.vehicleId ?? "")
      const getvehiclebyId = await this.getvehiclebyIdUseCase.getVehicleById(vehicleId, userId)
      console.log("succes ayiii", getvehiclebyId)
      res.status(HttpStatusCode.OK).json({
         succes: true,
         getvehiclebyId
      })
   }

   updateVehicleById = async (req: Request, res: Response): Promise<void> => {
      const vehicleId = String(req.params.vehicleId ?? "")
      const userId = req.user?.userId
      if (!userId) {
         throw new UnauthorizedError("Authentication required", "AUTHENTICATION_REQUIRED");
      }
      const dataToUpdate: UpdateVehicleDto = req.body

      const files = req.files as {
         vehicleImage?: Express.Multer.File[];
         insuranceCertificateImage?: Express.Multer.File[];
         pucCertificateImage?: Express.Multer.File[];
      };
      const change = await this.updateVehicleUseCase.updateVehicele(vehicleId,
         userId,
         dataToUpdate,
         {
            vehicleImage: files.vehicleImage?.[0],
            insuranceCertificateImage: files.insuranceCertificateImage?.[0],
            pucCertificateImage: files.pucCertificateImage?.[0]
         }
      )
      res.status(HttpStatusCode.OK).json({
         message: "vehicle details updated",
         succes: true,
         data: change
      })
   }
   removeVehicleById = async (req: Request, res: Response): Promise<void> => {
      const userId = req.user?.userId;
      if (!userId) {
         throw new UnauthorizedError("Authentication required", "AUTHENTICATION_REQUIRED");
      }
      const vehicleId = String(req.params.vehicleId ?? "")
      const deletevehicle = await this.removeVehicleUseCase.deleteById(vehicleId, userId)
        const response: CommonResponse<typeof deletevehicle> = {
      success: true,
      message: "Vehicle removed successfully",
      data: deletevehicle,
    };

    res.status(HttpStatusCode.OK).json(response);
  
   }
}


