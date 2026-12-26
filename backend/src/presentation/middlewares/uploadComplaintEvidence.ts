import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import {
    COMPLAINT_EVIDENCE_ALLOWED_MIME_TYPES,
    COMPLAINT_EVIDENCE_MAX_FILES,
    COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES,
} from "../../application/constants/complaintConfig.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";

const allowedMimeSet = new Set<string>(COMPLAINT_EVIDENCE_ALLOWED_MIME_TYPES);

const multerEvidenceUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (_req, file, cb) => {
        const mime =
            file.mimetype?.trim().toLowerCase() === "image/jpg"
                ? "image/jpeg"
                : file.mimetype?.trim().toLowerCase();
        if (mime && allowedMimeSet.has(mime)) {
            cb(null, true);
        } else {
            cb(
                new BadRequest(
                    "Only JPEG, PNG, WebP images and PDF files are allowed",
                    "INVALID_EVIDENCE_MIME"
                )
            );
        }
    },
    limits: {
        fileSize: COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES,
        files: COMPLAINT_EVIDENCE_MAX_FILES,
    },
}).array("files", COMPLAINT_EVIDENCE_MAX_FILES);

export function uploadComplaintEvidenceMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    multerEvidenceUpload(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                next(
                    new AppError(
                        "Evidence file exceeds maximum size of 5 MB",
                        413,
                        "EVIDENCE_FILE_TOO_LARGE"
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
                        `Upload at most ${COMPLAINT_EVIDENCE_MAX_FILES} files under field 'files'`,
                        "INVALID_EVIDENCE_UPLOAD"
                    )
                );
                return;
            }
            next(
                new BadRequest(
                    "Invalid complaint evidence upload payload",
                    "INVALID_EVIDENCE_UPLOAD"
                )
            );
            return;
        }

        next(error);
    });
}

