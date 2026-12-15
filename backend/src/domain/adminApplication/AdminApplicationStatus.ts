export const ADMIN_APPLICATION_STATUSES = [
    "pending",
    "approved",
    "rejected",
    "withdrawn",
    "expired",
] as const;

export type AdminApplicationStatus =
    (typeof ADMIN_APPLICATION_STATUSES)[number];

export const ACTIVE_ADMIN_APPLICATION_STATUSES: readonly AdminApplicationStatus[] =
    ["pending", "approved"];

export const ADMIN_IDENTITY_DOCUMENT_TYPES = [
    "driving_license",
    "voter_id",
    "passport",
] as const;

export type AdminIdentityDocumentType =
    (typeof ADMIN_IDENTITY_DOCUMENT_TYPES)[number];

export const ADMIN_IDENTITY_UPLOAD_STATUSES = [
    "uploaded",
    "attached",
    "failed",
] as const;

export type AdminIdentityUploadStatus =
    (typeof ADMIN_IDENTITY_UPLOAD_STATUSES)[number];

export const ADMIN_IDENTITY_SCAN_STATUSES = [
    "pending",
    "scanning",
    "clean",
    "infected",
    "failed",
] as const;

export type AdminIdentityScanStatus =
    (typeof ADMIN_IDENTITY_SCAN_STATUSES)[number];

export const ADMIN_IDENTITY_VERIFICATION_STATUSES = [
    "pending",
    "verified",
    "failed",
] as const;

export type AdminIdentityVerificationStatus =
    (typeof ADMIN_IDENTITY_VERIFICATION_STATUSES)[number];

export const ADMIN_REAPPLICATION_COOLDOWN_DAYS = 7;
export const ADMIN_REAPPLICATION_COOLDOWN_MS =
    ADMIN_REAPPLICATION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export const ADMIN_APPROVAL_VALIDITY_DAYS = 30;
export const ADMIN_APPROVAL_VALIDITY_MS =
    ADMIN_APPROVAL_VALIDITY_DAYS * 24 * 60 * 60 * 1000;

export const ADMIN_REJECTION_REASON_MIN_LENGTH = 10;
export const ADMIN_REJECTION_REASON_MAX_LENGTH = 500;

export function isAdminApplicationStatus(
    value: unknown
): value is AdminApplicationStatus {
    return (
        typeof value === "string" &&
        (ADMIN_APPLICATION_STATUSES as readonly string[]).includes(value)
    );
}

export function isAdminIdentityDocumentType(
    value: unknown
): value is AdminIdentityDocumentType {
    return (
        typeof value === "string" &&
        (ADMIN_IDENTITY_DOCUMENT_TYPES as readonly string[]).includes(value)
    );
}

export function isAdminIdentityUploadStatus(
    value: unknown
): value is AdminIdentityUploadStatus {
    return (
        typeof value === "string" &&
        (ADMIN_IDENTITY_UPLOAD_STATUSES as readonly string[]).includes(value)
    );
}

export function isAdminIdentityScanStatus(
    value: unknown
): value is AdminIdentityScanStatus {
    return (
        typeof value === "string" &&
        (ADMIN_IDENTITY_SCAN_STATUSES as readonly string[]).includes(value)
    );
}

export function isAdminIdentityVerificationStatus(
    value: unknown
): value is AdminIdentityVerificationStatus {
    return (
        typeof value === "string" &&
        (ADMIN_IDENTITY_VERIFICATION_STATUSES as readonly string[]).includes(
            value
        )
    );
}

export function calculateReapplicationEligibleAt(rejectedAt: Date): Date {
    return new Date(rejectedAt.getTime() + ADMIN_REAPPLICATION_COOLDOWN_MS);
}

export function calculateApprovalExpiresAt(approvedAt: Date): Date {
    return new Date(approvedAt.getTime() + ADMIN_APPROVAL_VALIDITY_MS);
}
