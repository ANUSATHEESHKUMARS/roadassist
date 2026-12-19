import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { AppError } from "../../shared/errors/AppError.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    PUBLIC_MEDIA_ALLOWED_MIME_TYPES,
    PUBLIC_MEDIA_MAX_VIDEO_BYTES,
} from "../../application/services/PublicMediaValidationService.js";

const storage = multer.memoryStorage();

const publicMediaFilter: multer.Options["fileFilter"] = (_req, file, cb) => {
    const normalizedMime = file.mimetype.trim().toLowerCase() === "image/jpg"
        ? "image/jpeg"
        : file.mimetype.trim().toLowerCase();

    if (PUBLIC_MEDIA_ALLOWED_MIME_TYPES.has(normalizedMime)) {
        cb(null, true);
        return;
    }

    cb(
        new AppError(
            "Unsupported media file type. Allowed formats: JPG, PNG, WebP, MP4, WebM",
            415,
            "UNSUPPORTED_MEDIA_TYPE"
        )
    );
};

const multerSinglePublicMedia = multer({
    storage,
    fileFilter: publicMediaFilter,
    limits: {
        fileSize: PUBLIC_MEDIA_MAX_VIDEO_BYTES,
        files: 1,
        fields: 8,
        fieldSize: 2048,
        parts: 9,
    },
}).single("file");

export function uploadPublicMediaMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    multerSinglePublicMedia(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                next(
                    new AppError(
                        "Media file exceeds maximum allowed size",
                        413,
                        "PUBLIC_MEDIA_TOO_LARGE"
                    )
                );
                return;
            }
            if (
                error.code === "LIMIT_FILE_COUNT" ||
                error.code === "LIMIT_UNEXPECTED_FILE"
            ) {
                next(
                    new BadRequest(
                        "Exactly one media file must be uploaded in field 'file'",
                        "INVALID_MEDIA_UPLOAD"
                    )
                );
                return;
            }

            next(
                new BadRequest(
                    "Invalid multipart media upload payload",
                    "INVALID_MEDIA_UPLOAD"
                )
            );
            return;
        }

        next(error);
    });
}

