import type { Request, Response } from "express";
import type { MechanicDocumentReviewDecision } from "../../../application/dtos/admin/ReviewMechanicDocumentDto.js";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type { IReviewMechanicDocumentUseCase } from "../../../application/interfaces/admin/IReviewMechanicDocumentUseCase.js";
import type {
    IGetMechanicApplicationDocumentUrlUseCase,
    MechanicApplicationDocumentViewDto,
} from "../../../application/interfaces/mechanic/IGetMechanicApplicationDocumentUrlUseCase.js";
import { MechanicApplicationMapper } from "../../../application/mappers/MechanicApplicationMapper.js";
import type { MechanicCategoryLookupService } from "../../../application/services/MechanicCategoryLookupService.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

export class ReviewMechanicDocumentController {
    constructor(
        private readonly reviewMechanicDocumentUseCase: IReviewMechanicDocumentUseCase,
        private readonly getMechanicApplicationDocumentUrlUseCase: IGetMechanicApplicationDocumentUrlUseCase,
        private readonly categoryLookupService?: MechanicCategoryLookupService
    ) {}

    reviewDocument = async (req: Request, res: Response): Promise<void> => {
        const applicationId = req.params.applicationId;
        const documentType = req.params.documentType;

        if (
            typeof applicationId !== "string" ||
            typeof documentType !== "string" ||
            !applicationId.trim() ||
            !documentType.trim()
        ) {
            res.status(HttpStatusCode.BAD_REQUEST).json({
                success: false,
                message: "Valid application ID and document type are required",
            });
            return;
        }

        const adminId = req.user?.userId;
        if (!adminId) {
            res.status(HttpStatusCode.UNAUTHORIZED).json({
                success: false,
                message: "Admin authentication required",
            });
            return;
        }

        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            res.status(HttpStatusCode.BAD_REQUEST).json({
                success: false,
                message: "Invalid request body",
            });
            return;
        }

        const { decision, rejectionReason } = req.body as {
            decision: MechanicDocumentReviewDecision;
            rejectionReason?: string;
        };

        const updatedApplication =
            await this.reviewMechanicDocumentUseCase.execute(
                applicationId,
                documentType,
                adminId,
                {
                    decision,
                    ...(rejectionReason !== undefined && { rejectionReason }),
                }
            );

        const categoryMap = this.categoryLookupService
            ? await this.categoryLookupService.getLookupMap()
            : undefined;

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: `Document ${decision === "rejected" ? "rejected" : "verified"} successfully`,
            data: MechanicApplicationMapper.toResponse(updatedApplication, {
                categoryMap,
                includeFileKeys: false,
            }),
        });
    };

    getDocumentViewUrl = async (req: Request, res: Response): Promise<void> => {
        const applicationId = req.params.applicationId;
        const documentType = req.params.documentType;

        if (
            typeof applicationId !== "string" ||
            typeof documentType !== "string" ||
            !applicationId.trim() ||
            !documentType.trim()
        ) {
            res.status(HttpStatusCode.BAD_REQUEST).json({
                success: false,
                message: "Valid application ID and document type are required",
            });
            return;
        }

        const data =
            await this.getMechanicApplicationDocumentUrlUseCase.executeForAdmin(
                applicationId,
                documentType
            );

        const response: CommonResponse<MechanicApplicationDocumentViewDto> = {
            success: true,
            message: "Document preview URL generated successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}
