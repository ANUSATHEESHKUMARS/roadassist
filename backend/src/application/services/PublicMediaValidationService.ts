import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { AppError } from "../../shared/errors/AppError.js";
import type { MediaType } from "../../domain/User/entities/Media.js";
import {
    getMediaPlacement,
    isMediaTypeAllowedForPlacement,
    type MediaPlacementDefinition,
} from "../constants/mediaPlacements.js";

export const PUBLIC_MEDIA_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const PUBLIC_MEDIA_MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH = 240;

export type PublicMediaAllowedMimeType =
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "video/mp4"
    | "video/webm";

export const PUBLIC_MEDIA_ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set<
    PublicMediaAllowedMimeType
>([
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
]);

const CANONICAL_EXTENSION_BY_MIME: Record<PublicMediaAllowedMimeType, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
};

const ALLOWED_EXTENSIONS_BY_MIME: Record<
    PublicMediaAllowedMimeType,
    readonly string[]
> = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
    "video/mp4": [".mp4"],
    "video/webm": [".webm"],
};

const FORBIDDEN_BINARY_PREFIXES: ReadonlyArray<Buffer> = [
    Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]), // %PDF-
    Buffer.from([0x4d, 0x5a]), // PE / EXE / DLL (MZ)
    Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
    Buffer.from([0x23, 0x21]), // Shell script (#!)
    Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP / JAR / DOCX
    Buffer.from([0x50, 0x4b, 0x05, 0x06]), // Empty ZIP
    Buffer.from([0x52, 0x61, 0x72, 0x21]), // RAR
    Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), // 7z
    Buffer.from([0x1f, 0x8b]), // GZIP
    Buffer.from([0xca, 0xfe, 0xba, 0xbe]), // Mach-O / Java class
    Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), // Mach-O 64
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = Buffer.from("RIFF", "ascii");
const WEBP_MAGIC = Buffer.from("WEBP", "ascii");
const FTYP_MAGIC = Buffer.from("ftyp", "ascii");
const EBML_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
const WEBM_DOCTYPE = Buffer.from("webm", "ascii");
const QUICKTIME_BRAND = Buffer.from("qt  ", "ascii");

function normalizeClaimedMime(rawMime: string): string {
    const normalized = rawMime.trim().toLowerCase();
    if (normalized === "image/jpg") {
        return "image/jpeg";
    }
    return normalized;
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

export function detectPublicMediaSignature(
    buffer: Buffer
): PublicMediaAllowedMimeType | null {
    for (const prefix of FORBIDDEN_BINARY_PREFIXES) {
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

    // JPEG: FF D8 FF
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer.length >= PNG_MAGIC.length &&
        buffer.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)
    ) {
        return "image/png";
    }

    // WebP: RIFF <4 bytes> WEBP
    if (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).equals(RIFF_MAGIC) &&
        buffer.subarray(8, 12).equals(WEBP_MAGIC)
    ) {
        return "image/webp";
    }

    // MP4: <4-byte size> ftyp <major_brand> (reject QuickTime qt brand)
    if (buffer.length >= 12 && buffer.subarray(4, 8).equals(FTYP_MAGIC)) {
        if (buffer.subarray(8, 12).equals(QUICKTIME_BRAND)) {
            return null;
        }
        return "video/mp4";
    }

    // WebM: EBML header (1A 45 DF A3) with webm DocType in initial header bytes
    if (buffer.length >= 12 && buffer.subarray(0, 4).equals(EBML_MAGIC)) {
        const headerSlice = buffer.subarray(0, Math.min(buffer.length, 64));
        if (headerSlice.includes(WEBM_DOCTYPE)) {
            return "video/webm";
        }
    }

    return null;
}

export interface ValidatedPublicMediaFile {
    mimeType: PublicMediaAllowedMimeType;
    mediaType: MediaType;
    extension: string;
    size: number;
}

