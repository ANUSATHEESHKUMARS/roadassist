import { Types } from "mongoose";
import {
    COMPLAINT_CATEGORIES,
    COMPLAINT_DECISIONS,
    COMPLAINT_SERVICE_TYPES,
    COMPLAINT_STATUSES,
    type ComplaintCategory,
    type ComplaintDecision,
    type ComplaintEvidenceAttachment,
    type ComplaintServiceType,
    type ComplaintStatus,
} from "../../domain/complaint/ComplaintTypes.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    COMPLAINT_DECISION_REASON_MAX_LENGTH,
    COMPLAINT_DECISION_REASON_MIN_LENGTH,
    COMPLAINT_DEFAULT_PAGE_LIMIT,
    COMPLAINT_DESCRIPTION_MAX_LENGTH,
    COMPLAINT_DESCRIPTION_MIN_LENGTH,
    COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES,
    COMPLAINT_EVIDENCE_MAX_FILES,
    COMPLAINT_MAX_PAGE_LIMIT,
    COMPLAINT_MECHANIC_RESPONSE_MAX_LENGTH,
    COMPLAINT_MECHANIC_RESPONSE_MIN_LENGTH,
    COMPLAINT_RESPONSE_NOTE_MAX_LENGTH,
    type ComplaintEvidenceAllowedMimeType,
} from "../constants/complaintConfig.js";
import type { ComplaintEvidenceInputDto } from "../dtos/complaint/ComplaintDtos.js";

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = Buffer.from([0x52, 0x49, 0x46, 0x46]);
const WEBP_MAGIC = Buffer.from([0x57, 0x45, 0x42, 0x50]);

const ALLOWED_EXTENSIONS_BY_MIME: Record<
    ComplaintEvidenceAllowedMimeType,
    readonly string[]
> = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
    "application/pdf": [".pdf"],
};

