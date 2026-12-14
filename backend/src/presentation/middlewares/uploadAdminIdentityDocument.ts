import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";

const storage = multer.memoryStorage();

const multerSingleDocument = multer({
    storage,
    limits: {
        fileSize: ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
        files: 1,
        fields: 5,
        fieldSize: 1024,
        parts: 6,
    },
}).single("file");

export function uploadAdminIdentityDocumentMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    multerSingleDocument(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                next(
                    new AppError(
                        "Identity document exceeds maximum size of 5 MB",
                        413,
                        "IDENTITY_DOCUMENT_TOO_LARGE"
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
                        "Exactly one identity document file must be uploaded in field 'file'",
                        "INVALID_IDENTITY_DOCUMENT"
                    )
                );
                return;
            }

            next(
                new BadRequest(
                    "Invalid multipart upload payload",
                    "INVALID_IDENTITY_DOCUMENT"
                )
            );
            return;
        }

        next(error);
    });
}

