import type { Request, Response, NextFunction } from "express";

import type { IFileStorageService } from "../../application/contracts/IFileStorageService.js";
import type { IUploadMediaUseCase } from "../../application/interfaces/IUploadMediaUseCase.js";
import type { IGetMediaUseCase } from "../../application/interfaces/admin/IGetMediaUseCase.js";
import type { IDeleteMediaUseCase } from "../../application/interfaces/admin/IDeleteMediauseCase.js";
import type { IUploadPublicMediaUseCase } from "../../application/interfaces/admin/IUploadPublicMediaUseCase.js";
import type { IGetPublicMediaUseCase } from "../../application/interfaces/IGetPublicMediaUseCase.js";
import type { IUpdateMediaUseCase } from "../../application/interfaces/admin/IUpdateMediaUseCase.js";
import type { IReplaceMediaUseCase } from "../../application/interfaces/admin/IReplaceMediaUseCase.js";
import {
    MEDIA_PLACEMENTS,
    isValidMediaPage,
    isValidMediaSlotKey,
} from "../../application/constants/mediaPlacements.js";
import type { AdminMediaQueryFilter } from "../../domain/repositories/IMediaRepository.js";
import type { CommonResponse } from "../../shared/types/CommonResponse.js";
import { HttpStatusCode } from "../../application/enum/httpCodes.js";
import type {
    MediaResponse,
    PublicMediaResponse,
} from "../../application/types/MediaResponse.js";
import { UnauthorizedError } from "../../shared/errors/UnauthorizedError.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";

export class UploadMediaController {
    constructor(
        private readonly uploadMediaUseCase: IUploadMediaUseCase,
        private readonly getMediaUseCase: IGetMediaUseCase,
        private readonly deleteMediaUseCase: IDeleteMediaUseCase,
        private readonly filestorageService: IFileStorageService,
        private readonly uploadPublicMediaUseCase?: IUploadPublicMediaUseCase,
        private readonly getPublicMediaUseCase?: IGetPublicMediaUseCase,
        private readonly updateMediaUseCase?: IUpdateMediaUseCase,
        private readonly replaceMediaUseCase?: IReplaceMediaUseCase
    ) {}

    handle = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const adminUserId = req.user?.userId;
            if (!adminUserId) {
                throw new UnauthorizedError("Authentication required");
            }

