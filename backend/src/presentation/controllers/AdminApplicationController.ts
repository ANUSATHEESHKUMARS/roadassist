import type { Request, Response } from "express";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type {
    IGetAdminApplicationHistoryUseCase,
    IGetAdminIdentityDocumentAccessUseCase,
    IGetMyAdminApplicationUseCase,
    ISubmitAdminApplicationUseCase,
    IUploadAdminIdentityDocumentUseCase,
    IWithdrawAdminApplicationUseCase,
} from "../../application/interfaces/adminApplication/IAdminApplicationUseCases.ts";
import type { GetAdminApplicationConfigUseCase } from "../../application/useCase/adminApplication/GetAdminApplicationConfigUseCase.ts";
import { validateIdentityDocumentTypeInput } from "../../application/validators/AdminApplicationValidator.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import { UnauthorizedError } from "../../shared/errors/UnauthorizedError.ts";

function extractSingleRouteParam(
    value: unknown,
    fieldLabel: string,
    errorCode: string
): string {
    if (typeof value !== "string" || value.trim() === "") {
        throw new BadRequest(`Invalid ${fieldLabel}`, errorCode);
    }

    return value.trim();
}

function applyNoStoreCacheHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

export class AdminApplicationController {
    constructor(
        private readonly uploadIdentityDocumentUseCase: IUploadAdminIdentityDocumentUseCase,
        private readonly submitAdminApplicationUseCase: ISubmitAdminApplicationUseCase,
        private readonly getMyAdminApplicationUseCase: IGetMyAdminApplicationUseCase,
        private readonly getAdminApplicationHistoryUseCase: IGetAdminApplicationHistoryUseCase,
        private readonly withdrawAdminApplicationUseCase: IWithdrawAdminApplicationUseCase,
        private readonly getAdminIdentityDocumentAccessUseCase: IGetAdminIdentityDocumentAccessUseCase,
        private readonly getAdminApplicationConfigUseCase?: GetAdminApplicationConfigUseCase
    ) {}

    getApplicationConfig = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.getAdminApplicationConfigUseCase) {
            throw new Error("Admin application config use case not configured");
        }

        const config = await this.getAdminApplicationConfigUseCase.execute(
            req.user.userId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application configuration fetched successfully",
            data: config,
        });
    };

    uploadDocument = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!req.file) {
            throw new BadRequest(
                "Identity document file is required in field 'file'",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const rawBody =
            typeof req.body === "object" && req.body !== null
                ? (req.body as Record<string, unknown>)
                : {};
        const documentType = validateIdentityDocumentTypeInput(
            rawBody.documentType
        );

        const uploaded = await this.uploadIdentityDocumentUseCase.execute({
            userId: req.user.userId,
            documentType,
            fileBuffer: req.file.buffer,
            originalFileName: req.file.originalname,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
        });

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.CREATED).json({
            success: true,
            message: "Identity document uploaded successfully",
            data: uploaded,
        });
    };

    submitApplication = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const created = await this.submitAdminApplicationUseCase.execute(
            req.user.userId,
            req.body
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.CREATED).json({
            success: true,
            message: "Admin application submitted successfully",
            data: created,
        });
    };

    getMyApplication = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const application = await this.getMyAdminApplicationUseCase.execute(
            req.user.userId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: application
                ? "Current Admin application fetched successfully"
                : "No Admin application found",
            data: application,
        });
    };

    getApplicationHistory = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const history = await this.getAdminApplicationHistoryUseCase.execute(
            req.user.userId,
            req.query?.page,
            req.query?.limit
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application history fetched successfully",
            data: history,
        });
    };

    withdrawApplication = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const applicationId = extractSingleRouteParam(
            req.params.id,
            "application ID",
            "INVALID_APPLICATION_ID"
        );

        const result = await this.withdrawAdminApplicationUseCase.execute(
            req.user.userId,
            applicationId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin application withdrawn successfully",
            data: result,
        });
    };

    getDocumentAccessUrl = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const documentId = extractSingleRouteParam(
            req.params.id,
            "identity document ID",
            "INVALID_IDENTITY_DOCUMENT"
        );

        const access = await this.getAdminIdentityDocumentAccessUseCase.execute(
            req.user.userId,
            documentId
        );

        applyNoStoreCacheHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Identity document access URL generated successfully",
            data: access,
        });
    };
}
