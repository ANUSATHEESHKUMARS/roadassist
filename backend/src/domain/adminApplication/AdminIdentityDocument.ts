import { DomainError } from "../errors/DomainError.ts";
import {
    isAdminIdentityDocumentType,
    isAdminIdentityScanStatus,
    isAdminIdentityUploadStatus,
    isAdminIdentityVerificationStatus,
    type AdminIdentityDocumentType,
    type AdminIdentityScanStatus,
    type AdminIdentityUploadStatus,
    type AdminIdentityVerificationStatus,
} from "./AdminApplicationStatus.ts";

export const ADMIN_IDENTITY_ALLOWED_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
] as const;

export type AdminIdentityAllowedMimeType =
    (typeof ADMIN_IDENTITY_ALLOWED_MIME_TYPES)[number];

export const ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ADMIN_IDENTITY_ORIGINAL_FILENAME_MAX_LENGTH = 150;

export interface AdminIdentityDocumentProps {
    id?: string;
    userId: string;
    documentType: AdminIdentityDocumentType;
    storageKey: string;
    originalFileName: string;
    verifiedMimeType: AdminIdentityAllowedMimeType;
    fileSizeBytes: number;
    uploadStatus: AdminIdentityUploadStatus;
    attachedApplicationId: string | null;
    uploadedAt: Date;
    scanStatus?: AdminIdentityScanStatus;
    scanProvider?: string;
    scanReference?: string;
    scanFailureReason?: string;
    scannedAt?: Date;
    objectVersionId?: string;
    objectETag?: string;
    identityVerificationStatus?: AdminIdentityVerificationStatus;
    identityVerifiedBy?: string;
    identityVerifiedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

export function buildAdminIdentityStorageFolder(
    userId: string,
    documentUuid: string
): string {
    const trimmedUserId = userId.trim();
    const trimmedUuid = documentUuid.trim();
    if (!trimmedUserId || !trimmedUuid) {
        throw new DomainError(
            "User ID and document UUID are required to build storage path",
            "INVALID_IDENTITY_DOCUMENT"
        );
    }

    return `admin-applications/${trimmedUserId}/${trimmedUuid}`;
}

export function isAllowedIdentityMimeType(
    value: unknown
): value is AdminIdentityAllowedMimeType {
    return (
        typeof value === "string" &&
        (ADMIN_IDENTITY_ALLOWED_MIME_TYPES as readonly string[]).includes(value)
    );
}

export function sanitizeOriginalDocumentFileName(rawName: unknown): string {
    if (typeof rawName !== "string") {
        throw new DomainError(
            "Document original filename must be a string",
            "INVALID_IDENTITY_DOCUMENT"
        );
    }

    const baseName = rawName.split(/[\\/]/).pop() ?? "";
    const trimmed = baseName.trim().slice(0, ADMIN_IDENTITY_ORIGINAL_FILENAME_MAX_LENGTH);
    return trimmed || "identity-document";
}

export class AdminIdentityDocument {
    private readonly props: AdminIdentityDocumentProps;

