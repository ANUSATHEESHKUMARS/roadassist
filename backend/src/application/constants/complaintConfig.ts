export const SUSPENSION_DURATION_DAYS = 30;
export const SUSPENSION_DURATION_MS =
    SUSPENSION_DURATION_DAYS * 24 * 60 * 60 * 1000;

export const COMPLAINT_DESCRIPTION_MIN_LENGTH = 10;
export const COMPLAINT_DESCRIPTION_MAX_LENGTH = 2000;
export const COMPLAINT_MECHANIC_RESPONSE_MIN_LENGTH = 5;
export const COMPLAINT_MECHANIC_RESPONSE_MAX_LENGTH = 2000;
export const COMPLAINT_DECISION_REASON_MIN_LENGTH = 5;
export const COMPLAINT_DECISION_REASON_MAX_LENGTH = 1000;
export const COMPLAINT_RESPONSE_NOTE_MAX_LENGTH = 500;

// Reuses the 5-file and 5 MB per-file bounds established in UploadEmergencyImages.ts & AdminIdentityDocument.ts
export const COMPLAINT_EVIDENCE_MAX_FILES = 5;
export const COMPLAINT_EVIDENCE_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const COMPLAINT_SIGNED_URL_TTL_SECONDS = 300;

export const COMPLAINT_DEFAULT_PAGE_LIMIT = 10;
export const COMPLAINT_MAX_PAGE_LIMIT = 50;

export const COMPLAINT_EVIDENCE_ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
] as const;

export type ComplaintEvidenceAllowedMimeType =
    (typeof COMPLAINT_EVIDENCE_ALLOWED_MIME_TYPES)[number];

