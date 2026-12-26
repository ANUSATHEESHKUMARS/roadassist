
import { Request, Response } from "express";

import { CommonResponse } from "../../../shared/types/CommonResponse.ts";

import { SaveMechanicApplicationDraftDto } from "../../../application/dtos/mechanic/SavemechanicApplicationDraftDto.ts";

import { ISubmitMechanicApplicationUseCase } from "../../../application/interfaces/mechanic/ISubmitMechanicApplicationUseCase.ts";

import { ISaveMechanicApplicationDraftUseCase } from "../../../application/interfaces/mechanic/ISaveMechanicApplicationDraftUseCase.ts";

import { IGetMyMechanicApplicationUseCase } from "../../../application/interfaces/mechanic/IGetMyMechanicApplicationUseCase.ts";
import type { IGetMechanicApplicationDocumentUrlUseCase } from "../../../application/interfaces/mechanic/IGetMechanicApplicationDocumentUrlUseCase.ts";

import { MechanicApplicationMapper } from "../../../application/mappers/MechanicApplicationMapper.ts";
import type { MechanicCategoryLookupService } from "../../../application/services/MechanicCategoryLookupService.ts";

import { HttpStatusCode } from "../../../application/enum/httpCodes.js";

import { IUpdateMechanicServiceLocationUseCase } from "../../../domain/repositories/mechanic/IUpdateMechanicServiceLoatonUseCase.ts";

import { UpdateMechanicServiceLocationDto } from "../../../application/dtos/mechanic/UpdateMechanicservicelocationDto.ts";


export class MechanicApplicationController {

    constructor(
        private readonly saveMechanicDraftUseCase: ISaveMechanicApplicationDraftUseCase,

        private readonly submitMechanicApplicationUseCase: ISubmitMechanicApplicationUseCase,

        private readonly getMyMechanicApplicationUseCase: IGetMyMechanicApplicationUseCase,

        private readonly updateMechanicServiceLocationUseCase: IUpdateMechanicServiceLocationUseCase,

        private readonly categoryLookupService?: MechanicCategoryLookupService,

        private readonly getMechanicApplicationDocumentUrlUseCase?: IGetMechanicApplicationDocumentUrlUseCase
    ) { }


    saveDraft = async (req: Request, res: Response): Promise<void> => {

        const userId = req.user?.userId;

        if (!userId) {
            const response: CommonResponse = {
                success: false,
                message: "Authentication required"
            };

            res.status(HttpStatusCode.UNAUTHORIZED).json(response);
            return;
        }

        const dto = req.body as SaveMechanicApplicationDraftDto;

        const [application, categoryMap] = await Promise.all([
            this.saveMechanicDraftUseCase.execute(userId, dto),
            this.categoryLookupService
                ? this.categoryLookupService.getLookupMap()
                : Promise.resolve(undefined),
        ]);

        const mapped = MechanicApplicationMapper.toResponse(application, {
            categoryMap,
            includeFileKeys: true,
        });

        const response: CommonResponse<typeof mapped> = {
            success: true,
            message: "Mechanic application draft saved successfully",
            data: mapped
        };

        res.status(HttpStatusCode.OK).json(response);
    };


    submitApplication = async (req: Request, res: Response): Promise<void> => {

        const userId = req.user?.userId;

        if (!userId) {
            const response: CommonResponse = {
                success: false,
                message: "Authentication required"
            };

            res.status(HttpStatusCode.UNAUTHORIZED).json(response);
            return;
        }

        const [application, categoryMap] = await Promise.all([
            this.submitMechanicApplicationUseCase.execute(userId),
            this.categoryLookupService
                ? this.categoryLookupService.getLookupMap()
                : Promise.resolve(undefined),
        ]);

        const mapped = MechanicApplicationMapper.toResponse(application, {
            categoryMap,
            includeFileKeys: true,
        });

        const response: CommonResponse<typeof mapped> = {
            success: true,
            message: "Mechanic application submitted successfully",
            data: mapped
        };

        res.status(HttpStatusCode.OK).json(response);
    };


    getMyApplication = async (req: Request, res: Response): Promise<void> => {

        const userId = req.user?.userId;

        if (!userId) {
            const response: CommonResponse = {
                success: false,
                message: "Authentication required"
            };

            res.status(HttpStatusCode.UNAUTHORIZED).json(response);
            return;
        }

        const application =
            await this.getMyMechanicApplicationUseCase.execute(userId);

        if (!application) {
            const response: CommonResponse = {
                success: true,
                message: "No mechanic application found",
                data: null
            };

            res.status(HttpStatusCode.OK).json(response);
            return;
        }

        const categoryMap = this.categoryLookupService
            ? await this.categoryLookupService.getLookupMap()
            : undefined;

        const response: CommonResponse<ReturnType<typeof MechanicApplicationMapper.toResponse>> = {
            success: true,
            message: "Mechanic application retrieved successfully",
            data: MechanicApplicationMapper.toResponse(application, {
                categoryMap,
                includeFileKeys: true,
            })
        };

        res.status(HttpStatusCode.OK).json(response);
    };

    getMyDocumentViewUrl = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            res.status(HttpStatusCode.UNAUTHORIZED).json({
                success: false,
                message: "Authentication required",
            });
            return;
        }

        if (!this.getMechanicApplicationDocumentUrlUseCase) {
            res.status(HttpStatusCode.INTERNAL_SERVER).json({
                success: false,
                message: "Document viewer service unavailable",
            });
            return;
        }

        const documentType = req.params.documentType;
        if (typeof documentType !== "string" || !documentType.trim()) {
            res.status(HttpStatusCode.BAD_REQUEST).json({
                success: false,
                message: "Valid document type is required",
            });
            return;
        }

        const data =
            await this.getMechanicApplicationDocumentUrlUseCase.executeForApplicant(
                userId,
                documentType
            );

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Document preview URL generated successfully",
            data,
        });
    };


    updateServiceLocation = async (req: Request, res: Response): Promise<void> => {

        const userId = req.user?.userId;

        if (!userId) {
            const response: CommonResponse = {
                success: false,
                message: "Authentication required"
            };

            res.status(HttpStatusCode.UNAUTHORIZED).json(response);
            return;
        }

        const dto = req.body as UpdateMechanicServiceLocationDto;

        const application =
            await this.updateMechanicServiceLocationUseCase.execute(
                userId,
                dto
            );

        const categoryMap = this.categoryLookupService
            ? await this.categoryLookupService.getLookupMap()
            : undefined;

        const response: CommonResponse<ReturnType<typeof MechanicApplicationMapper.toResponse>> = {
            success: true,
            message: "Service location updated successfully",
            data: MechanicApplicationMapper.toResponse(application, {
                categoryMap,
                includeFileKeys: true,
            })
        };

        res.status(HttpStatusCode.OK).json(response);
    };
}