export function validatePublicMediaPlacement(
    slotKey: string,
    expectedPage?: string,
    expectedSection?: string
): MediaPlacementDefinition {
    const trimmedSlot = (slotKey || "").trim();
    const placement = getMediaPlacement(trimmedSlot);

    if (!placement) {
        throw new BadRequest(
            "Valid media placement identifier (slotKey) is required",
            "INVALID_MEDIA_PLACEMENT"
        );
    }

    if (expectedPage && expectedPage.trim() !== placement.page) {
        throw new BadRequest(
            "Selected page does not match the media placement",
            "MEDIA_PLACEMENT_MISMATCH"
        );
    }

    if (expectedSection && expectedSection.trim() !== placement.section) {
        throw new BadRequest(
            "Selected section does not match the media placement",
            "MEDIA_PLACEMENT_MISMATCH"
        );
    }

    return placement;
}

export function validatePublicMediaFile(input: {
    buffer: Buffer;
    mimeType: string;
    originalName: string;
    reportedSizeBytes: number;
    placement: MediaPlacementDefinition;
}): ValidatedPublicMediaFile {
    const { buffer, mimeType, originalName, reportedSizeBytes, placement } = input;

    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || reportedSizeBytes <= 0) {
        throw new BadRequest(
            "Uploaded media file cannot be empty",
            "EMPTY_MEDIA_FILE"
        );
    }

    const detectedMime = detectPublicMediaSignature(buffer);
    if (!detectedMime) {
        throw new AppError(
            "Unsupported or unsafe media file format. Allowed formats: JPG, PNG, WebP, MP4, WebM",
            415,
            "UNSUPPORTED_MEDIA_TYPE"
        );
    }

    const claimedMime = normalizeClaimedMime(mimeType);
    if (claimedMime !== detectedMime) {
        throw new AppError(
            "Declared media MIME type does not match actual file signature",
            415,
            "UNSUPPORTED_MEDIA_TYPE"
        );
    }

    const trimmedName = (originalName || "").trim();
    const dotIndex = trimmedName.lastIndexOf(".");
    if (dotIndex === -1) {
        throw new AppError(
            "Media filename must include a valid file extension",
            415,
            "UNSUPPORTED_MEDIA_TYPE"
        );
    }

    const ext = trimmedName.slice(dotIndex).toLowerCase();
    if (!ALLOWED_EXTENSIONS_BY_MIME[detectedMime].includes(ext)) {
        throw new AppError(
            "Media filename extension does not match actual file content",
            415,
            "UNSUPPORTED_MEDIA_TYPE"
        );
    }

    const mediaType: MediaType = detectedMime.startsWith("image/")
        ? "image"
        : "video";

    if (!isMediaTypeAllowedForPlacement(placement, mediaType)) {
        throw new BadRequest(
            `Placement '${placement.label}' only accepts images`,
            "MEDIA_TYPE_NOT_ALLOWED_FOR_PLACEMENT"
        );
    }

    const maxBytes =
        mediaType === "image"
            ? PUBLIC_MEDIA_MAX_IMAGE_BYTES
            : PUBLIC_MEDIA_MAX_VIDEO_BYTES;

    if (buffer.length > maxBytes || reportedSizeBytes > maxBytes) {
        const maxLabel = mediaType === "image" ? "5 MB" : "50 MB";
        throw new AppError(
            `${mediaType === "image" ? "Image" : "Video"} exceeds the maximum allowed size of ${maxLabel}`,
            413,
            "PUBLIC_MEDIA_TOO_LARGE"
        );
    }

    return {
        mimeType: detectedMime,
        mediaType,
        extension: CANONICAL_EXTENSION_BY_MIME[detectedMime],
        size: buffer.length,
    };
}

export function normalizeMediaAltText(rawAltText: unknown): string {
    if (rawAltText === undefined || rawAltText === null) {
        return "";
    }
    if (typeof rawAltText !== "string") {
        throw new BadRequest("altText must be a string", "INVALID_ALT_TEXT");
    }
    const trimmed = rawAltText.trim();
    if (trimmed.length > PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH) {
        throw new BadRequest(
            `altText cannot exceed ${PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH} characters`,
            "INVALID_ALT_TEXT"
        );
    }
    return trimmed;
}

