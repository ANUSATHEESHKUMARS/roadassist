import { AppError } from "../../shared/errors/AppError.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";

export const MAX_VEHICLE_FILE_BYTES = 5 * 1024 * 1024;

type VehicleImageMimeType = "image/jpeg" | "image/png" | "image/webp";
type VehicleDocumentMimeType = "application/pdf" | "image/jpeg" | "image/png";

const ALLOWED_IMAGE_MIMES: ReadonlySet<string> = new Set<VehicleImageMimeType>([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

const ALLOWED_DOC_MIMES: ReadonlySet<string> = new Set<VehicleDocumentMimeType>(
    ["application/pdf", "image/jpeg", "image/png"]
);

const ALLOWED_EXTENSIONS_BY_MIME: Record<string, readonly string[]> = {
    "application/pdf": [".pdf"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
};

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = Buffer.from("RIFF", "ascii");
const WEBP_MAGIC = Buffer.from("WEBP", "ascii");

const FORBIDDEN_PREFIXES: ReadonlyArray<Buffer> = [
    Buffer.from([0x4d, 0x5a]), // MZ / EXE / DLL
    Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
    Buffer.from([0x23, 0x21]), // #!
    Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP / DOCX
    Buffer.from([0x50, 0x4b, 0x05, 0x06]), // Empty ZIP
    Buffer.from([0x52, 0x61, 0x72, 0x21]), // RAR
    Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), // 7z
    Buffer.from([0x1f, 0x8b]), // GZIP
];

function normalizeMime(raw: string): string {
    const lower = raw.trim().toLowerCase();
    return lower === "image/jpg" ? "image/jpeg" : lower;
}

function hasTextMarkupPrefix(buffer: Buffer): boolean {
    const head = buffer
        .subarray(0, Math.min(buffer.length, 256))
        .toString("utf8")
        .replace(/^\uFEFF/, "")
        .trimStart()
        .toLowerCase();

    return (
        head.startsWith("<svg") ||
        head.startsWith("<!doctype") ||
        head.startsWith("<html") ||
        head.startsWith("<script") ||
        head.startsWith("<?xml")
    );
}

function detectFileSignature(
    buffer: Buffer
): VehicleImageMimeType | VehicleDocumentMimeType | null {
    for (const prefix of FORBIDDEN_PREFIXES) {
        if (
            buffer.length >= prefix.length &&
            buffer.subarray(0, prefix.length).equals(prefix)
        ) {
            return null;
        }
    }

    if (hasTextMarkupPrefix(buffer)) {
        return null;
    }

    if (
        buffer.length >= PDF_MAGIC.length &&
        buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)
    ) {
        return "application/pdf";
    }

    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    if (
        buffer.length >= PNG_MAGIC.length &&
        buffer.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)
    ) {
        return "image/png";
    }

    if (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).equals(RIFF_MAGIC) &&
        buffer.subarray(8, 12).equals(WEBP_MAGIC)
    ) {
        return "image/webp";
    }

    return null;
}

function validateUploadedFile(
    file: Express.Multer.File,
    fieldLabel: string,
    allowedMimes: ReadonlySet<string>,
    allowedFormatsLabel: string
): void {
    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0 || file.size <= 0) {
        throw new BadRequest(
            `${fieldLabel} file cannot be empty`,
            "INVALID_VEHICLE_FILE"
        );
    }

    if (
        file.buffer.length > MAX_VEHICLE_FILE_BYTES ||
        file.size > MAX_VEHICLE_FILE_BYTES
    ) {
        throw new AppError(
            `${fieldLabel} exceeds maximum allowed size of 5 MB`,
            413,
            "VEHICLE_FILE_TOO_LARGE"
        );
    }

    const detected = detectFileSignature(file.buffer);
    if (!detected || !allowedMimes.has(detected)) {
        throw new AppError(
            `${fieldLabel} must be a valid ${allowedFormatsLabel} file`,
            415,
            "UNSUPPORTED_VEHICLE_FILE_TYPE"
        );
    }

    const claimedMime = normalizeMime(file.mimetype ?? "");
    if (claimedMime !== detected) {
        throw new AppError(
            `${fieldLabel} file content does not match declared MIME type`,
            415,
            "UNSUPPORTED_VEHICLE_FILE_TYPE"
        );
    }

    const dotIdx = file.originalname?.lastIndexOf(".") ?? -1;
    if (dotIdx !== -1 && file.originalname) {
        const ext = file.originalname.slice(dotIdx).trim().toLowerCase();
        const validExts = ALLOWED_EXTENSIONS_BY_MIME[detected] ?? [];
        if (ext && !validExts.includes(ext)) {
            throw new AppError(
                `${fieldLabel} file extension does not match file content`,
                415,
                "UNSUPPORTED_VEHICLE_FILE_TYPE"
            );
        }
    }
}

export function validateVehicleFiles(files: {
    vehicleImage?: Express.Multer.File | undefined;
    insuranceCertificateImage?: Express.Multer.File | undefined;
    pucCertificateImage?: Express.Multer.File | undefined;
}): void {
    if (files.vehicleImage) {
        validateUploadedFile(
            files.vehicleImage,
            "Vehicle image",
            ALLOWED_IMAGE_MIMES,
            "PNG, JPEG, or WebP"
        );
    }

    if (files.insuranceCertificateImage) {
        validateUploadedFile(
            files.insuranceCertificateImage,
            "Insurance certificate",
            ALLOWED_DOC_MIMES,
            "PDF, PNG, or JPEG"
        );
    }

    if (files.pucCertificateImage) {
        validateUploadedFile(
            files.pucCertificateImage,
            "PUC certificate",
            ALLOWED_DOC_MIMES,
            "PDF, PNG, or JPEG"
        );
    }
}
