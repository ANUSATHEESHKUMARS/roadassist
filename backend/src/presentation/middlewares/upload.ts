import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { MAX_VEHICLE_FILE_BYTES } from "../../application/validators/VehicleFileValidator.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";

const storage = multer.memoryStorage();

const IMAGE_MIMES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
]);

const DOCUMENT_MIMES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
]);

export const upload = multer({
    storage,
    limits: {
        fileSize: MAX_VEHICLE_FILE_BYTES,
        files: 3,
        fields: 12,
    },
    fileFilter: (_req, file, cb) => {
        const mime = file.mimetype?.trim().toLowerCase() ?? "";
        if (file.fieldname === "vehicleImage") {
            if (!IMAGE_MIMES.has(mime)) {
                cb(
                    new AppError(
                        "Vehicle image must be PNG, JPEG, or WebP",
                        415,
                        "UNSUPPORTED_VEHICLE_FILE_TYPE"
                    )
                );
                return;
            }
            cb(null, true);
            return;
        }

        if (
            file.fieldname === "insuranceCertificateImage" ||
            file.fieldname === "pucCertificateImage"
        ) {
            if (!DOCUMENT_MIMES.has(mime)) {
                cb(
                    new AppError(
                        "Certificate file must be PDF, PNG, or JPEG",
                        415,
                        "UNSUPPORTED_VEHICLE_FILE_TYPE"
                    )
                );
                return;
            }
            cb(null, true);
            return;
        }

        cb(
            new BadRequest(
                `Unexpected upload field: ${file.fieldname}`,
                "UNEXPECTED_VEHICLE_FIELD"
            )
        );
    },
});

const uploadFieldsHandler = upload.fields([
    { name: "vehicleImage", maxCount: 1 },
    { name: "insuranceCertificateImage", maxCount: 1 },
    { name: "pucCertificateImage", maxCount: 1 },
]);

export function uploadVehicleFilesMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    uploadFieldsHandler(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                next(
                    new AppError(
                        "Uploaded file exceeds maximum allowed size of 5 MB",
                        413,
                        "VEHICLE_FILE_TOO_LARGE"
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
                        "Unexpected or too many uploaded vehicle files",
                        "INVALID_VEHICLE_FILE"
                    )
                );
                return;
            }

            next(
                new BadRequest(
                    "Invalid multipart vehicle upload payload",
                    "INVALID_VEHICLE_FILE"
                )
            );
            return;
        }

        next(error);
    });
}