            if (!req.file) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Media file is required",
                    code: "MEDIA_FILE_REQUIRED",
                });
                return;
            }

            const body = (req.body ?? {}) as Record<string, unknown>;
            const slotKey =
                typeof body.slotKey === "string" ? body.slotKey.trim() : "";
            const page = typeof body.page === "string" ? body.page.trim() : undefined;
            const section =
                typeof body.section === "string" ? body.section.trim() : undefined;
            const altText =
                typeof body.altText === "string" ? body.altText : undefined;

            if (this.uploadPublicMediaUseCase) {
                const created = await this.uploadPublicMediaUseCase.execute({
                    buffer: req.file.buffer,
                    originalName: req.file.originalname,
                    mimeType: req.file.mimetype,
                    size: req.file.size,
                    slotKey,
                    page,
                    section,
                    altText,
                    uploadedBy: adminUserId,
                });

                res.status(HttpStatusCode.CREATED).json({
                    success: true,
                    message: "Media uploaded successfully",
                    data: created,
                });
                return;
            }

            if (!section) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Section is required",
                });
                return;
            }

            const media = await this.uploadMediaUseCase.execute({
                buffer: req.file.buffer,
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: req.file.size,
                section,
            });

            const fileUrl = await this.filestorageService.getUrl(media.fileKey);

            res.status(HttpStatusCode.CREATED).json({
                success: true,
                message: "Media uploaded successfully",
                data: {
                    id: media.id,
                    originalName: media.originalName,
                    fileKey: media.fileKey,
                    url: fileUrl,
                    fileUrl,
                    mimeType: media.mimeType,
                    mediaType: media.mediaType,
                    size: media.size,
                    section: media.section,
                    createdAt: media.createdAt,
                    updatedAt: media.updatedAt,
                },
            });
        } catch (error: unknown) {
            next(error);
        }
    };

    handleGet = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const query = (req.query ?? {}) as Record<string, unknown>;
            const filter: AdminMediaQueryFilter = {};

            if (typeof query.page === "string" && query.page.trim() !== "") {
                if (!isValidMediaPage(query.page.trim())) {
                    throw new BadRequest("Invalid page filter", "INVALID_MEDIA_PAGE");
                }
                filter.page = query.page.trim() as AdminMediaQueryFilter["page"];
            }

            if (typeof query.section === "string" && query.section.trim() !== "") {
                filter.section = query.section.trim();
            }

            if (typeof query.slotKey === "string" && query.slotKey.trim() !== "") {
                if (!isValidMediaSlotKey(query.slotKey.trim())) {
                    throw new BadRequest(
                        "Invalid slotKey filter",
                        "INVALID_MEDIA_PLACEMENT"
                    );
                }
                filter.slotKey =
                    query.slotKey.trim() as AdminMediaQueryFilter["slotKey"];
            }

            if (typeof query.status === "string" && query.status.trim() !== "") {
                const status = query.status.trim();
                if (
                    status !== "active" &&
                    status !== "inactive" &&
                    status !== "legacy"
                ) {
                    throw new BadRequest(
                        "Invalid status filter",
                        "INVALID_MEDIA_STATUS_FILTER"
                    );
                }
                filter.status = status;
            }

            const media = await this.getMediaUseCase.execute(filter);

            const response: CommonResponse<MediaResponse[]> = {
                success: true,
                message: "Data fetched successfully",
                data: media,
            };

            res.status(HttpStatusCode.OK).json(response);
        } catch (error: unknown) {
            next(error);
        }
    };

    handleGetPublic = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!this.getPublicMediaUseCase) {
                await this.handleGet(req, res, next);
                return;
            }

            const query = (req.query ?? {}) as Record<string, unknown>;
            const page =
                typeof query.page === "string" ? query.page.trim() : undefined;
            const section =
                typeof query.section === "string"
                    ? query.section.trim()
                    : undefined;

            const media = await this.getPublicMediaUseCase.execute({
                page,
                section,
            });

            res.setHeader("Cache-Control", "no-store");
            const response: CommonResponse<PublicMediaResponse[]> = {
                success: true,
                message: "Data fetched successfully",
                data: media,
            };

            res.status(HttpStatusCode.OK).json(response);
        } catch (error: unknown) {
            next(error);
        }
    };

    handleGetPlacements = async (
        _req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            res.status(HttpStatusCode.OK).json({
                success: true,
                message: "Media placements fetched successfully",
                data: MEDIA_PLACEMENTS,
            });
        } catch (error: unknown) {
            next(error);
        }
    };

    handleUpdate = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!this.updateMediaUseCase) {
                throw new BadRequest("Media update is unavailable");
            }

            const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
            if (!id) {
                throw new BadRequest("Media ID is required", "MEDIA_ID_REQUIRED");
            }

            const body = (req.body ?? {}) as Record<string, unknown>;
            if (
                body.altText !== undefined &&
                typeof body.altText !== "string"
            ) {
                throw new BadRequest("altText must be a string", "INVALID_ALT_TEXT");
            }
            if (
                body.slotKey !== undefined &&
                typeof body.slotKey !== "string"
            ) {
                throw new BadRequest(
                    "slotKey must be a string",
                    "INVALID_MEDIA_PLACEMENT"
                );
            }
            if (
                body.isActive !== undefined &&
                typeof body.isActive !== "boolean"
            ) {
                throw new BadRequest(
                    "isActive must be a boolean",
                    "INVALID_MEDIA_STATUS"
                );
            }

            const updated = await this.updateMediaUseCase.execute({
                id,
                altText: body.altText,
                slotKey: body.slotKey,
                isActive: body.isActive,
            });

            const response: CommonResponse<MediaResponse> = {
                success: true,
                message: "Media updated successfully",
                data: updated,
            };

            res.status(HttpStatusCode.OK).json(response);
        } catch (error: unknown) {
            next(error);
        }
    };

    handleReplace = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!this.replaceMediaUseCase) {
                throw new BadRequest("Media replacement is unavailable");
            }

            const adminUserId = req.user?.userId;
            if (!adminUserId) {
                throw new UnauthorizedError("Authentication required");
            }

            const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
            if (!id) {
                throw new BadRequest("Media ID is required", "MEDIA_ID_REQUIRED");
            }

            if (!req.file) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Replacement media file is required",
                    code: "MEDIA_FILE_REQUIRED",
                });
                return;
            }

            const body = (req.body ?? {}) as Record<string, unknown>;
            const altText =
                typeof body.altText === "string" ? body.altText : undefined;
            const slotKey =
                typeof body.slotKey === "string" ? body.slotKey.trim() : undefined;

            const updated = await this.replaceMediaUseCase.execute({
                id,
                buffer: req.file.buffer,
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: req.file.size,
                uploadedBy: adminUserId,
                altText,
                slotKey,
            });

            const response: CommonResponse<MediaResponse> = {
                success: true,
                message: "Media replaced successfully",
                data: updated,
            };

            res.status(HttpStatusCode.OK).json(response);
        } catch (error: unknown) {
            next(error);
        }
    };

    handleDelete = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const { id } = req.params;

            if (!id || typeof id !== "string" || !id.trim()) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Media ID is required",
                });
                return;
            }

            await this.deleteMediaUseCase.execute(id);

            const response: CommonResponse = {
                success: true,
                message: "Media deleted successfully",
            };

            res.status(HttpStatusCode.OK).json(response);
        } catch (error: unknown) {
            next(error);
        }
    };

    handleMechanicUpload = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const ownerUserId = req.user?.userId;
            if (!ownerUserId) {
                throw new UnauthorizedError("Authentication required");
            }

            if (!req.file) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Media file is required",
                });
                return;
            }

            const { section } = req.body;

            if (!section || typeof section !== "string" || !section.trim()) {
                res.status(HttpStatusCode.BAD_REQUEST).json({
                    success: false,
                    message: "Section is required",
                });
                return;
            }

            const media = await this.uploadMediaUseCase.execute({
                buffer: req.file.buffer,
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: req.file.size,
                section: section.trim(),
                ownerUserId,
                isPublicMedia: false,
            });

            const fileUrl = await this.filestorageService.getUrl(media.fileKey);

            res.status(HttpStatusCode.CREATED).json({
                success: true,
                message: "Media uploaded successfully",
                data: {
                    originalName: media.originalName,
                    fileKey: media.fileKey,
                    url: fileUrl,
                    fileUrl,
                    mimeType: media.mimeType,
                    mediaType: media.mediaType,
                    size: media.size,
                    section: media.section,
                    uploadedBy: ownerUserId,
                    createdAt: media.createdAt,
                    updatedAt: media.updatedAt,
                },
            });
        } catch (error: unknown) {
            next(error);
        }
    };
}