    constructor(props: AdminIdentityDocumentProps) {
        const trimmedUserId =
            typeof props.userId === "string" ? props.userId.trim() : "";
        if (!trimmedUserId) {
            throw new DomainError(
                "Identity document owner userId is required",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (!isAdminIdentityDocumentType(props.documentType)) {
            throw new DomainError(
                "Unsupported identity document type",
                "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
            );
        }

        const trimmedStorageKey =
            typeof props.storageKey === "string" ? props.storageKey.trim() : "";
        const expectedPrefix = `admin-applications/${trimmedUserId}/`;
        if (
            !trimmedStorageKey ||
            !trimmedStorageKey.startsWith(expectedPrefix) ||
            trimmedStorageKey.includes("..")
        ) {
            throw new DomainError(
                "Identity document storageKey violates private user-scoped path",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (!isAllowedIdentityMimeType(props.verifiedMimeType)) {
            throw new DomainError(
                "Unsupported identity document content type",
                "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
            );
        }

        if (
            typeof props.fileSizeBytes !== "number" ||
            !Number.isSafeInteger(props.fileSizeBytes) ||
            props.fileSizeBytes <= 0 ||
            props.fileSizeBytes > ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES
        ) {
            throw new DomainError(
                `Identity document size must be between 1 byte and ${ADMIN_IDENTITY_MAX_FILE_SIZE_BYTES} bytes`,
                "IDENTITY_DOCUMENT_TOO_LARGE"
            );
        }

        if (!isAdminIdentityUploadStatus(props.uploadStatus)) {
            throw new DomainError(
                "Invalid identity document upload status",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const attachedId =
            props.attachedApplicationId === null
                ? null
                : typeof props.attachedApplicationId === "string" &&
                    props.attachedApplicationId.trim() !== ""
                  ? props.attachedApplicationId.trim()
                  : null;

        if (props.uploadStatus === "attached" && attachedId === null) {
            throw new DomainError(
                "Attached identity document must reference an applicationId",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (props.uploadStatus !== "attached" && attachedId !== null) {
            throw new DomainError(
                "Unattached identity document cannot reference an applicationId",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (
            !(props.uploadedAt instanceof Date) ||
            Number.isNaN(props.uploadedAt.getTime())
        ) {
            throw new DomainError(
                "Valid uploadedAt timestamp is required",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const sanitizedOriginalFileName = sanitizeOriginalDocumentFileName(
            props.originalFileName
        );

        const resolvedScanStatus: AdminIdentityScanStatus =
            props.scanStatus ?? "pending";
        if (!isAdminIdentityScanStatus(resolvedScanStatus)) {
            throw new DomainError(
                "Invalid identity document malware scan status",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const resolvedVerificationStatus: AdminIdentityVerificationStatus =
            props.identityVerificationStatus ?? "pending";
        if (!isAdminIdentityVerificationStatus(resolvedVerificationStatus)) {
            throw new DomainError(
                "Invalid manual identity verification status",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        this.props = {
            ...(props.id !== undefined ? { id: props.id } : {}),
            userId: trimmedUserId,
            documentType: props.documentType,
            storageKey: trimmedStorageKey,
            originalFileName: sanitizedOriginalFileName,
            verifiedMimeType: props.verifiedMimeType,
            fileSizeBytes: props.fileSizeBytes,
            uploadStatus: props.uploadStatus,
            attachedApplicationId: attachedId,
            uploadedAt: props.uploadedAt,
            scanStatus: resolvedScanStatus,
            ...(props.scanProvider !== undefined
                ? { scanProvider: props.scanProvider.trim() }
                : {}),
            ...(props.scanReference !== undefined
                ? { scanReference: props.scanReference.trim() }
                : {}),
            ...(props.scanFailureReason !== undefined
                ? { scanFailureReason: props.scanFailureReason.trim() }
                : {}),
            ...(props.scannedAt !== undefined
                ? { scannedAt: props.scannedAt }
                : {}),
            ...(props.objectVersionId !== undefined
                ? { objectVersionId: props.objectVersionId.trim() }
                : {}),
            ...(props.objectETag !== undefined
                ? { objectETag: props.objectETag.trim() }
                : {}),
            identityVerificationStatus: resolvedVerificationStatus,
            ...(props.identityVerifiedBy !== undefined
                ? { identityVerifiedBy: props.identityVerifiedBy.trim() }
                : {}),
            ...(props.identityVerifiedAt !== undefined
                ? { identityVerifiedAt: props.identityVerifiedAt }
                : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: props.createdAt }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: props.updatedAt }
                : {}),
        };
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get documentType(): AdminIdentityDocumentType {
        return this.props.documentType;
    }

    get storageKey(): string {
        return this.props.storageKey;
    }

    get originalFileName(): string {
        return this.props.originalFileName;
    }

    get verifiedMimeType(): AdminIdentityAllowedMimeType {
        return this.props.verifiedMimeType;
    }

    get fileSizeBytes(): number {
        return this.props.fileSizeBytes;
    }

    get uploadStatus(): AdminIdentityUploadStatus {
        return this.props.uploadStatus;
    }

    get attachedApplicationId(): string | null {
        return this.props.attachedApplicationId;
    }

    get uploadedAt(): Date {
        return this.props.uploadedAt;
    }

    get scanStatus(): AdminIdentityScanStatus {
        return this.props.scanStatus ?? "pending";
    }

    get scanProvider(): string | undefined {
        return this.props.scanProvider;
    }

    get scanReference(): string | undefined {
        return this.props.scanReference;
    }

    get scanFailureReason(): string | undefined {
        return this.props.scanFailureReason;
    }

    get scannedAt(): Date | undefined {
        return this.props.scannedAt;
    }

    get objectVersionId(): string | undefined {
        return this.props.objectVersionId;
    }

    get objectETag(): string | undefined {
        return this.props.objectETag;
    }

    get identityVerificationStatus(): AdminIdentityVerificationStatus {
        return this.props.identityVerificationStatus ?? "pending";
    }

    get identityVerifiedBy(): string | undefined {
        return this.props.identityVerifiedBy;
    }

    get identityVerifiedAt(): Date | undefined {
        return this.props.identityVerifiedAt;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    isScanClean(): boolean {
        return this.scanStatus === "clean";
    }

    isIdentityVerified(): boolean {
        return (
            this.identityVerificationStatus === "verified" &&
            this.props.identityVerifiedAt instanceof Date &&
            typeof this.props.identityVerifiedBy === "string" &&
            this.props.identityVerifiedBy.trim().length > 0
        );
    }

    assertScanCleanForAccess(): void {
        const status = this.scanStatus;
        if (status === "clean") {
            return;
        }
        if (status === "infected") {
            throw new DomainError(
                "Identity document failed security screening because a potential malware threat was detected",
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }
        if (status === "failed") {
            throw new DomainError(
                "Identity document security scan could not be completed safely",
                "IDENTITY_DOCUMENT_SCAN_FAILED"
            );
        }
        throw new DomainError(
            "Identity document is still awaiting malware scan completion",
            "IDENTITY_DOCUMENT_SCAN_PENDING"
        );
    }

    assertSafeForManualReview(): void {
        if (this.scanStatus === "infected") {
            throw new DomainError(
                "Identity document failed security screening because a potential malware threat was detected",
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }
    }

    markIdentityVerified(
        reviewerId: string,
        verifiedAt: Date,
        options?: { requireCleanScan?: boolean }
    ): AdminIdentityDocument {
        if (
            this.props.uploadStatus !== "attached" ||
            !this.props.attachedApplicationId
        ) {
            throw new DomainError(
                "Identity document must be attached to an application before manual verification",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (options?.requireCleanScan === false) {
            this.assertSafeForManualReview();
        } else {
            this.assertScanCleanForAccess();
        }

        const trimmedReviewer = reviewerId.trim();
        if (!trimmedReviewer) {
            throw new DomainError(
                "Reviewer identity is required",
                "INVALID_REVIEWER_ID"
            );
        }

        if (!(verifiedAt instanceof Date) || Number.isNaN(verifiedAt.getTime())) {
            throw new DomainError(
                "Valid verification timestamp is required",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        return new AdminIdentityDocument({
            ...this.props,
            identityVerificationStatus: "verified",
            identityVerifiedBy: trimmedReviewer,
            identityVerifiedAt: verifiedAt,
        });
    }

    assertUsableForSubmissionBy(requesterUserId: string): void {
        if (this.props.userId !== requesterUserId.trim()) {
            throw new DomainError(
                "Identity document does not belong to the requesting user",
                "IDENTITY_DOCUMENT_NOT_FOUND"
            );
        }

        if (
            this.props.uploadStatus === "attached" ||
            this.props.attachedApplicationId !== null
        ) {
            throw new DomainError(
                "Identity document is already attached to an application",
                "IDENTITY_DOCUMENT_ALREADY_ATTACHED"
            );
        }

        if (this.props.uploadStatus !== "uploaded") {
            throw new DomainError(
                "Identity document is not in a valid uploaded state",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }
    }

    markAttached(applicationId: string): AdminIdentityDocument {
        const trimmedAppId = applicationId.trim();
        if (!trimmedAppId) {
            throw new DomainError(
                "Application ID is required to attach identity document",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        this.assertUsableForSubmissionBy(this.props.userId);

        return new AdminIdentityDocument({
            ...this.props,
            uploadStatus: "attached",
            attachedApplicationId: trimmedAppId,
        });
    }
}

