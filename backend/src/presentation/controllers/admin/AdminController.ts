import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import { IBlockUserUseCase } from "../../../application/interfaces/admin/IBlockUserUseCase.ts";
import { IGetUserUseCase } from "../../../application/interfaces/admin/IGetUserUseCase.ts";
import { IUnblockUserUseCase } from "../../../application/interfaces/admin/IUnblockuserUseCase.ts";
import { IApproveMechanicApplicationUseCase } from "../../../application/interfaces/IApproveMechanicApplicationUseCase.ts";
import { IRejectMechanicApplictionUseCase } from "../../../application/interfaces/IRejectMechanicApplicaitonUseCase.ts";
import { IGetMechanicApplicationUseCase } from "../../../application/interfaces/mechanic/IGetMechanicApplicationUseCase.ts";
import { MechanicApplicationMapper } from "../../../application/mappers/MechanicApplicationMapper.ts";
import type { MechanicCategoryLookupService } from "../../../application/services/MechanicCategoryLookupService.ts";
import { MechanicApplicationStatus } from "../../../domain/User/entities/MechanicApplication.ts";
import { CommonResponse } from "../../../shared/types/CommonResponse.ts";
import { IAdminUserController } from "../../interfaces/admin/IAdminController.ts";
import { Request, Response } from "express";

const VALID_STATUSES: MechanicApplicationStatus[] = [
   "incomplete",
   "pending",
   "under_review",
   "changes_requested",
   "approved",
   "rejected",
]
export class AdminController implements IAdminUserController {

   constructor(private getUserUseCase: IGetUserUseCase,
      private getMechanicApplicationUseCase: IGetMechanicApplicationUseCase,
      private blockUserUseCase: IBlockUserUseCase,
      private unblockUserUseCase: IUnblockUserUseCase,
      private approveMechanicApplicationUseCase: IApproveMechanicApplicationUseCase,
      private rejectMechanicApplicationUseCases: IRejectMechanicApplictionUseCase,
      private readonly categoryLookupService?: MechanicCategoryLookupService
   ) { }

   getUsers = async (req: Request, res: Response): Promise<void> => {
      const search = typeof req.query.search === "string" ? req.query.search : undefined
      const page = typeof req.query.page === "string" ? Number(req.query.page) : 1
      const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 10
      const rawStatus = typeof req.query.status === "string" ? req.query.status.trim() : undefined
      const rawProvider = typeof req.query.authProvider === "string" ? req.query.authProvider.trim() : undefined

      const status =
         rawStatus === "active" || rawStatus === "blocked"
            ? rawStatus
            : undefined
      const authProvider =
         rawProvider === "LOCAL" || rawProvider === "GOOGLE"
            ? rawProvider
            : undefined

      const result = await this.getUserUseCase.execute(
         search,
         page,
         limit,
         {
            ...(status ? { status } : {}),
            ...(authProvider ? { authProvider } : {}),
         }
      );
      res.status(HttpStatusCode.OK).json({
         success: true,
         data: result.users,
         stats: result.stats,
         pagination: result.pagination
      })
   }
   getMechanicApplication = async (req: Request, res: Response): Promise<void> => {
      const requestedStatus = req.query.status ?? "pending"
      if (typeof requestedStatus !== "string" ||
         !VALID_STATUSES.includes(requestedStatus as MechanicApplicationStatus)
      ) {
         const response: CommonResponse = {
            success: false,
            message: "Invalid mechanic application status"
         }
         res.status(HttpStatusCode.BAD_REQUEST).json(response)
         return
      }
      const status = requestedStatus as MechanicApplicationStatus;
      const [application, categoryMap] = await Promise.all([
         this.getMechanicApplicationUseCase.execute(status),
         this.categoryLookupService
            ? this.categoryLookupService.getLookupMap()
            : Promise.resolve(undefined),
      ]);

      const response: CommonResponse<ReturnType<typeof MechanicApplicationMapper.toResponse>[]> = {
         success: true,
         message: "Mechanic application retrieved succesfully",
         data: application.map(
            (item) => MechanicApplicationMapper.toResponse(item, {
               categoryMap,
               includeFileKeys: false,
            })
         ),
      }
      res.status(HttpStatusCode.OK).json(response)
   }