function detectEvidenceMimeType(
    buffer: Buffer
): ComplaintEvidenceAllowedMimeType | null {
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

export class ComplaintValidator {
    static validateObjectId(rawId: unknown, fieldName: string): string {
        if (typeof rawId !== "string" || !Types.ObjectId.isValid(rawId.trim())) {
            throw new BadRequest(
                `Invalid ${fieldName}`,
                "INVALID_IDENTIFIER"
            );
        }
        return rawId.trim();
    }

    static validateServiceType(rawType: unknown): ComplaintServiceType {
        if (
            typeof rawType !== "string" ||
            !(COMPLAINT_SERVICE_TYPES as readonly string[]).includes(rawType)
        ) {
            throw new BadRequest(
                "Service type must be either 'emergency' or 'scheduled'",
                "INVALID_COMPLAINT_SERVICE_TYPE"
            );
        }
        return rawType as ComplaintServiceType;
    }

    static validateCategory(rawCategory: unknown): ComplaintCategory {
        if (
            typeof rawCategory !== "string" ||
            !(COMPLAINT_CATEGORIES as readonly string[]).includes(rawCategory)
        ) {
            throw new BadRequest(
                "Invalid complaint category",
                "INVALID_COMPLAINT_CATEGORY"
            );
        }
        return rawCategory as ComplaintCategory;
    }

    static validateStatus(rawStatus: unknown): ComplaintStatus {
        if (
            typeof rawStatus !== "string" ||
            !(COMPLAINT_STATUSES as readonly string[]).includes(rawStatus)
        ) {
            throw new BadRequest(
                "Invalid complaint status",
                "INVALID_COMPLAINT_STATUS"
            );
        }
        return rawStatus as ComplaintStatus;
    }

    static validateDecision(rawDecision: unknown): ComplaintDecision {
        if (
            typeof rawDecision !== "string" ||
            !(COMPLAINT_DECISIONS as readonly string[]).includes(rawDecision)
        ) {
            throw new BadRequest(
                "Decision must be 'substantiated' or 'dismissed'",
                "INVALID_COMPLAINT_DECISION"
            );
        }
        return rawDecision as ComplaintDecision;
    }

    static validateTextRange(
        rawValue: unknown,
        fieldLabel: string,
        minLen: number,
        maxLen: number,
        errorCode: string
    ): string {
        if (typeof rawValue !== "string") {
            throw new BadRequest(`${fieldLabel} is required`, errorCode);
        }
        const trimmed = rawValue.trim();
        if (trimmed.length < minLen) {
            throw new BadRequest(
                `${fieldLabel} must be at least ${minLen} characters`,
                errorCode
            );
        }
        if (trimmed.length > maxLen) {
            throw new BadRequest(
                `${fieldLabel} cannot exceed ${maxLen} characters`,
                errorCode
            );
        }
        return trimmed;
    }

    static validateDescription(rawDescription: unknown): string {
        return this.validateTextRange(
            rawDescription,
            "Complaint description",
            COMPLAINT_DESCRIPTION_MIN_LENGTH,
            COMPLAINT_DESCRIPTION_MAX_LENGTH,
            "INVALID_COMPLAINT_DESCRIPTION"
        );
    }

    static validateMechanicResponse(rawResponse: unknown): string {
        return this.validateTextRange(
            rawResponse,
            "Mechanic response",
            COMPLAINT_MECHANIC_RESPONSE_MIN_LENGTH,
            COMPLAINT_MECHANIC_RESPONSE_MAX_LENGTH,
            "INVALID_MECHANIC_RESPONSE"
        );
    }

    static validateDecisionReason(rawReason: unknown): string {
        return this.validateTextRange(
            rawReason,
            "Investigation decision reason",
            COMPLAINT_DECISION_REASON_MIN_LENGTH,
            COMPLAINT_DECISION_REASON_MAX_LENGTH,
            "INVALID_DECISION_REASON"
        );
    }

    static validateResponseRequestNote(rawNote: unknown): string | undefined {
        if (rawNote === undefined || rawNote === null) {
            return undefined;
        }
        if (typeof rawNote !== "string") {
            throw new BadRequest(
                "Response request note must be a string",
                "INVALID_RESPONSE_NOTE"
            );
        }
        const trimmed = rawNote.trim();
        if (!trimmed) {
            return undefined;
        }
        if (trimmed.length > COMPLAINT_RESPONSE_NOTE_MAX_LENGTH) {
            throw new BadRequest(
                `Response request note cannot exceed ${COMPLAINT_RESPONSE_NOTE_MAX_LENGTH} characters`,
                "INVALID_RESPONSE_NOTE"
            );
        }
        return trimmed;
    }

    static validateEvidenceAttachments(
        rawList: unknown,
        actorId: string,
        actorRole: "customer" | "mechanic"
    ): ComplaintEvidenceAttachment[] {
        if (rawList === undefined || rawList === null) {
            return [];
        }
        if (!Array.isArray(rawList)) {
            throw new BadRequest(
                "Evidence attachments must be an array",
                "INVALID_EVIDENCE_ATTACHMENTS"
            );
        }
        if (rawList.length > COMPLAINT_EVIDENCE_MAX_FILES) {
            throw new BadRequest(
                `A maximum of ${COMPLAINT_EVIDENCE_MAX_FILES} evidence files is allowed`,
                "TOO_MANY_EVIDENCE_FILES"
            );
        }

        const expectedPrefix = `complaints/${actorId}/${actorRole}/`;
        const seenKeys = new Set<string>();
        const validated: ComplaintEvidenceAttachment[] = [];

        for (const item of rawList) {
            if (!item || typeof item !== "object") {
                throw new BadRequest(
                    "Invalid evidence attachment entry",
                    "INVALID_EVIDENCE_ATTACHMENTS"
                );
            }
            const entry = item as Partial<ComplaintEvidenceInputDto>;
            if (typeof entry.storageKey !== "string" || !entry.storageKey.trim()) {
                throw new BadRequest(
                    "Evidence storageKey is required",
                    "INVALID_EVIDENCE_KEY"
                );
            }
            const storageKey = entry.storageKey.trim();
            if (
                storageKey.includes("..") ||
                storageKey.startsWith("/") ||
                /^[a-zA-Z]+:\/\//.test(storageKey) ||
                !storageKey.startsWith(expectedPrefix)
            ) {
                throw new BadRequest(
                    "Unauthorized or invalid evidence storage key",
                    "INVALID_EVIDENCE_KEY"
                );
            }
            if (seenKeys.has(storageKey)) {
                continue;
            }
            seenKeys.add(storageKey);

            const mimeType =
                typeof entry.mimeType === "string"
                    ? entry.mimeType.trim().toLowerCase()
                    : "";
            if (
                !(
                    Object.keys(ALLOWED_EXTENSIONS_BY_MIME) as string[]
                ).includes(mimeType)
            ) {
                throw new BadRequest(
                    "Unsupported evidence MIME type",
                    "INVALID_EVIDENCE_MIME"
                );
            }

            const sizeBytes = Number(entry.sizeBytes);
            if (
                !Number.isFinite(sizeBytes) ||
                sizeBytes <= 0 ||
                sizeBytes > COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES
            ) {
                throw new BadRequest(
                    "Evidence file size is invalid or exceeds 5 MB",
                    "INVALID_EVIDENCE_SIZE"
                );
            }

            const originalName =
                typeof entry.originalName === "string" &&
                entry.originalName.trim()
                    ? entry.originalName.trim().slice(0, 120)
                    : "evidence";

            validated.push({
                storageKey,
                originalName,
                mimeType,
                sizeBytes: Math.floor(sizeBytes),
                uploadedByRole: actorRole,
                uploadedAt: new Date(),
            });
        }

        return validated;
    }

    static validateUploadedFile(
        file: Express.Multer.File
    ): ComplaintEvidenceAllowedMimeType {
        if (
            !Buffer.isBuffer(file.buffer) ||
            file.buffer.length === 0 ||
            file.size <= 0
        ) {
            throw new BadRequest(
                "Uploaded evidence file cannot be empty",
                "INVALID_EVIDENCE_FILE"
            );
        }

        if (
            file.buffer.length > COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES ||
            file.size > COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES
        ) {
            throw new BadRequest(
                "Evidence file exceeds maximum size of 5 MB",
                "EVIDENCE_FILE_TOO_LARGE"
            );
        }

        const detectedMime = detectEvidenceMimeType(file.buffer);
        if (!detectedMime) {
            throw new BadRequest(
                "Only verified JPEG, PNG, WebP, or PDF evidence files are allowed",
                "INVALID_EVIDENCE_MIME"
            );
        }

        const rawClaimed = (file.mimetype ?? "").trim().toLowerCase();
        const claimedMime = rawClaimed === "image/jpg" ? "image/jpeg" : rawClaimed;
        if (claimedMime && claimedMime !== detectedMime) {
            throw new BadRequest(
                "Evidence file content does not match declared file type",
                "INVALID_EVIDENCE_MIME"
            );
        }

        const lowerName = (file.originalname ?? "").trim().toLowerCase();
        const dotIdx = lowerName.lastIndexOf(".");
        const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
        const allowedExts = ALLOWED_EXTENSIONS_BY_MIME[detectedMime];
        if (!ext || !allowedExts.includes(ext)) {
            throw new BadRequest(
                "Evidence file extension does not match verified file content",
                "INVALID_EVIDENCE_MIME"
            );
        }

        return detectedMime;
    }

    static validatePagination(
        rawPage?: unknown,
        rawLimit?: unknown
    ): { page: number; limit: number } {
        let page = 1;
        if (rawPage !== undefined && rawPage !== "") {
            const parsedPage = Number(rawPage);
            if (!Number.isInteger(parsedPage) || parsedPage < 1) {
                throw new BadRequest(
                    "Page must be a positive integer",
                    "INVALID_PAGINATION"
                );
            }
            page = parsedPage;
        }

        let limit = COMPLAINT_DEFAULT_PAGE_LIMIT;
        if (rawLimit !== undefined && rawLimit !== "") {
            const parsedLimit = Number(rawLimit);
            if (
                !Number.isInteger(parsedLimit) ||
                parsedLimit < 1 ||
                parsedLimit > COMPLAINT_MAX_PAGE_LIMIT
            ) {
                throw new BadRequest(
                    `Limit must be an integer between 1 and ${COMPLAINT_MAX_PAGE_LIMIT}`,
                    "INVALID_PAGINATION"
                );
            }
            limit = parsedLimit;
        }

        return { page, limit };
    }
}

