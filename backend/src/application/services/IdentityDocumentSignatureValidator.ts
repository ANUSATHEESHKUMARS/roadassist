import {
    ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES,
    type AdminIdentityAllowedMimeType,
} from "../../domain/adminApplication/AdminIdentityDocument.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const FORBIDDEN_EXECUTABLE_OR_ARCHIVE_PREFIXES: ReadonlyArray<Buffer> = [
    Buffer.from([0x4d, 0x5a]), // PE/EXE/DLL (MZ)
    Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
    Buffer.from([0x23, 0x21]), // Shell script (#!)
    Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP / DOCX / JAR
    Buffer.from([0x50, 0x4b, 0x05, 0x06]), // Empty ZIP
    Buffer.from([0x52, 0x61, 0x72, 0x21]), // RAR
    Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), // 7z
    Buffer.from([0x1f, 0x8b]), // GZIP
    Buffer.from([0xca, 0xfe, 0xba, 0xbe]), // Mach-O / Java class
    Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), // Mach-O 64
];

const ALLOWED_EXTENSIONS_BY_MIME: Record<
    AdminIdentityAllowedMimeType,
    readonly string[]
> = {
    "application/pdf": [".pdf"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
};

function normalizeClaimedMimeType(rawMime: string): string {
    const normalized = rawMime.trim().toLowerCase();
    if (normalized === "image/jpg") {
        return "image/jpeg";
    }
    return normalized;
}

function detectSignatureMimeType(
    buffer: Buffer
): AdminIdentityAllowedMimeType | null {
    for (const prefix of FORBIDDEN_EXECUTABLE_OR_ARCHIVE_PREFIXES) {
        if (
            buffer.length >= prefix.length &&
            buffer.subarray(0, prefix.length).equals(prefix)
        ) {
            return null;
        }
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

    return null;
}

export function validateIdentityDocumentFile(input: {
    buffer: Buffer;
    mimeType: string;
    originalFileName: string;
    reportedSizeBytes: number;
}): AdminIdentityAllowedMimeType {
    const { buffer, mimeType, originalFileName, reportedSizeBytes } = input;

    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || reportedSizeBytes <= 0) {
        throw new BadRequest(
            "Uploaded identity document file cannot be empty",
            "INVALID_IDENTITY_DOCUMENT"
        );
    }

    if (
        buffer.length > ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES ||
        reportedSizeBytes > ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES
    ) {
        throw new AppError(
            "Identity document exceeds the maximum allowed size of 5 MB",
            413,
            "IDENTITY_DOCUMENT_TOO_LARGE"
        );
    }

    const detectedMime = detectSignatureMimeType(buffer);
    if (!detectedMime) {
        throw new AppError(
            "Unsupported or unsafe identity document format. Allowed formats: PDF, JPEG, PNG",
            415,
            "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
        );
    }

    const claimedMime = normalizeClaimedMimeType(mimeType);
    if (claimedMime !== detectedMime) {
        throw new AppError(
            "Identity document MIME type does not match actual file content signature",
            415,
            "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
        );
    }

    const lastDotIndex = originalFileName.lastIndexOf(".");
    if (lastDotIndex !== -1) {
        const ext = originalFileName.slice(lastDotIndex).trim().toLowerCase();
        if (ext && !ALLOWED_EXTENSIONS_BY_MIME[detectedMime].includes(ext)) {
            throw new AppError(
                "Identity document filename extension does not match file content",
                415,
                "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
            );
        }
    }

    return detectedMime;
}