   blockUser = async (req: Request, res: Response): Promise<void> => {
      const actorId = req.user?.userId
      const actorRole = req.user?.activeRole
      if (!actorId || !actorRole) {
         res.status(HttpStatusCode.UNAUTHORIZED).json({
            success: false,
            message: "Authentication required"
         })
         return
      }
      const { userId } = req.params
      if (typeof userId !== 'string' || !userId.trim()) {
         const response: CommonResponse = {
            success: false,
            message: "user Id is  required"
         }
         res.status(HttpStatusCode.BAD_REQUEST).json(response)
         return
      }
      const user = await this.blockUserUseCase.execute(userId, {
         userId: actorId,
         activeRole: actorRole,
      })
      const response: CommonResponse<typeof user> = {
         success: true,
         message: "User blocked Successfullyy",
         data: user
      }
      res.status(HttpStatusCode.OK).json(response)
   }

   unblockUser = async (req: Request, res: Response): Promise<void> => {
      const actorId = req.user?.userId
      const actorRole = req.user?.activeRole
      if (!actorId || !actorRole) {
         res.status(HttpStatusCode.UNAUTHORIZED).json({
            success: false,
            message: "Authentication required"
         })
         return
      }
      const { userId } = req.params
      if (typeof userId !== "string" || !userId.trim()) {
         const response: CommonResponse = {
            success: false,
            message: "User Id is required"
         }
         res.status(HttpStatusCode.BAD_REQUEST).json(response)
         return
      }

      const user = await this.unblockUserUseCase.execute(userId, {
         userId: actorId,
         activeRole: actorRole,
      })

      const response: CommonResponse<typeof user> = {
         success: true,
         message: "User Unblocked succesfully",
         data: user
      }
      res.status(HttpStatusCode.OK).json(response)
   }

   approveMechanicApplication = async (
      req: Request,
      res: Response
   ): Promise<void> => {
      const applicationId = req.params.applicationId;
      if (typeof applicationId !== "string" || !applicationId.trim()) {
         const response: CommonResponse = {
            success: false,
            message: "Valid application Id is required"
         }
         res.status(HttpStatusCode.BAD_REQUEST).json(response)
         return
      }
      const adminId = req.user?.userId;

      if (!adminId) {

         const response: CommonResponse = {
            success: false,
            message: "Authentication required"
         }
         res.status(HttpStatusCode.UNAUTHORIZED).json(response)
         return;
      }


      const application =
         await this.approveMechanicApplicationUseCase.execute(
            applicationId,
            adminId
         );

      const categoryMap = this.categoryLookupService
         ? await this.categoryLookupService.getLookupMap()
         : undefined;

      const response: CommonResponse<ReturnType<typeof MechanicApplicationMapper.toResponse>> = {
         success: true,
         message: "Mechanic application approved successfully",
         data: MechanicApplicationMapper.toResponse(application, {
            categoryMap,
            includeFileKeys: false,
         })
      }
      res.status(HttpStatusCode.OK).json(response)
   };

   rejectMechanicApplication = async (
      req: Request,
      res: Response
   ): Promise<void> => {
      const applicationId = req.params.applicationId;
      if (typeof applicationId !== "string" || !applicationId.trim()) {

         const response: CommonResponse = {
            success: false,
            message: "Application ID is required"
         }
         res.status(HttpStatusCode.BAD_REQUEST).json(response)
         return;
      }
      const adminId = req.user?.userId;

      const { reason } = req.body as { reason?: string };

      if (!adminId) {
         res.status(HttpStatusCode.UNAUTHORIZED).json({
            success: false,
            message: "Authentication required"
         });
         return;
      }

      if (typeof reason !== "string" || !reason.trim()) {
         res.status(HttpStatusCode.BAD_REQUEST).json({
            success: false,
            message: "Rejection reason is required"
         });
         return;
      }

      const application =
         await this.rejectMechanicApplicationUseCases.execute(
            applicationId,
            adminId,
            reason
         );

      const categoryMap = this.categoryLookupService
         ? await this.categoryLookupService.getLookupMap()
         : undefined;

      const response: CommonResponse<ReturnType<typeof MechanicApplicationMapper.toResponse>> = {
         success: true,
         message: "Mechanic application rejected successfully",
         data: MechanicApplicationMapper.toResponse(application, {
            categoryMap,
            includeFileKeys: false,
         })
      }
      res.status(HttpStatusCode.OK).json(response)
   };
}


